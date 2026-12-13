/**
 * GEOPULSE — Strommix Europa (Monatsmittel)
 *
 * Färbt Länder nach dem Anteil erneuerbarer Energie an der Stromerzeugung im
 * letzten vollständigen Monat; Klick zeigt den Mix nach Energieträgern.
 *
 * DATEN
 * data/grid_europe.json, monatlich erzeugt von scripts/build-grid-europe.mjs
 * (Energy-Charts/Fraunhofer ISE für Europa, NESO für Großbritannien). Länder mit
 * lückenhafter Meldung lässt das Skript aus; sie bleiben auf der Karte ungefärbt.
 * Die Seite ruft keine fremde Strom-API auf.
 *
 * Toggle: checkbox #toggle-grid. Karte: window._GEOPULSE_MAP (gesetzt in main.js).
 */
(function () {
    'use strict';

    const ATLAS_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json';
    const DATA_URL = './data/grid_europe.json';

    // Order = order in the popup bars. Renewable groups first.
    const GROUPS = ['wind', 'solar', 'hydro', 'biomass', 'other_renewable', 'nuclear', 'gas', 'coal', 'oil', 'storage', 'other'];
    const COLORS = {
        wind: '#4fc3f7', solar: '#ffd54f', hydro: '#1e88e5', biomass: '#81c784', other_renewable: '#a5d6a7',
        nuclear: '#ba68c8', gas: '#ff8a65', coal: '#8d6e63', oil: '#5d4037', storage: '#90a4ae', other: '#bdbdbd'
    };
    const LABELS = {
        de: { wind: 'Wind', solar: 'Solar', hydro: 'Wasserkraft', biomass: 'Biomasse', other_renewable: 'Geothermie', nuclear: 'Kernkraft', gas: 'Gas', coal: 'Kohle', oil: 'Öl', storage: 'Speicher', other: 'Sonstige' },
        en: { wind: 'Wind', solar: 'Solar', hydro: 'Hydro', biomass: 'Biomass', other_renewable: 'Geothermal', nuclear: 'Nuclear', gas: 'Gas', coal: 'Coal', oil: 'Oil', storage: 'Storage', other: 'Other' }
    };
    // Renewable share classes (%), low → high
    const STEPS = [[0, '#8d4a2f'], [20, '#c0772b'], [40, '#cdb23a'], [60, '#7cb850'], [80, '#2e9e66']];
    const T = {
        de: { title: 'ERNEUERBARE AM STROMMIX', ren: 'erneuerbar', avg: 'Ø Erzeugung', load: 'Ø Last', mean: 'Monatsmittel', loading: 'STROMMIX WIRD GELADEN...', loaded: 'STROMMIX GELADEN', failed: 'STROMMIX NICHT VERFÜGBAR', ukNote: 'Anteile ohne Importe', grey: 'ohne Farbe: keine oder unvollständige Daten', foot: 'Quellen: Energy-Charts/Fraunhofer ISE · NESO (GB)' },
        en: { title: 'RENEWABLES IN POWER MIX', ren: 'renewable', avg: 'Avg. generation', load: 'Avg. load', mean: 'monthly average', loading: 'LOADING POWER MIX...', loaded: 'POWER MIX LOADED', failed: 'POWER MIX UNAVAILABLE', ukNote: 'shares excluding imports', grey: 'no colour: missing or incomplete data', foot: 'Sources: Energy-Charts/Fraunhofer ISE · NESO (GB)' }
    };

    let map = null, popup = null, month = null, loading = null;
    const data = {}; // zero-padded world-atlas id, or atlas name for Kosovo → record

    const lang = () => ((window.getLanguage && window.getLanguage()) === 'en' ? 'en' : 'de');
    const loc = () => (lang() === 'de' ? 'de-DE' : 'en-GB');
    const pad3 = v => String(v).padStart(3, '0');
    const status = msg => { const el = document.getElementById('status-text'); if (el) el.textContent = msg; };
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = (v, d = 1) => v.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d });

    function monthName() {
        if (!month) return '';
        const [y, m] = month.split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString(loc(), { month: 'long', year: 'numeric', timeZone: 'UTC' });
    }

    function regionName(code, fallback) {
        try { return new Intl.DisplayNames([lang()], { type: 'region' }).of(code.toUpperCase()) || fallback; }
        catch { return fallback; }
    }

    async function build() {
        const [worldResp, dataResp] = await Promise.all([fetch(ATLAS_URL), fetch(DATA_URL)]);
        if (!dataResp.ok) throw new Error('grid_europe.json HTTP ' + dataResp.status);
        if (!worldResp.ok) throw new Error('world-atlas HTTP ' + worldResp.status);
        const world = await worldResp.json();
        const j = await dataResp.json();
        month = j.month;
        Object.entries(j.countries || {}).forEach(([code, c]) => {
            const rec = { code, ...c };
            if (c.num != null) data[pad3(c.num)] = rec;
            else if (code === 'xk') data.Kosovo = rec; // world-atlas has no id for Kosovo
        });
        const fc = window.topojson.feature(world, world.objects.countries);
        fc.features.forEach(ft => {
            ft.properties = ft.properties || {};
            const rec = data[ft.id] || data[ft.properties.name];
            ft.properties.share = rec ? rec.renewable_share : -1;
        });
        map.addSource('grid-src', { type: 'geojson', data: fc });
        const color = ['step', ['get', 'share'], 'rgba(0,0,0,0)'];
        STEPS.forEach(([v, c]) => color.push(v, c));
        const beforeId = map.getLayer('country-labels') ? 'country-labels' : undefined;
        map.addLayer({
            id: 'grid-fill', type: 'fill', source: 'grid-src',
            filter: ['>=', ['get', 'share'], 0], // countries without (complete) data stay uncoloured
            paint: { 'fill-color': color, 'fill-opacity': 0.65, 'fill-outline-color': 'rgba(0,0,0,0.35)' }
        }, beforeId);
        map.on('click', 'grid-fill', onClick);
        map.on('mouseenter', 'grid-fill', () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', 'grid-fill', () => { map.getCanvas().style.cursor = ''; });
    }

    function onClick(e) {
        const f = e.features && e.features[0];
        const rec = f && (data[f.id] || data[f.properties.name]);
        if (!rec) return;
        const L = T[lang()], N = LABELS[lang()];
        const rows = GROUPS.filter(g => rec.pct[g] >= 0.5).map(g =>
            '<div class="grid-row"><span class="grid-lbl">' + N[g] + '</span>' +
            '<span class="grid-bar"><span style="width:' + Math.min(100, rec.pct[g]).toFixed(1) + '%;background:' + COLORS[g] + '"></span></span>' +
            '<span class="grid-val">' + fmt(rec.pct[g]) + ' %</span></div>'
        ).join('');
        const gw = v => fmt(v / 1000, v < 10000 ? 1 : 0) + ' GW';
        const volume = rec.avg_mw
            ? L.avg + ': ' + gw(rec.avg_mw) + (rec.load_mw ? ' · ' + L.load + ': ' + gw(rec.load_mw) : '')
            : L.ukNote;
        const src = rec.source === 'neso' ? 'NESO Carbon Intensity API' : 'Energy-Charts / Fraunhofer ISE';
        const body = '<p class="grid-share"><strong>' + fmt(rec.renewable_share) + ' %</strong> ' + L.ren + '</p>' + rows +
            '<p class="grid-meta">' + volume + '</p>' +
            '<p class="grid-meta">' + L.mean + ' ' + monthName() + ' · ' + src + ', CC BY 4.0</p>';
        if (popup) popup.remove();
        popup = new maplibregl.Popup({ maxWidth: '280px' }).setLngLat(e.lngLat)
            .setHTML('<div class="grid-popup"><h4>' + esc(regionName(rec.code, f.properties.name)) + '</h4>' + body + '</div>').addTo(map);
    }

    function legend(on) {
        let el = document.getElementById('grid-legend');
        if (!on) { if (el) el.style.display = 'none'; return; }
        const L = T[lang()];
        if (!el) {
            el = document.createElement('div');
            el.id = 'grid-legend';
            el.className = 'map-legend';
            (document.getElementById('map') || document.body).appendChild(el);
        }
        const rows = STEPS.map(([v, c], i) => {
            const hi = STEPS[i + 1] ? STEPS[i + 1][0] : 100;
            return '<div class="ml-row"><span class="ml-dot" style="background:' + c + '"></span>' + v + '–' + hi + ' % ' + L.ren + '</div>';
        }).reverse().join('');
        el.innerHTML = '<div class="ml-title">' + L.title + ' · ' + monthName().toUpperCase() + '</div>' + rows +
            '<div class="ml-foot">' + L.grey + '<br>' + L.foot + '</div>';
        el.style.display = 'block';
    }

    async function onToggle(e) {
        const box = e.target;
        map = map || window._GEOPULSE_MAP;
        if (!map) { box.checked = false; return; }
        if (box.checked && !map.getSource('grid-src')) {
            // One build only, however often the box is clicked while it runs
            if (!loading) {
                status(T[lang()].loading);
                loading = build().then(() => status(T[lang()].loaded));
            }
            try {
                await loading;
            } catch (err) {
                console.warn('[GRID] Failed:', err);
                status(T[lang()].failed);
                loading = null;
                box.checked = false;
                return;
            }
        }
        const on = box.checked; // re-read: the user may have switched off during the load
        if (!on && popup) { popup.remove(); popup = null; }
        if (map.getLayer('grid-fill')) map.setLayoutProperty('grid-fill', 'visibility', on ? 'visible' : 'none');
        legend(on);
    }

    function init() {
        const cb = document.getElementById('toggle-grid');
        if (cb) cb.addEventListener('change', onToggle);
        // i18n.js sets <html lang> on every language switch; there is no event for it.
        new MutationObserver(() => {
            const box = document.getElementById('toggle-grid');
            if (box && box.checked) legend(true);
        }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
