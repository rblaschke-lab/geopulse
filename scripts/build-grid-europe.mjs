#!/usr/bin/env node
/**
 * build-grid-europe.mjs — erzeugt data/grid_europe.json: Strommix je Land als
 * Mittel über den letzten vollständigen Kalendermonat.
 *
 * QUELLEN
 * - Europa: Energy-Charts API (Fraunhofer ISE), /public_power, CC BY 4.0.
 *   Die API erlaubt per CORS nur die eigene Domain, daher der Abzug zur Bauzeit.
 * - Großbritannien: NESO Carbon Intensity API, /generation/{from}/{to}, CC BY 4.0.
 *   Liefert nur Prozentanteile je Halbstunde; das Mittel ist ungewichtet.
 *
 * VOLLSTÄNDIGKEIT
 * Manche Länder melden einzelne Kraftwerksarten lückenhaft (z. B. fehlende
 * Kernkraft). Ein Land wird ausgelassen, wenn
 *   - eine Erzeugungsreihe in weniger als 80 % der Zeitpunkte Werte hat und die
 *     dadurch geschätzt fehlende Energie über 2 % der Erzeugung liegt, oder
 *   - Erzeugung + Außenhandelssaldo + Speicherbezug um mehr als 20 % von der
 *     gemeldeten Last abweicht (Bilanz geht nicht auf), oder
 *   - keine Last gemeldet ist (Bilanz nicht prüfbar).
 * Ausgelassene Länder stehen mit Grund unter "excluded".
 *
 * TAKT
 * Die öffentliche API erlaubt 2 Abrufe pro Minute; das Skript wartet 31 s je
 * Land, ein Lauf dauert ~18 Minuten. Monatlich (GitHub Action) reicht.
 *
 * AUFRUF
 *   node scripts/build-grid-europe.mjs
 *   COUNTRIES=de,fr node scripts/build-grid-europe.mjs   # Teilmenge (Test)
 *   MONTH=2026-11 node scripts/build-grid-europe.mjs     # bestimmter Monat
 */

import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'grid_europe.json');
const API = 'https://api.energy-charts.info/public_power';
const UK_API = 'https://api.carbonintensity.org.uk/generation';
const UA = { 'User-Agent': 'GEOPULSE grid snapshot builder (geopulseworld.com)' };

// Energy-Charts-Ländercode → world-atlas-ID. Kosovo hat dort keine ID (Verknüpfung über Namen).
const COUNTRY_IDS = {
  at: 40, ba: 70, be: 56, bg: 100, ch: 756, cy: 196, cz: 203, de: 276, dk: 208, ee: 233,
  es: 724, fi: 246, fr: 250, ge: 268, gr: 300, hr: 191, hu: 348, ie: 372, it: 380, lt: 440,
  lu: 442, lv: 428, md: 498, me: 499, mk: 807, nl: 528, no: 578, pl: 616, pt: 620, ro: 642,
  rs: 688, se: 752, si: 705, sk: 703, ua: 804, xk: null
};
const UK_NUM = 826;

// Energy-Charts-Reihen → Anzeigegruppen
const GROUP = {
  'Nuclear': 'nuclear',
  'Fossil brown coal / lignite': 'coal', 'Fossil hard coal': 'coal',
  'Fossil gas': 'gas', 'Fossil coal-derived gas': 'gas',
  'Fossil oil': 'oil',
  'Wind onshore': 'wind', 'Wind offshore': 'wind',
  'Solar': 'solar',
  'Hydro Run-of-River': 'hydro', 'Hydro water reservoir': 'hydro',
  'Hydro pumped storage': 'storage', 'Battery': 'storage',
  'Biomass': 'biomass', 'Geothermal': 'other_renewable',
  'Waste': 'other', 'Others': 'other'
};
// Charging of storage counts as consumption in the balance check
const CONSUMPTION = new Set(['Hydro pumped storage consumption', 'Battery Consumption']);
const RENEWABLE = new Set(['wind', 'solar', 'hydro', 'biomass', 'other_renewable']);
const MIN_COVERAGE = 0.8;
const MAX_BALANCE_GAP = 0.2;
const MAX_MISSING_SHARE = 0.02;
// Gaps neither check catches: a source type that is never reported at all, hidden by imports
// in the balance. Checked by hand against the country's known plant fleet.
const KNOWN_INCOMPLETE = {
  xk: 'Windkraft (Bajgora, Kitka) wird nicht gemeldet; Daten zeigen nur Braunkohle'
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
const mean = arr => { const v = arr.filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const coverage = arr => arr.filter(x => x != null).length / arr.length;
const round1 = x => Math.round(x * 10) / 10;

// Previous full calendar month (UTC), or MONTH=YYYY-MM
function targetMonth() {
  let y, m;
  if (process.env.MONTH) [y, m] = process.env.MONTH.split('-').map(Number);
  else { const d = new Date(); y = d.getUTCFullYear(); m = d.getUTCMonth(); if (m === 0) { y--; m = 12; } }
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, '0');
  return { label: `${y}-${mm}`, first: `${y}-${mm}-01`, last: `${y}-${mm}-${String(last).padStart(2, '0')}`,
    fromIso: `${y}-${mm}-01T00:00Z`, toIso: new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 16) + 'Z' };
}

async function getJson(url) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(url, { headers: UA });
    if (res.status === 429 && attempt === 0) {
      const wait = (parseInt(res.headers.get('retry-after'), 10) || 60) * 1000;
      console.warn(`HTTP 429, warte ${wait / 1000} s`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }
  throw new Error('HTTP 429 nach Wiederholung');
}

// → { mix } or { excluded: reason }
function monthlyMix(api) {
  const types = api.production_types || [];
  const gen = types.filter(p => GROUP[p.name]);
  if (!gen.length) return { excluded: 'keine Erzeugungsreihen' };
  const mw = {};
  let total = 0;
  for (const p of gen) {
    const v = mean(p.data);
    if (v > 0) { mw[GROUP[p.name]] = (mw[GROUP[p.name]] || 0) + v; total += v; }
  }
  if (total <= 0) return { excluded: 'keine Erzeugung' };

  // A sparse series only matters if the energy it is probably missing is material:
  // missing ≈ series mean × share of empty time steps. Tiny series (batteries) don't count.
  const gaps = gen.filter(p => {
    const c = coverage(p.data);
    return c < MIN_COVERAGE && ((mean(p.data) || 0) * (1 - c)) / total > MAX_MISSING_SHARE;
  }).map(p => p.name);
  if (gaps.length) return { excluded: 'lückenhaft: ' + gaps.join(', ') };

  const find = n => types.find(p => p.name === n);
  const load = find('Load') ? mean(find('Load').data) : null;
  if (!(load > 0)) return { excluded: 'keine Lastdaten, Bilanz nicht prüfbar' };
  const trade = find('Cross border electricity trading') ? mean(find('Cross border electricity trading').data) || 0 : 0;
  const charge = types.filter(p => CONSUMPTION.has(p.name)).reduce((a, p) => a + (mean(p.data) || 0), 0); // negative values
  const gap = (total + trade + charge - load) / load;
  if (Math.abs(gap) > MAX_BALANCE_GAP) return { excluded: `Bilanz weicht ${Math.round(gap * 100)} % von der Last ab` };

  const ren = Object.entries(mw).filter(([g]) => RENEWABLE.has(g)).reduce((a, [, v]) => a + v, 0);
  const pct = {};
  for (const [g, v] of Object.entries(mw)) pct[g] = round1(v / total * 100);
  return { mix: { pct, avg_mw: Math.round(total), load_mw: Math.round(load), renewable_share: round1(ren / total * 100) } };
}

async function ukMix(mon) {
  const j = await getJson(`${UK_API}/${mon.fromIso}/${mon.toIso}`);
  const sums = {};
  let n = 0;
  for (const slot of j.data || []) {
    const parts = slot.generationmix.filter(f => f.fuel !== 'imports'); // imports are not domestic generation
    const tot = parts.reduce((a, f) => a + f.perc, 0);
    if (!tot) continue;
    for (const f of parts) sums[f.fuel] = (sums[f.fuel] || 0) + f.perc / tot * 100;
    n++;
  }
  const days = Math.round((Date.parse(mon.toIso) - Date.parse(mon.fromIso)) / 864e5);
  if (n < MIN_COVERAGE * 48 * days) throw new Error(`nur ${n} Halbstunden`);
  const pct = {};
  for (const [fuel, s] of Object.entries(sums)) if (s / n >= 0.05) pct[fuel] = round1(s / n); // fuel names match our groups
  const ren = ['wind', 'solar', 'hydro', 'biomass'].reduce((a, f) => a + (pct[f] || 0), 0);
  return { pct, avg_mw: null, load_mw: null, renewable_share: round1(ren) };
}

const mon = targetMonth();
const wanted = process.env.COUNTRIES ? process.env.COUNTRIES.split(',').map(s => s.trim()) : [...Object.keys(COUNTRY_IDS), 'gb'];
console.log(`Monat ${mon.label}`);

const countries = {};
const excluded = {};
let calls = 0;
for (const code of wanted) {
  try {
    if (code === 'gb') {
      countries.gb = { num: UK_NUM, source: 'neso', ...(await ukMix(mon)) };
    } else if (KNOWN_INCOMPLETE[code]) {
      excluded[code] = KNOWN_INCOMPLETE[code];
      console.warn(`${code}: ausgelassen (${KNOWN_INCOMPLETE[code]})`);
      continue;
    } else if (code in COUNTRY_IDS) {
      if (calls++ > 0) await sleep(31000);
      const r = monthlyMix(await getJson(`${API}?country=${code}&start=${mon.first}&end=${mon.last}`));
      if (r.excluded) { excluded[code] = r.excluded; console.warn(`${code}: ausgelassen (${r.excluded})`); continue; }
      countries[code] = { num: COUNTRY_IDS[code], source: 'energy-charts', ...r.mix };
    } else { console.warn(`${code}: unbekannter Code`); continue; }
    console.log(`${code}: ${countries[code].renewable_share} % erneuerbar`);
  } catch (e) {
    excluded[code] = 'Abruf fehlgeschlagen: ' + e.message;
    console.warn(`${code}: ${e.message}`);
  }
}

const minCountries = process.env.COUNTRIES ? 1 : 10;
if (Object.keys(countries).length < minCountries) {
  console.error(`Nur ${Object.keys(countries).length} Länder — bestehende Datei bleibt unverändert.`);
  process.exit(1);
}
// Same month already written → leave the file alone (no empty commit)
try {
  const prev = JSON.parse(readFileSync(OUT, 'utf8'));
  if (prev.month === mon.label && !process.env.COUNTRIES && Object.keys(prev.countries).length >= Object.keys(countries).length) {
    console.log(`data/grid_europe.json: ${mon.label} schon vorhanden.`);
    process.exit(0);
  }
} catch { /* first run */ }

mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({
  month: mon.label,
  generated: new Date().toISOString().slice(0, 10),
  sources: {
    'energy-charts': 'Energy-Charts (Fraunhofer ISE), public_power, CC BY 4.0',
    neso: 'NESO Carbon Intensity API, generation mix, CC BY 4.0'
  },
  countries,
  excluded
}));
console.log(`data/grid_europe.json: ${mon.label}, ${Object.keys(countries).length} Länder, ausgelassen: ${Object.keys(excluded).join(', ') || '–'}`);
