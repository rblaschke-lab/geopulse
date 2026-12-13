// ══════════════════════════════════════════════════════════════
// GEOPULSE — Quellen zitieren
//
// Every layer row in the panel gets a quote button. It opens a dialog
// with a ready-to-copy citation and a plain statement of what kind of
// data the layer shows: a live feed, a checked dataset, an editorial
// selection, or a calculation/simulation. Students should know whether
// they may cite the layer at all, and if not, what to cite instead.
// ══════════════════════════════════════════════════════════════
(function () {
    'use strict';

    // kind: live | dataset | curated | model
    // checked: date on which positions/values were verified against the source
    const CITES = {
        earthquakes: { kind: 'live', author: 'U.S. Geological Survey (USGS)', title: 'Earthquake Hazards Program – Erdbeben ab Magnitude 2,5, letzte 24 Stunden (GeoJSON-Feed)', title_en: 'Earthquake Hazards Program – M2.5+ earthquakes, past day (GeoJSON feed)', url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php' },
        fires: { kind: 'live', author: 'NASA', title: 'FIRMS – Fire Information for Resource Management System, VIIRS S-NPP Near Real-Time, letzte 24 Stunden', title_en: 'FIRMS – Fire Information for Resource Management System, VIIRS S-NPP near real-time, past 24 hours', url: 'https://firms.modaps.eosdis.nasa.gov/' },
        iss: { kind: 'live', author: 'Where the ISS at?', title: 'Satellite API, Bahnposition der ISS (NORAD 25544)', title_en: 'Satellite API, ISS orbital position (NORAD 25544)', url: 'https://wheretheiss.at/w/developer' },
        aurora: { kind: 'live', author: 'NOAA Space Weather Prediction Center', title: 'Aurora – 30 Minute Forecast (OVATION-Modell)', title_en: 'Aurora – 30 Minute Forecast (OVATION model)', url: 'https://www.swpc.noaa.gov/products/aurora-30-minute-forecast' },
        grid: { kind: 'dataset', author: 'Energy-Charts (Fraunhofer ISE); NESO Carbon Intensity API', title: 'Öffentliche Nettostromerzeugung je Energieträger, Monatsmittel (Europa); Generation Mix (Großbritannien), Lizenz CC BY 4.0', title_en: 'Public net electricity generation by source, monthly average (Europe); generation mix (Great Britain), licence CC BY 4.0', snapshotFrom: './data/grid_europe.json', url: 'https://energy-charts.info/' },
        wind: { kind: 'live', author: 'Open-Meteo', title: 'Weather Forecast API, Windvorhersage (Modelldaten u. a. DWD ICON, NOAA GFS), Lizenz CC BY 4.0', title_en: 'Weather Forecast API, wind forecast (model data incl. DWD ICON, NOAA GFS), licence CC BY 4.0', url: 'https://open-meteo.com/' },
        sst: { kind: 'live', author: 'NASA JPL / NASA GIBS', title: 'GHRSST Level 4 MUR Global Foundation Sea Surface Temperature', title_en: 'GHRSST Level 4 MUR Global Foundation Sea Surface Temperature', url: 'https://podaac.jpl.nasa.gov/MEaSUREs-MUR' },
        temperature: { kind: 'live', author: 'NASA GIBS', title: 'MODIS Terra Land Surface Temperature (Tag)', title_en: 'MODIS Terra Land Surface Temperature (Day)', url: 'https://gibs.earthdata.nasa.gov/' },
        webcams: { kind: 'live', author: '', title: 'Kamerabild des jeweiligen Betreibers', title_en: 'Image from the camera operator', url: '',
            note: 'Den Betreiber nennt das Popup der Kamera. Zitiert wird der Betreiber, nicht GeoPulse.',
            note_en: 'The camera popup names the operator. Cite the operator, not GeoPulse.' },
        religion: { kind: 'dataset', checked: '2026-12-08', year: '2025', author: 'Pew Research Center', title: 'Religious Composition by Country, 2010–2020 (Werte für 2020)', title_en: 'Religious Composition by Country, 2010–2020 (2020 figures)', url: 'https://www.pewresearch.org/religion/feature/religious-composition-by-country-2010-2020/',
            note: 'Werte für 195 Länder, auf eine Nachkommastelle gerundet. Zugehörigkeit sagt nichts über religiöse Praxis.',
            note_en: 'Figures for 195 countries, rounded to one decimal. Affiliation says nothing about religious practice.' },
        regimes: { kind: 'dataset', checked: '2026-12-08', year: '2026', author: 'Freedom House', title: 'Freedom in the World 2026 (Gesamtwert 0–100 und Status Free / Partly Free / Not Free)', title_en: 'Freedom in the World 2026 (total score 0–100 and status Free / Partly Free / Not Free)', url: 'https://freedomhouse.org/report/freedom-world',
            note: 'Der Bericht 2026 bewertet die Lage im Jahr 2025. Marker stehen auf der Hauptstadt. Die Kurznotizen im Popup sind von GeoPulse, nicht von Freedom House.',
            note_en: 'The 2026 report rates conditions in 2025. Markers sit on the capital. The short notes in the popup are GeoPulse\'s, not Freedom House\'s.' },
        population: { kind: 'dataset', author: 'CIESIN, Columbia University', title: 'Gridded Population of the World, Version 4 (GPWv4): Population Density 2020, bereitgestellt über NASA SEDAC', title_en: 'Gridded Population of the World, Version 4 (GPWv4): Population Density 2020, distributed by NASA SEDAC', url: 'https://sedac.ciesin.columbia.edu/data/collection/gpw-v4' },
        borders: { kind: 'dataset', author: 'Natural Earth', title: 'Admin 0 – Countries, Maßstab 1:110 Mio.', title_en: 'Admin 0 – Countries, scale 1:110m', url: 'https://www.naturalearthdata.com/',
            note: 'Natural Earth zeigt De-facto-Grenzen. Umstrittene Gebiete sind vereinfacht.',
            note_en: 'Natural Earth shows de facto boundaries. Disputed areas are simplified.' },
        fireballs: { kind: 'dataset', author: 'NASA/JPL Center for Near Earth Object Studies (CNEOS)', title: 'Fireball and Bolide Data', title_en: 'Fireball and Bolide Data', snapshotFrom: './data/fireballs.json', url: 'https://cneos.jpl.nasa.gov/fireballs/' },
        nuclear: { kind: 'curated', basis: 'IAEA PRIS und World Nuclear Association', basis_en: 'IAEA PRIS and World Nuclear Association', checked: '2026-12-08', origin: { author: 'International Atomic Energy Agency (IAEA)', title: 'Power Reactor Information System (PRIS)', url: 'https://pris.iaea.org/' },
            note: 'Auswahl, keine vollständige Liste. Standorte am 08.12.2026 gegen Wikidata geprüft; Reaktorzahl und Leistung nicht einzeln geprüft.',
            note_en: 'A selection, not a complete list. Locations checked against Wikidata on 8 Dec 2026; reactor counts and capacity not individually checked.' },
        radiation: { kind: 'curated', basis: 'IAEA/INES-Einstufungen und Safecast', basis_en: 'IAEA/INES ratings and Safecast', checked: '2026-12-08', origin: { author: 'International Atomic Energy Agency (IAEA)', title: 'International Nuclear and Radiological Event Scale (INES)', url: 'https://www.iaea.org/resources/databases/international-nuclear-and-radiological-event-scale' },
            note: 'Auswahl bekannter Orte. Standorte am 08.12.2026 geprüft.',
            note_en: 'A selection of well-known sites. Locations checked on 8 Dec 2026.' },
        blocs: { kind: 'curated', basis: 'Mitgliederlisten von NATO, BRICS und SCO', basis_en: 'membership lists of NATO, BRICS and SCO', origin: { author: 'NATO', title: 'Member countries', url: 'https://www.nato.int/cps/en/natohq/topics_52044.htm' },
            note: 'Mitgliedschaften nicht einzeln geprüft und möglicherweise unvollständig (z. B. BRICS-Erweiterung seit 2025).',
            note_en: 'Memberships not individually checked and possibly incomplete (e.g. BRICS enlargement since 2025).' },
        conflicts: { kind: 'curated', basis: 'ACLED, SIPRI und UN OCHA', basis_en: 'ACLED, SIPRI and UN OCHA', origin: { author: 'ACLED', title: 'Armed Conflict Location & Event Data', url: 'https://acleddata.com/' },
            note: 'Redaktionelle Auswahl, nicht tagesaktuell.', note_en: 'Editorial selection, not updated daily.' },
        cables: { kind: 'curated', basis: 'TeleGeography Submarine Cable Map (Stand 2024)', basis_en: 'TeleGeography Submarine Cable Map (2024)', origin: { author: 'TeleGeography', title: 'Submarine Cable Map', url: 'https://www.submarinecablemap.com/' },
            note: 'Auswahl wichtiger Kabel, Verlauf vereinfacht.', note_en: 'Selection of major cables, routes simplified.' },
        pipelines: { kind: 'curated', basis: 'IEA, GIE und US EIA (Stand 2025)', basis_en: 'IEA, GIE and US EIA (2025)', origin: { author: 'U.S. Energy Information Administration (EIA)', title: 'Energy infrastructure data', url: 'https://www.eia.gov/' },
            note: 'Auswahl wichtiger Pipelines, Verlauf vereinfacht.', note_en: 'Selection of major pipelines, routes simplified.' },
        volcanoes: { kind: 'curated', basis: 'Smithsonian Institution, Global Volcanism Program', basis_en: 'Smithsonian Institution, Global Volcanism Program', origin: { author: 'Smithsonian Institution, Global Volcanism Program', title: 'Volcanoes of the World', url: 'https://volcano.si.edu/' },
            note: 'Auswahl, Standorte nicht einzeln geprüft.', note_en: 'A selection; locations not individually checked.' },
        terminator: { kind: 'model',
            note: 'Wird in GeoPulse aus dem Sonnenstand berechnet. Es gibt keine externe Datenquelle; zitiert wird GeoPulse.',
            note_en: 'Calculated in GeoPulse from the position of the sun. There is no external data source; cite GeoPulse.' },
        starlink: { kind: 'model', notCitable: true, origin: { author: 'CelesTrak', title: 'Starlink-Bahndaten (GP/TLE)', title_en: 'Starlink orbital data (GP/TLE)', url: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=tle' },
            note: 'Simulation: 500 zufällig erzeugte Punkte im Bahnbereich von Starlink. Das sind keine echten Satellitenpositionen und nicht zitierfähig.',
            note_en: 'Simulation: 500 randomly generated points within Starlink\'s orbital band. These are not real satellite positions and must not be cited.' }
    };

    const T = {
        de: { btn: 'Quelle zitieren', live: 'Live-Daten der Originalquelle', dataset: 'Originaldatensatz', curated: 'Redaktionelle Auswahl', model: 'Berechnung / Simulation',
              checked: 'geprüft am', citation: 'Zitiervorschlag', origin: 'Für Facharbeiten besser direkt zitieren:', realData: 'Echte Daten stattdessen:', copy: 'Kopieren', copied: 'Kopiert', selected: 'Markiert – Strg+C', close: 'Schließen',
              retrieved: 'abgerufen am', shownWith: 'Dargestellt mit GeoPulse, https://geopulseworld.com.', online: 'Online:', compiled: 'redaktionelle Zusammenstellung auf Basis von',
              liveHint: 'Live-Daten ändern sich laufend. Das Abrufdatum gehört in die Quellenangabe.', title: 'Quelle' },
        en: { btn: 'Cite source', live: 'Live data from the original source', dataset: 'Original dataset', curated: 'Editorial selection', model: 'Calculation / simulation',
              checked: 'checked on', citation: 'Suggested citation', origin: 'For academic work, cite the original instead:', realData: 'Real data instead:', copy: 'Copy', copied: 'Copied', selected: 'Selected – Ctrl+C', close: 'Close',
              retrieved: 'retrieved', shownWith: 'Displayed with GeoPulse, https://geopulseworld.com.', online: 'Online:', compiled: 'editorial compilation based on',
              liveHint: 'Live data changes continuously. Include the retrieval date in the citation.', title: 'Source' }
    };

    const lang = () => (window.getLanguage ? window.getLanguage() : 'de') === 'en' ? 'en' : 'de';
    const fmtDate = (d, l) => d.toLocaleDateString(l === 'de' ? 'de-DE' : 'en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const isoToDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const pick = (o, k, l) => (l === 'en' && o[k + '_en']) || o[k];

    function layerName(id) {
        const info = document.querySelector('#toggle-' + id)?.closest('.control-item')?.querySelector('.layer-info');
        const el = info && (info.querySelector('[data-i18n^="layer_"]') || info.querySelector(':scope > span'));
        return el ? el.textContent.replace(/\s+/g, ' ').trim() : id;
    }

    function citationText(id, c, l) {
        const t = T[l]; const today = fmtDate(new Date(), l);
        if (c.kind === 'curated' || c.kind === 'model') {
            const what = c.kind === 'curated' ? layerName(id) + ' – ' + t.compiled + ' ' + pick(c, 'basis', l) : layerName(id);
            return 'GeoPulse (2026): ' + what + '. ' + t.online + ' https://geopulseworld.com (' + t.retrieved + ' ' + today + ').';
        }
        const year = c.year ? ' (' + c.year + ')' : '';
        const snap = c.snapshot ? ' (' + (l === 'de' ? 'Datenstand ' : 'data as of ') + fmtDate(isoToDate(c.snapshot), l) + ')' : '';
        const author = c.author ? c.author + year + ': ' : '';
        const url = c.url ? ' ' + t.online + ' ' + c.url : '';
        return author + pick(c, 'title', l) + snap + '.' + url + ' (' + t.retrieved + ' ' + today + '). ' + t.shownWith;
    }

    function originText(o, l) {
        return o.author + ': ' + pick(o, 'title', l) + '. ' + T[l].online + ' ' + o.url + ' (' + T[l].retrieved + ' ' + fmtDate(new Date(), l) + ').';
    }

    let dlg = null;
    function ensureDialog() {
        if (dlg) return dlg;
        dlg = document.createElement('dialog');
        dlg.id = 'cite-dialog';
        dlg.setAttribute('aria-labelledby', 'cite-title');
        dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
        document.body.appendChild(dlg);
        return dlg;
    }

    function copyFrom(btn, text) {
        const done = () => { btn.textContent = T[lang()].copied; setTimeout(() => { btn.textContent = T[lang()].copy; }, 1800); };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(done, () => selectFallback(btn));
        } else selectFallback(btn);
    }
    // Clipboard blocked (http, old browser): select the text so Ctrl+C works.
    function selectFallback(btn) {
        const box = btn.closest('.cite-block')?.querySelector('.cite-text');
        if (!box) return;
        const r = document.createRange(); r.selectNodeContents(box);
        const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
        btn.textContent = T[lang()].selected;
        setTimeout(() => { btn.textContent = T[lang()].copy; }, 2500);
    }

    function open(id) {
        const c = CITES[id]; if (!c) return;
        const l = lang(); const t = T[l]; const d = ensureDialog();
        const badge = '<span class="cite-badge cite-' + c.kind + '">' + t[c.kind] + '</span>' +
            (c.checked ? '<span class="cite-checked">' + t.checked + ' ' + fmtDate(isoToDate(c.checked), l) + '</span>' : '');
        const note = pick(c, 'note', l);
        const block = (label, text) => '<div class="cite-block"><div class="cite-label">' + label + '</div><p class="cite-text">' + esc(text) +
            '</p><button type="button" class="cite-copy">' + t.copy + '</button></div>';
        let body = '';
        if (!c.notCitable) body += block(t.citation, citationText(id, c, l));
        if (c.origin) body += block(c.notCitable ? t.realData : t.origin, originText(c.origin, l));
        d.innerHTML = '<div class="cite-inner"><h2 id="cite-title">' + esc(t.title + ': ' + layerName(id)) + '</h2><div class="cite-meta">' + badge + '</div>' +
            (note ? '<p class="cite-note">' + esc(note) + '</p>' : '') +
            (c.kind === 'live' ? '<p class="cite-note">' + t.liveHint + '</p>' : '') + body +
            '<button type="button" class="cite-close">' + t.close + '</button></div>';
        d.querySelectorAll('.cite-copy').forEach(b => b.addEventListener('click', () => copyFrom(b, b.previousElementSibling.textContent)));
        d.querySelector('.cite-close').addEventListener('click', () => d.close());
        d.showModal();
    }

    function addButtons() {
        document.querySelectorAll('.control-item').forEach(item => {
            const cb = item.querySelector('input[type="checkbox"][id^="toggle-"]');
            if (!cb) return;
            const id = cb.id.slice(7);
            if (!CITES[id] || item.querySelector('.cite-btn')) return;
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'cite-btn'; b.dataset.layer = id;
            b.innerHTML = '<i class="fa-solid fa-quote-right" aria-hidden="true"></i>';
            const label = () => { const s = T[lang()].btn + ': ' + layerName(id); b.title = s; b.setAttribute('aria-label', s); };
            label();
            b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); label(); open(id); });
            const sw = item.querySelector('.toggle-switch');
            item.insertBefore(b, sw || null);
        });
    }

    // Snapshot datasets are refreshed by a GitHub Action; read their date instead of hard-coding it.
    Object.values(CITES).filter(c => c.snapshotFrom).forEach(c => {
        fetch(c.snapshotFrom).then(r => r.ok ? r.json() : null)
            .then(j => { if (j && /^\d{4}-\d{2}-\d{2}$/.test(j.generated)) c.snapshot = j.generated; })
            .catch(() => {});
    });

    window.GeopulseCite = { open, CITES };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButtons);
    else addButtons();
})();
