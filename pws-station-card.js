/* PWS Station Card – instruments and history charts for a personal weather station (Ecowitt, Netatmo, …)
   Variants: header, range, dial, thermo, rain, compass, rose, chart, heat, records, days, thisday
   Also defines zambretti-forecast-card: a short-term forecast from local pressure and its 3-hour trend.
   MIT License – see LICENSE */
const WSC_VERSION = '1.5.0';
const pol = (cx, cy, r, deg) => { const a = deg * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
const f = (n) => Number(n).toFixed(2);
const arc = (cx, cy, r, a0, a1) => { const [x0, y0] = pol(cx, cy, r, a0), [x1, y1] = pol(cx, cy, r, a1); return `M${f(x0)},${f(y0)}A${r},${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${f(x1)},${f(y1)}`; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// Everything that comes from the card config or from entity attributes is escaped or validated before it reaches markup.
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const num = (v, d) => { const n = Number(v); return v == null || v === '' || !isFinite(n) ? d : n; };
const COLOR_RE = /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([\d\s.,%+-]+\)|var\(--[\w-]+\)|[a-z]{3,20})$/i;
const col = (v, d) => (typeof v === 'string' && COLOR_RE.test(v.trim()) ? v.trim() : d);
const safePath = (p) => (typeof p === 'string' && /^\/(?!\/)/.test(p) ? p : '');
// A lone impossible gust (station restart) is replaced by the values next to it.
const wscCalm = (rows, k) => { const m = (r) => (r && r.max) || 0; return rows.map((r, i) => { const n = Math.max(m(rows[i - 1]), m(rows[i + 1])); return r.max * k > 40 && r.max > 5 * r.mean && n < r.max / 2 ? { ...r, max: Math.max(n, r.min) } : r; }); };
// Units: values are shown as recorded; thresholds and colours are defined in °C, mm and km/h.
const unitOf = (h, id, d) => String((id && h.states[id] && h.states[id].attributes && h.states[id].attributes.unit_of_measurement) || d);
const SPEED = { 'km/h': 1, 'm/s': 3.6, mph: 1.60934, kn: 1.852, 'ft/s': 1.09728 };
const wscUnits = (h, c) => { const t = unitOf(h, c.temp, '°C'), r = unitOf(h, c.rain, 'mm'), g = unitOf(h, c.gust, 'km/h'), inch = /^in/i.test(r); return { t: esc(t), r: esc(r), g: esc(g), rd: inch ? 2 : 1, C: (v) => (v == null ? v : /F/.test(t) ? (v - 32) / 1.8 : v), MM: (v) => (v == null ? v : inch ? v * 25.4 : v) }; };
// English and German are built in. All other languages of Home Assistant are in pws-station-card-lang.js (made from translations/*.json) and are loaded when needed.
const WSC_ALIAS = { 'es-419': 'es', gsw: 'de', nn: 'nb', no: 'nb' };
const WSC_CODES = ['af', 'ar', 'bg', 'bn', 'bs', 'ca', 'cs', 'cy', 'da', 'el', 'eo', 'es', 'et', 'eu', 'fa', 'fi', 'fr', 'fy', 'ga', 'gl', 'he', 'hi', 'hr', 'hu', 'hy', 'id', 'is', 'it', 'ja', 'ka', 'ko', 'lb', 'lt', 'lv', 'mk', 'ml', 'ms', 'nb', 'nl', 'pl', 'pt', 'pt-BR', 'ro', 'ru', 'sk', 'sl', 'sq', 'sr', 'sr-Latn', 'sv', 'ta', 'te', 'th', 'tr', 'uk', 'ur', 'vi', 'zh-Hans', 'zh-Hant'];
const WSC_CARDS = new Set(), WSC_WAIT = {};
const WSC_LOAD = (l) => {
  if (WSC_WAIT[l]) return;
  WSC_WAIT[l] = import(new URL('./pws-station-card-lang.js?v=' + WSC_VERSION, import.meta.url)).then((m) => {
    const x = m.load(l); if (!x) return;
    WSC_FORM[l] = x.WSC_FORM; WSC_I18N[l] = x.WSC_I18N; ZF_I18N[l] = x.ZF_I18N;
    WSC_CARDS.forEach((ref) => { const c = ref.deref(); if (!c) { WSC_CARDS.delete(ref); return; } const h = c._hass || c._h; if (h) { c._sig = null; c.hass = h; } });
  }).catch((e) => console.warn('pws-station-card: language file not loaded, texts stay in English', e));
};
const WSC_LANG = (h) => {
  const w = String((h && ((h.locale && h.locale.language) || h.language)) || 'en'), l = WSC_ALIAS[w] || (WSC_CODES.includes(w) ? w : w.split('-')[0]);
  if (WSC_I18N[l]) return l;
  if (WSC_CODES.includes(l)) WSC_LOAD(l);
  return 'en';
};
const WSC_I18N = {
  en: {
    dirs: ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'],
    comp: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
    range: { day: 'Day', week: 'Week', month: 'Month', year: 'Year', all: 'All' },
    last: { day: 'Last 24 hours', week: 'Last 7 days', month: 'Last 30 days', year: 'Last 12 months', all: 'All data' }, wk: 'Week', prev: 'Previous year', back: 'Back', fwd: 'Forward', cmp: 'Compare with previous year', nocmp: 'no data for the previous year', gap: 'Gap = no data',
    heat: { title: 'Months at a glance', mean: 'Ø temp.', max: 'Max', min: 'Min', rain: 'Rain', year: 'Year', part: '* incomplete' },
    rec: { title: 'Records', hot: 'Warmest', cold: 'Coldest', span: 'Largest daily range', wet: 'Wettest day', gust: 'Strongest gust', dry: 'Longest dry spell', days: 'days', since: 'since' },
    day: { title: 'Notable days per year', ice: 'Ice days', icex: 'max below 0 °C', frost: 'Frost days', frostx: 'min below 0 °C', summer: 'Summer days', summerx: 'max 25 °C or more', hot: 'Hot days', hotx: 'max 30 °C or more', trop: 'Tropical nights', tropx: 'not below 20 °C', rain: 'Rain days', rainx: '1 mm or more', sum: 'Rain total', avg: 'Ø temperature', from: 'from' },
    otd: { title: 'On this day', today: 'today so far', max: 'Max', min: 'Min', rain: 'Rain', gust: 'Gust' },
    clock: '', now: 'Live · just updated', secs: (s) => `Live · updated ${s} s ago`, mins: (live, m) => `${live ? 'Live' : 'No new data'} · updated ${m} min ago`,
    feels: (v) => `feels like ${v}°`, hum: (v) => `${v} % humidity`, wind: (v, d, u) => `💨 ${v} ${u}${d ? ' from ' + d : ''}`, rain: (v, u) => `☔ ${v} ${u} today`, press: (v, u) => `⏲ ${v} ${u}`,
    pond: { full: '🐟 Pond filled', drain: '🎣 Pond is being drained', fill: (p) => `💧 Pond is filling · ${p} %`, empty: (m) => `🌾 Pond drained · filling from ${m}` },
    stat: { max: 'Max', min: 'Min', mean: 'Mean', sum: 'Total', dmax: 'Max / day' }, rows: ['Today', 'Month', 'Year'], peak: 'Highest today', calmp: (p) => `${p} % calm`,
    loading: 'Loading …', nodata: 'No data in this period', calm: 'Calm', calmAll: 'Calm during the whole period',
    strongest: (d, v, u) => `Strongest wind from ${d} (Ø ${v} ${u})`, main: (d, p) => `Main direction ${d} (${p} %)`,
    hours: ['24 h', '3 days', '7 days'], notenough: 'Not enough data for a chart',
    sum: 'Total', avg: 'Average', min: 'Min', max: 'Max',
  },
  de: {
    dirs: ['N', 'NNO', 'NO', 'ONO', 'O', 'OSO', 'SO', 'SSO', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'],
    comp: ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'],
    range: { day: 'Tag', week: 'Woche', month: 'Monat', year: 'Jahr', all: 'Alles' },
    last: { day: 'Letzte 24 Stunden', week: 'Letzte 7 Tage', month: 'Letzte 30 Tage', year: 'Letzte 12 Monate', all: 'Alle Daten' }, wk: 'Woche', prev: 'Vorjahr', back: 'Zurück', fwd: 'Vor', cmp: 'Mit dem Vorjahr vergleichen', nocmp: 'keine Vorjahresdaten', gap: 'Lücke = keine Daten',
    heat: { title: 'Monate auf einen Blick', mean: 'Ø Temp.', max: 'Max', min: 'Min', rain: 'Regen', year: 'Jahr', part: '* unvollständig' },
    rec: { title: 'Rekorde', hot: 'Wärmste Messung', cold: 'Kälteste Messung', span: 'Größter Unterschied an einem Tag', wet: 'Nassester Tag', gust: 'Stärkste Böe', dry: 'Längste Trockenzeit', days: 'Tage', since: 'seit' },
    day: { title: 'Besondere Tage je Jahr', ice: 'Eistage', icex: 'ganztags unter 0 °C', frost: 'Frosttage', frostx: 'zeitweise unter 0 °C', summer: 'Sommertage', summerx: 'ab 25 °C', hot: 'Hitzetage', hotx: 'ab 30 °C', trop: 'Tropennächte', tropx: 'nicht unter 20 °C', rain: 'Regentage', rainx: 'ab 1 mm', sum: 'Regen gesamt', avg: 'Ø Temperatur', from: 'ab' },
    otd: { title: 'Heute vor Jahren', today: 'heute bisher', max: 'Max', min: 'Min', rain: 'Regen', gust: 'Böe' },
    clock: ' Uhr', now: 'Live · gerade aktualisiert', secs: (s) => `Live · aktualisiert vor ${s} s`, mins: (live, m) => `${live ? 'Live' : 'Keine neuen Daten'} · aktualisiert vor ${m} min`,
    feels: (v) => `gefühlt ${v}°`, hum: (v) => `${v} % Feuchte`, wind: (v, d, u) => `💨 ${v} ${u}${d ? ' aus ' + d : ''}`, rain: (v, u) => `☔ ${v} ${u} heute`, press: (v, u) => `⏲ ${v} ${u}`,
    pond: { full: '🐟 Teich gefüllt', drain: '🎣 Abfischen · Teich wird abgelassen', fill: (p) => `💧 Teich wird gefüllt · ${p} %`, empty: (m) => `🌾 Teich abgelassen · Füllung ab ${m}` },
    stat: { max: 'Max', min: 'Min', mean: 'Mittel', sum: 'Summe', dmax: 'Max / Tag' }, rows: ['Heute', 'Monat', 'Jahr'], peak: 'Höchster Wert heute', calmp: (p) => `${p} % windstill`,
    loading: 'Lade …', nodata: 'Keine Daten im Zeitraum', calm: 'Windstill', calmAll: 'Windstill im gesamten Zeitraum',
    strongest: (d, v, u) => `Stärkster Wind aus ${d} (Ø ${v} ${u})`, main: (d, p) => `Hauptrichtung ${d} (${p} %)`,
    hours: ['24 h', '3 Tage', '7 Tage'], notenough: 'Nicht genügend Daten für die Grafik',
    sum: 'Summe', avg: 'Durchschn.', min: 'Min', max: 'Max',
  },
};
const REVIEW = ['heat', 'records', 'days', 'thisday'];
const VARIANTS = ['header', 'range', 'dial', 'thermo', 'rain', 'compass', 'rose', 'chart', ...REVIEW];
const NOENTITY = ['header', 'range', ...REVIEW];
const BLUES = ['#9bd8ff', '#4aa3e8', '#1f5fa8'];
const rid = () => Math.random().toString(36).slice(2, 9);
const RANGES = { day: { h: 24, p: '5minute', bar: 'hour' }, week: { h: 168, p: 'hour', bar: 'day' }, month: { h: 720, p: 'day', bar: 'day' }, year: { h: 8760, p: 'day', bar: 'month' }, all: { p: 'week', bar: 'month' } };
const getRange = () => { try { const r = localStorage.getItem('pws-station-card-range'); return RANGES[r] ? r : 'day'; } catch (e) { return 'day'; } };
// Paging: 0 = the rolling window up to now, n = the n-th full calendar period before the current one (not kept across reloads).
const WSC_NAV = (window.__pwsStationNav = window.__pwsStationNav || { off: 0 });
const getCmp = () => { try { return localStorage.getItem('pws-station-card-cmp') === '1'; } catch (e) { return false; } };
const yearBack = (t) => { const d = new Date(t); d.setFullYear(d.getFullYear() - 1); return d.getTime(); };
const wscWindow = (rk, off, since) => {
  const now = Date.now(), d = new Date(); d.setHours(0, 0, 0, 0);
  if (rk === 'all') return { t0: since || now - 3 * 8760 * 3600e3, t1: now };
  if (!off) return { t0: now - RANGES[rk].h * 3600e3, t1: now };
  let a, b;
  if (rk === 'day') { a = new Date(d); a.setDate(a.getDate() - off); b = new Date(a); b.setDate(b.getDate() + 1); }
  else if (rk === 'week') { a = new Date(d); a.setDate(a.getDate() - (a.getDay() + 6) % 7 - 7 * off); b = new Date(a); b.setDate(b.getDate() + 7); }
  else if (rk === 'month') { a = new Date(d.getFullYear(), d.getMonth() - off, 1); b = new Date(d.getFullYear(), d.getMonth() - off + 1, 1); }
  else { a = new Date(d.getFullYear() - off, 0, 1); b = new Date(d.getFullYear() - off + 1, 0, 1); }
  return { t0: a.getTime(), t1: b.getTime() };
};
const isoWeek = (t) => { const d = new Date(t); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7); const j = new Date(d.getFullYear(), 0, 4, 12); return 1 + Math.round(((d - j) / 864e5 - 3 + (j.getDay() + 6) % 7) / 7); };
// First recorded month, shared by all cards.
let wscFirst = null;
const wscSince = (h, id) => wscFirst || (wscFirst = h.callWS({ type: 'recorder/statistics_during_period', start_time: '2000-01-01T00:00:00Z', statistic_ids: [id], period: 'month', types: ['mean', 'change'] })
  .then((m) => { const r = (m && m[id]) || []; if (!r.length) return null; const e = new Date(r[0].end).toISOString(); return h.callWS({ type: 'recorder/statistics_during_period', start_time: new Date(r[0].start).toISOString(), end_time: e, statistic_ids: [id], period: 'day', types: ['mean', 'change'] }).then((d) => ((d && d[id] && d[id][0]) || r[0]).start); })
  .catch((e) => { wscFirst = null; throw e; }));
// Daily values of the whole archive, shared by the review cards for ten minutes.
const wscDays = {};
const wscArchive = (h, c) => {
  const ids = [c.temp, c.rain, c.gust].filter(Boolean), key = ids.join(), e = wscDays[key];
  if (e && Date.now() - e.t < 600000) return e.p;
  const p = h.callWS({ type: 'recorder/statistics_during_period', start_time: '2000-01-01T00:00:00Z', statistic_ids: ids, period: 'day', types: ['min', 'mean', 'max', 'change'] }).then((d) => {
    const m = new Map(), get = (t) => { const x = new Date(t), k = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; if (!m.has(k)) m.set(k, { k, t, y: x.getFullYear(), m: x.getMonth(), d: x.getDate() }); return m.get(k); };
    ((d && d[c.temp]) || []).forEach((r) => { const o = get(r.start); o.min = r.min; o.max = r.max; o.mean = r.mean; });
    ((d && d[c.rain]) || []).forEach((r) => { if (r.change != null) get(r.start).rain = Math.max(0, r.change); });
    ((d && d[c.gust]) || []).forEach((r) => { get(r.start).gust = r.max; });
    return [...m.values()].sort((a, b) => a.t - b.t);
  });
  wscDays[key] = { t: Date.now(), p }; p.catch(() => { delete wscDays[key]; });
  return p;
};
// Colours follow the Home Assistant theme; `theme: dark|light` forces a fixed palette.
const VARS = 'ha-card{--wb:var(--ha-card-background,var(--card-background-color,#fff));--wt:var(--primary-text-color,#212121);--w2:var(--secondary-text-color,#727272);--wg:var(--divider-color,rgba(0,0,0,.12));--wh:var(--secondary-background-color,#eceff1);--wa:var(--primary-color,#03a9f4)}'
  + 'ha-card.dk{--wb:#1b1f24;--wt:#eef1f4;--w2:#9aa3ab;--wg:#343a41;--wh:#2a3037;background:#1b1f24}ha-card.lt{--wb:#fff;--wt:#22272c;--w2:#6b737b;--wg:#e3e6e9;--wh:#eef0f2;background:#fff}';
const STAT_COL = { max: '#e5533d', min: '#4a90e2', mean: '#f2b632', sum: '#3bb4d6', dmax: '#1f7fa6' };
const CSS = `
:host{display:block;height:100%}
ha-card{display:block;color:var(--wt);padding:16px;box-sizing:border-box;height:100%;cursor:pointer;overflow:hidden}
ha-card.header{cursor:default;padding:0;position:relative;min-height:176px;color:#fff;background:#14181c;font-family:inherit}
.sky{position:absolute;top:0;left:0;width:100%;height:100%;max-width:none}
.hx{position:relative;display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:16px 20px 0;text-shadow:0 1px 5px rgba(0,0,0,.5)}
.hr{text-align:end}.ht{font-size:56px;font-weight:200;line-height:1;white-space:nowrap}.hf{font-size:13px;margin-top:4px}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#43d17a;animation:lv 1.8s infinite}.dot.off{background:#9aa3ab;animation:none}
@keyframes lv{0%{box-shadow:0 0 0 0 rgba(67,209,122,.75)}100%{box-shadow:0 0 0 9px rgba(67,209,122,0)}}
.ch{position:relative;display:flex;flex-wrap:wrap;gap:6px;padding:26px 20px 14px}
.ch span{font-size:12.5px;background:rgba(0,0,0,.36);border-radius:99px;padding:4px 10px;white-space:nowrap}
.cl{animation:cl 90s linear infinite}@keyframes cl{from{transform:translateX(-170px)}to{transform:translateX(640px)}}
.tw{animation:tw 3s ease-in-out infinite}@keyframes tw{50%{opacity:.3}}
.rn{animation:rn .8s linear infinite}@keyframes rn{from{transform:translate(0,-20px)}to{transform:translate(-40px,150px)}}
.wv{animation:wv 6s ease-in-out infinite alternate}@keyframes wv{from{transform:translateX(-10px)}to{transform:translateX(10px)}}
.rd{animation:rd 5s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:50% 100%}@keyframes rd{from{transform:rotate(-2.5deg)}to{transform:rotate(2.5deg)}}
.fj{animation:fj 17s ease-in-out infinite;transform-box:fill-box;transform-origin:center;opacity:0}@keyframes fj{0%,86%{opacity:0;transform:translate(0,22px) rotate(-50deg)}88%{opacity:1}93%{transform:translate(18px,-18px) rotate(0deg);opacity:1}98%{opacity:1}100%{transform:translate(36px,22px) rotate(55deg);opacity:0}}
.rw{animation:rw 3.5s linear infinite}@keyframes rw{from{transform:translateX(0)}to{transform:translateX(-50px)}}
ha-card.range{cursor:default;padding:8px;display:flex;justify-content:center;align-items:center}
.hd{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:8px}
.t{font-size:16px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.u{font-size:12px;color:var(--w2);white-space:nowrap}
.g{display:flex;justify-content:center;align-items:center;min-height:200px;flex:1}
ha-card.dial,ha-card.thermo,ha-card.rain,ha-card.compass,ha-card.rose{display:flex;flex-direction:column;min-height:372px}
svg{width:100%;max-width:240px;height:auto;display:block;overflow:visible}
svg.c{max-width:none}
.st{display:grid;grid-template-columns:auto repeat(3,1fr);gap:5px 10px;margin-top:14px;padding-top:12px;border-top:1px solid var(--wg);font-size:13px;font-variant-numeric:tabular-nums}
.st .h{font-size:11px;color:var(--w2);text-transform:uppercase;letter-spacing:.06em;text-align:end}
.st .l{color:var(--w2);display:flex;align-items:center;gap:7px;white-space:nowrap}
.st .l i,.k i{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none}
.st .v{text-align:end;font-weight:500;white-space:nowrap}
.s{text-align:center;font-size:13px;color:var(--w2);margin-top:8px}
.bw{display:flex;justify-content:center;margin-top:12px}
.b{display:inline-flex;flex-wrap:wrap;gap:2px;padding:3px;border-radius:10px;background:var(--wh)}
button,a.l{font:inherit;font-size:13px;border:none;border-radius:8px;padding:5px 12px;background:transparent;color:var(--w2);cursor:pointer;text-decoration:none;white-space:nowrap}
button:hover,a.l:hover{color:var(--wt)}
button.on,a.l.on{background:var(--wb);color:var(--wt);box-shadow:0 1px 3px rgba(0,0,0,.2);font-weight:500}
.hn{font-size:30px;font-weight:300;line-height:1.15}
.hl{font-size:15px;margin-top:3px}
.hu{font-size:12px;margin-top:8px;display:flex;align-items:center;gap:7px}
.nav{position:relative;display:inline-flex;flex-wrap:wrap;gap:2px;margin:0 20px 12px;padding:3px;border-radius:10px;background:rgba(0,0,0,.32);backdrop-filter:blur(4px)}
.nav a.l{color:rgba(255,255,255,.85)}.nav a.l:hover{color:#fff}.nav a.l.on{background:rgba(255,255,255,.92);color:#14181c;text-shadow:none}
.k{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:13px;color:var(--w2);margin:0 0 6px;min-height:18px}
.k span{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}.k b{color:var(--wt);font-weight:500}
.k i.p{opacity:.45}
ha-card.range{flex-wrap:wrap;gap:8px 14px}
.pg{display:inline-flex;align-items:center;gap:4px;min-width:250px;justify-content:center}
.pg b{font-weight:500;font-size:14px;min-width:160px;text-align:center}
.pg button,.cp{border:1px solid var(--wg);background:none;color:var(--wt);font:inherit;font-size:18px;line-height:1;min-width:40px;height:40px;border-radius:10px;cursor:pointer}
.pg button:disabled{opacity:.3;cursor:default}
.cp{font-size:13px;padding:0 12px}.cp.on{background:var(--wa);border-color:var(--wa);color:var(--text-primary-color,#fff)}
.cp:disabled{opacity:.4;cursor:default}
button:focus-visible{outline:2px solid var(--wa);outline-offset:2px}
ha-card.heat,ha-card.records,ha-card.days,ha-card.thisday{cursor:default;container-type:inline-size}
.hh{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;justify-content:space-between;margin-bottom:12px}
.hm{display:grid;grid-template-columns:auto repeat(12,minmax(0,1fr)) minmax(0,1.35fr);gap:3px;font-size:13px;font-variant-numeric:tabular-nums}
.hm>span{display:flex;align-items:center;justify-content:center;min-height:42px;border-radius:6px;white-space:nowrap}
.hm>.mh{min-height:20px;font-size:12px;color:var(--w2)}.hm>.yh{padding-inline-end:8px;font-weight:500}.hm>.e{background:var(--wh);opacity:.5}
.hm>.ys{font-weight:600;border:1px solid var(--wg);margin-inline-start:4px}
.hm .n{display:none}
.nt{font-size:12px;color:var(--w2);margin-top:8px}
.rl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:10px}
.rl>div{border:1px solid var(--wg);border-radius:10px;padding:12px 14px}
.rl .rn1{font-size:13px;color:var(--w2)}.rl .rv{font-size:24px;font-weight:500;line-height:1.3}.rl .rd1{font-size:13px}
.rl .ry{font-size:12px;color:var(--w2);margin-top:6px;line-height:1.5}
.tb{width:100%;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums}
.tb th{font-weight:500;color:var(--w2);font-size:13px;text-align:end;padding:4px 0 8px 10px}.tb td{text-align:end;padding:8px 0 8px 10px;border-top:1px solid var(--wg);white-space:nowrap}
.tb td:first-child,.tb th:first-child{text-align:start;padding-inline-start:0;white-space:normal}.tb small{display:block;color:var(--w2);font-size:12px;font-weight:400}
@container (max-width:640px){.hm{gap:2px;font-size:11px}.hm>span{min-height:34px;border-radius:4px}.hm .n{display:inline}.hm .w{display:none}.hm>.yh{padding-inline-end:3px}.hm>.mh{font-size:10px}.hm>.ys{margin-inline-start:2px}}
`;

// Labels of the visual editor follow the language of the Home Assistant user.
const WSC_UI = (o) => { const el = document.querySelector('home-assistant'); return o[WSC_LANG(el && el.hass)]; };
const WSC_FORM = {
  en: {
    variant: 'Variant', v: { header: 'Header', range: 'Time range switch', dial: 'Dial', thermo: 'Thermometer', rain: 'Rain gauge', compass: 'Wind compass', rose: 'Wind rose', chart: 'History chart', heat: 'Months at a glance', records: 'Records', days: 'Notable days per year', thisday: 'On this day' },
    entity: 'Sensor', entity_: 'Header: the outdoor temperature. Compass and wind rose: the wind direction', name: 'Name', unit: 'Unit', decimals: 'Decimals', min: 'Minimum', max: 'Maximum', stats: 'Statistics below', stat: { max: 'Max', min: 'Min', mean: 'Mean' }, stat_entity: 'Total rain', stat_entity_: 'Ever-increasing sensor for monthly and yearly sums',
    speed_entity: 'Wind speed', mode: 'Mode', m: { line: 'Lines (chart)', bar: 'Bars with sums (chart)', dots: 'Dots (chart)', speed: 'Average speed per direction (wind rose)' }, calm: 'Calm below', ymin: 'Axis from', ymax: 'Axis to', theme: 'Colours', t: { dark: 'Always dark', light: 'Always light' },
    since_entity: 'Beginning of the records', since_entity_: 'Sensor whose first value marks the start of “All”, e.g. the outdoor temperature', temp: 'Outdoor temperature', rain: 'Total rain', rain_: 'Ever-increasing sensor', gust: 'Wind gust',
    title: 'Title', location: 'Subtitle', feels: 'Feels like', humidity: 'Humidity', wind: 'Wind speed', wind_dir: 'Wind direction', rain_today: 'Rain today', rain_rate: 'Rain rate', pressure: 'Air pressure', prefix: 'Entity ID prefix', prefix_: 'Used for the live indicator, e.g. sensor.station_', links: 'Tabs', label: 'Label', path: 'Path',
    dewpoint: 'Dew point', weather: 'Multi-day forecast', compact: 'Compact', navigation_path: 'Open on tap (compact)', show_note: 'Show the explanation', months: 'Months at a glance', chart: 'History', dial: 'Dial', today: 'Rain today',
  },
  de: {
    variant: 'Variante', v: { header: 'Kopfbereich', range: 'Zeitraum-Umschalter', dial: 'Rundinstrument', thermo: 'Thermometer', rain: 'Regenmesser', compass: 'Windkompass', rose: 'Windrose', chart: 'Verlaufsdiagramm', heat: 'Monate auf einen Blick', records: 'Rekorde', days: 'Besondere Tage je Jahr', thisday: 'Heute vor Jahren' },
    entity: 'Sensor', entity_: 'Kopfbereich: Außentemperatur. Kompass und Windrose: Windrichtung', name: 'Name', unit: 'Einheit', decimals: 'Nachkommastellen', min: 'Minimum', max: 'Maximum', stats: 'Statistik darunter', stat: { max: 'Max', min: 'Min', mean: 'Mittel' }, stat_entity: 'Regen gesamt', stat_entity_: 'Fortlaufend steigender Sensor für Monats- und Jahressummen',
    speed_entity: 'Windgeschwindigkeit', mode: 'Darstellung', m: { line: 'Linien (Diagramm)', bar: 'Balken mit Summen (Diagramm)', dots: 'Punkte (Diagramm)', speed: 'Mittlere Geschwindigkeit je Richtung (Windrose)' }, calm: 'Windstill unter', ymin: 'Achse von', ymax: 'Achse bis', theme: 'Farben', t: { dark: 'Immer dunkel', light: 'Immer hell' },
    since_entity: 'Beginn der Aufzeichnung', since_entity_: 'Sensor, dessen erster Wert den Anfang von „Alles“ bestimmt, z. B. die Außentemperatur', temp: 'Außentemperatur', rain: 'Regen gesamt', rain_: 'Fortlaufend steigender Sensor', gust: 'Windböe',
    title: 'Titel', location: 'Untertitel', feels: 'Gefühlte Temperatur', humidity: 'Luftfeuchte', wind: 'Windgeschwindigkeit', wind_dir: 'Windrichtung', rain_today: 'Regen heute', rain_rate: 'Regenrate', pressure: 'Luftdruck', prefix: 'Anfang der Entitäts-ID', prefix_: 'Für die Live-Anzeige, z. B. sensor.station_', links: 'Reiter', label: 'Beschriftung', path: 'Pfad',
    dewpoint: 'Taupunkt', weather: 'Mehrtagesvorhersage', compact: 'Kompakt', navigation_path: 'Beim Antippen öffnen (kompakt)', show_note: 'Erklärung anzeigen', months: 'Monate auf einen Blick', chart: 'Verlauf', dial: 'Rundinstrument', today: 'Regen heute',
  },
};
// Sensors of a weather station: entities on the same device as a wind sensor.
const wscKind = (h, id) => {
  const s = h && h.states && h.states[id]; if (!s || !id.startsWith('sensor.')) return '';
  const a = s.attributes || {}, dc = a.device_class || '', u = a.unit_of_measurement || '', n = id + ' ' + (a.friendly_name || ''), total = /^total/.test(a.state_class || '');
  if (dc === 'wind_direction' || (u === '°' && /wind|direction|richtung/i.test(n))) return 'dir';
  if (dc === 'wind_speed' || dc === 'speed') return /gust|b(ö|oe|o)e/i.test(n) ? 'gust' : /wind/i.test(n) || dc === 'wind_speed' ? 'wind' : '';
  if (dc === 'temperature') return /indoor|innen|inside|dew|taupunkt|chill|feel|gef(ü|ue|u)hl|batter/i.test(n) ? 'temp2' : 'temp';
  if (dc === 'precipitation') return /total|gesamt/i.test(n) && total ? 'total' : /daily|today|heute|tag/i.test(n) ? 'daily' : total ? 'rain' : '';
  if (/pressure$/.test(dc) && !/deficit|vpd/i.test(n)) return /absolut/i.test(n) ? 'press2' : 'press';
  if (/uv/i.test(u) || /uv.?index/i.test(n)) return 'uv';
  return '';
};
const wscStation = (h, id) => {
  const dev = h && h.entities && h.entities[id] && h.entities[id].device_id, o = {}; if (!dev) return null;
  Object.keys(h.entities).forEach((k) => { if (h.entities[k].device_id !== dev) return; const t = wscKind(h, k); if (t && !o[t]) o[t] = k; });
  return o.wind || o.gust || o.dir ? o : null;
};
const wscSuggest = (h, id) => {
  const k = wscKind(h, id), S = k && wscStation(h, id); if (!S) return null;
  const T = WSC_FORM[WSC_LANG(h)], type = 'custom:pws-station-card', F = /F/.test(unitOf(h, id, '')), chart = { label: T.v.chart, config: { type, variant: 'chart', entity: id } }, all = { temp: S.temp, rain: S.total, ...(S.gust ? { gust: S.gust } : {}) }, review = S.temp && S.total ? ['heat', 'records'].map((variant) => ({ label: T.v[variant], config: { type, variant, ...all } })) : [];
  if (k === 'temp') return [{ label: T.v.thermo, config: { type, variant: 'thermo', entity: id, ...(F ? { min: -5, max: 105 } : {}) } }, chart, ...review];
  if (k === 'temp2') return [chart];
  if (k === 'dir') return [{ label: T.v.compass, config: { type, variant: 'compass', entity: id } }, { label: T.v.rose, config: { type, variant: 'rose', entity: id, ...(S.wind ? { speed_entity: S.wind } : {}) } }];
  if (k === 'uv') return [{ label: T.v.dial, config: { type, variant: 'dial', entity: id, max: 12, decimals: 0, unit: '', ticks: [0, 3, 6, 8, 11], colors: ['#7ac70c', '#a8d51a', '#f5e663', '#f5b942', '#f08a24', '#e0362c', '#b02a7c', '#7c3aed'], stats: ['max'] } }, chart];
  if (k === 'daily' && S.total) return { config: { type, variant: 'rain', entity: id, stat_entity: S.total, ...(/^in/i.test(unitOf(h, id, '')) ? { max: 2 } : {}) } };
  if (k === 'total' || k === 'rain') return [{ label: T.v.chart, config: { type, variant: 'chart', mode: 'bar', entity: id } }, ...(k === 'total' ? review : [])];
  return { config: chart.config };
};
// Numbers and times follow the user's Home Assistant profile (number format, 12/24 hours).
let WSC_F = { n: 'en', t: {} }, WSC_L = null;
const WSC_SYNC = (h) => {
  const l = (h && h.locale) || null; if (!l || l === WSC_L) return; WSC_L = l;
  const num = { comma_decimal: 'en-US', decimal_comma: 'de', space_comma: 'fr', quote_decimal: 'de-CH', system: undefined }, f = l.number_format in num ? num[l.number_format] : l.language || 'en';
  let n = f; try { new Intl.NumberFormat(f); } catch (e) { n = 'en'; }
  WSC_F = { n, t: l.time_format === '12' ? { hour: 'numeric', hour12: true } : l.time_format === '24' ? { hourCycle: 'h23' } : {} };
};
// Accessibility: keyboard operation, names for screen readers, visible focus, no motion when the system asks for it.
const WSC_A11Y = (card, o) => {
  if (!card._i18n) { card._i18n = true; WSC_CARDS.add(new WeakRef(card)); }
  const root = card.shadowRoot; if (!root || root._a11y) return; root._a11y = true;
  try { const s = new CSSStyleSheet(); s.replaceSync('@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}svg{direction:ltr}:is(button,a,input,select,[tabindex]):focus-visible{outline:2px solid var(--primary-color,#03a9f4);outline-offset:-2px}'); root.adoptedStyleSheets = [...root.adoptedStyleSheets, s]; } catch (e) { /* old browser */ }
  const all = (q) => (q ? [...root.querySelectorAll(q)] : []), set = (e, k, v) => { if (v && !e.hasAttribute(k)) e.setAttribute(k, v); }, txt = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
  const foc = () => all('button,a[href],input,select,[tabindex="0"]');
  // Name of a field or group: the label in front of it; for a switch the chosen side.
  const before = (e) => { for (let n = e; n && n !== root; n = n.parentNode) for (let p = n.previousElementSibling; p; p = p.previousElementSibling) if (p.matches(o.label)) return txt(p.querySelector('.on') || p); return ''; };
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
  let last = null;
  // Right-to-left languages: a number and its unit stay together and in their order.
  const ltr = () => {
    if (getComputedStyle(card).direction !== 'rtl') return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), l = []; while (w.nextNode()) l.push(w.currentNode);
    const unit = '(?:°[CF]?|%|mph|km\\/h|m\\/s|kn|Bft|mm|cm|in|hPa|mbar|inHg|mmHg|kPa|psi|kg|g|AM|PM|min|h|s)(?:\\/h)?(?![A-Za-z])(?:\\s?\\/\\s?3\\s?h)?', num = '\\d(?:[\\d.,:/–]*\\d)?'; const re = new RegExp(`(?<![\\w.,])(?:[-+−]?${num}\\s?${unit}|[-+−]${num})|°[CF]`, 'g');
    l.forEach((n) => { if (/[\d°]/.test(n.data) && !n.data.includes('\u2066') && !n.parentNode.closest('style,svg,option')) n.data = n.data.replace(re, '\u2066$&\u2069'); });
  };
  const run = () => {
    ltr();
    all(o.keys).forEach((e) => { if (!e.matches('button,a')) { set(e, 'tabindex', '0'); set(e, 'role', 'button'); } });
    all(o.toggles).forEach((e) => set(e, 'aria-pressed', String(e.classList.contains('on'))));
    all(o.hide).forEach((e) => set(e, 'aria-hidden', 'true'));
    all(o.alert).forEach((e) => set(e, 'role', 'alert'));
    if (o.label) { all('input:not([type=checkbox]),select').forEach((e) => set(e, 'aria-label', before(e))); all(o.groups).forEach((e) => { set(e, 'role', 'group'); set(e, 'aria-label', before(e)); }); }
    all('svg').forEach((e) => { const n = o.svg ? o.svg(e, txt, card) : ''; if (n) { set(e, 'role', 'img'); set(e, 'aria-label', n); } else if (!e.hasAttribute('role')) set(e, 'aria-hidden', 'true'); });
    if (o.more) o.more(root, set, card);
    if (calm) all('animate,animateTransform,animateMotion').forEach((e) => e.remove());
    // The card is redrawn on updates: give the focus back to the same control.
    if (last && !last.el.isConnected && !root.activeElement) { const n = foc()[last.i]; if (n && n.tagName === last.el.tagName) setTimeout(() => { if (n.isConnected && !root.activeElement) n.focus({ preventScroll: true }); }); else last = null; }
  };
  root.addEventListener('focusin', (e) => { last = { el: e.target, i: foc().indexOf(e.target) }; });
  root.addEventListener('focusout', (e) => { const el = e.target; setTimeout(() => { if (last && last.el === el && el.isConnected) last = null; }); });
  root.addEventListener('keydown', (e) => { const t = e.target; if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && o.keys && t.matches(o.keys) && !t.matches('button,a')) { e.preventDefault(); t.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true })); } });
  new MutationObserver(run).observe(root, { childList: true });  new MutationObserver(ltr).observe(root, { childList: true, subtree: true }); run();
};
class WeatherStationCard extends HTMLElement {
  static getStubConfig(h) { const t = Object.keys((h && h.states) || {}).filter((i) => wscKind(h, i) === 'temp'), e = t.find((i) => wscStation(h, i)) || t[0]; return e ? { variant: 'thermo', entity: e } : { variant: 'dial', entity: '' }; }
  static getConfigForm() {
    const T = WSC_UI(WSC_FORM), V = (...value) => ({ visible: { field: 'variant', operator: 'in', value } }), INS = ['dial', 'thermo', 'rain', 'compass', 'rose', 'chart'], opt = (o) => Object.keys(o).map((value) => ({ value, label: o[value] }));
    const ent = (name, vis, required) => ({ name, ...(required ? { required } : {}), ...vis, selector: { entity: { filter: { domain: 'sensor' } } } }), text = (name, vis) => ({ name, ...vis, selector: { text: {} } }), num = (name, vis) => ({ name, ...vis, selector: { number: { mode: 'box', step: 'any' } } }), H = V('header'), W = V(...REVIEW);
    return {
      schema: [
        { name: 'variant', required: true, selector: { select: { mode: 'dropdown', options: opt(T.v) } } },
        ent('entity', V('header', ...INS), true), ent('stat_entity', V('rain'), true), ent('speed_entity', V('rose')),
        ent('temp', W, true), ent('rain', W, true), ent('gust', W), ent('since_entity', V('range')),
        { name: 'mode', ...V('chart', 'rose'), selector: { select: { mode: 'dropdown', options: opt(T.m) } } },
        text('name', V(...INS)), text('unit', V(...INS)), num('decimals', V(...INS)),
        num('min', V('dial', 'thermo', 'rain')), num('max', V('dial', 'thermo', 'rain')), num('ymin', V('chart')), num('ymax', V('chart')), num('calm', V('rose')),
        { name: 'stats', ...V('dial', 'thermo'), selector: { select: { multiple: true, options: opt(T.stat) } } },
        text('title', H), text('location', H), ...['feels', 'humidity', 'wind', 'wind_dir', 'rain_today', 'rain_rate', 'pressure'].map((n) => ent(n, H)), text('prefix', H),
        { name: 'links', ...H, selector: { object: { multiple: true, label_field: 'label', description_field: 'path', fields: { label: { label: T.label, required: true, selector: { text: {} } }, path: { label: T.path, required: true, selector: { text: {} } } } } } },
        { name: 'theme', ...V(...INS), selector: { select: { mode: 'dropdown', options: opt(T.t) } } },
      ],
      computeLabel: (x) => T[x.name], computeHelper: (x) => T[x.name + '_'],
    };
  }
  setConfig(c) {
    if (!c || !VARIANTS.includes(c.variant)) throw new Error('variant must be one of ' + VARIANTS.join(', '));
    if (!NOENTITY.includes(c.variant) && !c.entity) throw new Error('entity is required');
    if (REVIEW.includes(c.variant) && (!c.temp || !c.rain)) throw new Error('temp and rain are required');
    if (c.variant === 'rain' && !c.stat_entity) throw new Error('stat_entity is required for the rain variant');
    this._c = c; this._stats = null; this._bins = null; this._chart = null; this._sig = null; this._last = 0; this._roseH = c.hours || 24; this._days = null; this._mode = this._mode || 'mean';
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' }); WSC_A11Y(this, { keys: 'ha-card:not(.header):not(.range) > .hd > .t', toggles: 'button[data-r], button[data-h], button[data-m]', svg: (e, t, c) => (e.classList.contains('sky') ? '' : e.classList.contains('c') ? [t(c.shadowRoot.querySelector('.hd .t')), ...[...c.shadowRoot.querySelectorAll('.k > span')].map(t)].join(', ') : [t(c.shadowRoot.querySelector('.hd .t')), t(e.querySelector('text[font-weight="500"], text[font-size="17"]')), t(c.shadowRoot.querySelector('.hd .u'))].filter((x, i, a) => x && !(i === 2 && a[1].endsWith(x))).join(' ')) });
  }
  get _t() { return WSC_I18N[WSC_LANG(this._hass)]; }
  get _loc() { return (this._hass && this._hass.locale && this._hass.locale.language) || (this._hass && this._hass.language) || 'en'; }

  set hass(h) { WSC_SYNC(h);
    this._hass = h;
    if (!this._c) return;
    const v = this._c.variant, now = Date.now();
    if (!['header', 'compass'].includes(v) && now - this._last > 300000) { this._last = now; this._load(); }
    const st = this._c.entity && h.states[this._c.entity];
    const sig = v === 'chart' || v === 'range' || REVIEW.includes(v) ? v + WSC_LANG(h) : v === 'header' ? (() => { const P = this._pond(); return [this._phase(), this._raining(), this._frost(), P.st, Math.round(P.L * 25), new Date().getMonth(), WSC_LANG(h)].join('|'); })() : st ? st.state + WSC_LANG(h) : 'x';
    if (sig !== this._sig) { this._sig = sig; this._render(); }
    if (v === 'header') this._hdrUpd();
  }

  connectedCallback() {
    if (!this._c) return;
    if (this._c.variant === 'header') this._tm = setInterval(() => this._hdrUpd(), 5000);
    if (this._c.variant === 'chart' || this._c.variant === 'range') {
      this._onRange = () => { if (this._c.variant === 'chart') { this._chart = null; this._last = Date.now(); this._load(); } this._render(); };
      window.addEventListener('pws-station-card-range', this._onRange);
    }
  }
  disconnectedCallback() { clearInterval(this._tm); if (this._onRange) window.removeEventListener('pws-station-card-range', this._onRange); }
  getCardSize() { return NOENTITY.includes(this._c.variant) ? 2 : 6; }
  getGridOptions() {
    const v = this._c.variant;
    if (NOENTITY.includes(v)) return { columns: 'full', rows: 'auto' };
    if (v === 'chart') return { columns: 18, rows: 'auto', min_columns: 12 };
    return { columns: 12, rows: 'auto', min_columns: 6 };
  }

  async _load() {
    const c = this._c, h = this._hass;
    try {
      if (c.variant === 'rose') await this._loadRose();
      else if (c.variant === 'chart') await this._loadChart();
      else if (REVIEW.includes(c.variant)) this._days = await wscArchive(h, c);
      else if (c.variant === 'range') { if (c.since_entity) this._since = await wscSince(h, c.since_entity); }
      else if (c.variant === 'rain') {
        const id = c.stat_entity, now = new Date();
        const tot = await Promise.all(['month', 'year'].map((p) => h.callWS({ type: 'recorder/statistic_during_period', statistic_id: id, calendar: { period: p }, types: ['change'] })));
        const y0 = new Date(now.getFullYear(), 0, 1), m0 = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
        const d = await h.callWS({ type: 'recorder/statistics_during_period', start_time: y0.toISOString(), statistic_ids: [id], period: 'day', types: ['change'] });
        const rows = (d && d[id]) || [];
        const mx = (a) => (a.length ? Math.max(...a.map((x) => x.change || 0)) : 0);
        this._stats = { month: tot[0].change, year: tot[1].change, maxMonth: mx(rows.filter((x) => x.start >= m0)), maxYear: mx(rows) };
      } else {
        const id = c.stat_entity || c.entity;
        this._stats = await Promise.all(['day', 'month', 'year'].map((p) => h.callWS({ type: 'recorder/statistic_during_period', statistic_id: id, calendar: { period: p }, types: ['max', 'min', 'mean'] })));
      }
    } catch (e) { console.warn('pws-station-card', c.entity, e); }
    this._render();
  }

  async _loadRose() {
    const c = this._c, hrs = this._roseH, ids = [c.entity].concat(c.speed_entity ? [c.speed_entity] : []);
    const d = await this._hass.callWS({ type: 'recorder/statistics_during_period', start_time: new Date(Date.now() - hrs * 3600e3).toISOString(), statistic_ids: ids, period: '5minute', types: ['mean'] });
    const dir = (d && d[c.entity]) || [], sp = new Map(((d && d[c.speed_entity]) || []).map((x) => [x.start, x.mean]));
    const n = new Array(16).fill(0), sum = new Array(16).fill(0); let calm = 0, tot = 0;
    dir.forEach((x) => {
      if (x.mean == null) return;
      const s = sp.get(x.start); tot++;
      if (c.speed_entity && (s == null || s < (c.calm != null ? c.calm : 0.5))) { calm++; return; }
      const i = Math.round(x.mean / 22.5) % 16; n[i]++; sum[i] += s || 0;
    });
    if (hrs === this._roseH) this._bins = { tot, calm: tot ? calm / tot : 0, share: n.map((x) => (tot ? x / tot : 0)), speed: n.map((x, i) => (x ? sum[i] / x : 0)) };
  }

  _series() {
    const c = this._c, T = this._t, DEF = ['#4a90e2', '#f2b632', '#e5533d', '#3bb4d6'];
    if (Array.isArray(c.series)) return c.series.map((x, i) => ({ stat: ['min', 'mean', 'max', 'change'].includes(x && x.stat) ? x.stat : 'mean', entity: x && typeof x.entity === 'string' ? x.entity : undefined, label: String((x && x.label) || ''), color: col(x && x.color, DEF[i % DEF.length]) }));
    if (c.mode === 'bar') return [{ stat: 'change', label: T.sum, color: '#3bb4d6' }];
    if (c.mode === 'dots') return [{ stat: 'mean', label: T.avg, color: '#4a90e2' }];
    const cc = Array.isArray(c.colors) ? c.colors : [], co = (i, d) => col(cc[i], d);
    return [{ stat: 'min', label: T.min, color: co(0, '#4a90e2') }, { stat: 'mean', label: T.avg, color: co(1, '#f2b632') }, { stat: 'max', label: T.max, color: co(2, '#e5533d') }];
  }

  async _loadChart() {
    const c = this._c, rk = getRange(), off = rk === 'all' ? 0 : WSC_NAV.off, cmp = getCmp() && rk !== 'all', key = [rk, off, cmp].join(), R = RANGES[rk], series = this._series(), bar = c.mode === 'bar';
    const ids = [...new Set(series.map((s) => s.entity || c.entity))], since = rk === 'all' ? await wscSince(this._hass, ids[0]) : null, { t0, t1 } = wscWindow(rk, off, since);
    // 5-minute values are only kept for about ten days, older days use hourly values.
    const per = (a) => (bar ? R.bar : R.p === '5minute' && Date.now() - a > 8 * 864e5 ? 'hour' : R.p);
    const get = (a, b) => this._hass.callWS({ type: 'recorder/statistics_during_period', start_time: new Date(a).toISOString(), end_time: new Date(b).toISOString(), statistic_ids: ids, period: per(a), types: bar ? ['change'] : ['min', 'mean', 'max'] }).then((o) => { if (o && per(a) === '5minute') ids.forEach((i) => { const k = SPEED[unitOf(this._hass, i, '')]; if (k && o[i]) o[i] = wscCalm(o[i], k); }); return o; });
    const p0 = yearBack(t0), [d, q] = await Promise.all([get(t0, t1), cmp && c.mode !== 'dots' ? get(p0, yearBack(t1)) : null]);
    if (key === [getRange(), getRange() === 'all' ? 0 : WSC_NAV.off, getCmp() && getRange() !== 'all'].join()) this._chart = { rk, off, d: d || {}, q, t0, t1, step: { '5minute': 3e5, hour: 36e5, day: 864e5, week: 6048e5 }[per(t0)], qstep: { '5minute': 3e5, hour: 36e5, day: 864e5, week: 6048e5 }[per(p0)] };
  }

  _range() {
    const T = this._t, loc = this._loc, rk = getRange(), off = rk === 'all' ? 0 : WSC_NAV.off, w = wscWindow(rk, off, this._since), D = (t, o) => new Date(t).toLocaleDateString(loc, o);
    let l = T.last[rk];
    if (off) l = rk === 'day' ? D(w.t0, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : rk === 'week' ? `${T.wk} ${isoWeek(w.t0)} · ${D(w.t0, { day: 'numeric', month: 'numeric' })}–${D(w.t1 - 1, { day: 'numeric', month: 'numeric', year: 'numeric' })}` : rk === 'month' ? D(w.t0, { month: 'long', year: 'numeric' }) : String(new Date(w.t0).getFullYear());
    else if (rk === 'all' && this._since) l = `${T.rec.since} ${D(this._since, { day: 'numeric', month: 'long', year: 'numeric' })}`;
    const first = rk === 'all' || (this._since != null && wscWindow(rk, off + 1).t1 <= this._since);
    return `<div class="b">${Object.keys(RANGES).map((k) => `<button data-r="${k}" class="${k === rk ? 'on' : ''}">${T.range[k]}</button>`).join('')}</div>`
      + `<div class="pg"><button data-o="1" aria-label="${T.back}" ${first ? 'disabled' : ''}>‹</button><b>${l}</b><button data-o="-1" aria-label="${T.fwd}" ${off ? '' : 'disabled'}>›</button></div>`
      + `<button class="cp${getCmp() && rk !== 'all' ? ' on' : ''}" data-cmp="1" title="${T.cmp}" aria-pressed="${getCmp()}" ${rk === 'all' ? 'disabled' : ''}>${T.prev}</button>`;
  }

  _render() {
    if (!this._hass || !this._c || !this.shadowRoot) return;
    const c = this._c, st = c.entity ? this._hass.states[c.entity] : null, T = this._t;
    const unit = esc(c.unit != null ? c.unit : (st && st.attributes.unit_of_measurement) || ''); // escaped once, used as-is below
    const name = c.name || (st && st.attributes.friendly_name) || '';
    let body;
    if (c.variant === 'header') body = this._header();
    else if (c.variant === 'range') body = this._range();
    else if (REVIEW.includes(c.variant)) body = this._days ? (c.variant === 'days' ? this._dayTable() : this['_' + c.variant]()) : `<div class="nt">${T.loading}</div>`;
    else if (c.variant === 'chart') body = `<div class="hd"><span class="t">${esc(name)}</span><span class="u">${unit}</span></div>${this._chartBody(unit)}`;
    else {
      const v = st ? parseFloat(st.state) : NaN, dec = clamp(Math.round(num(c.decimals, /^in/i.test(unit) ? 2 : 1)), 0, 6), val = isNaN(v) ? '–' : v.toLocaleString(WSC_F.n, { minimumFractionDigits: dec, maximumFractionDigits: dec });
      const showU = unit && !['compass', 'rose'].includes(c.variant);
      body = `<div class="hd"><span class="t">${esc(name)}</span>${showU ? `<span class="u">${unit}</span>` : ''}</div><div class="g">${this['_' + c.variant](v, val, unit)}</div>${this._table(v, unit, dec)}`;
    }
    const th = c.variant === 'header' ? '' : c.theme === 'dark' ? ' dk' : c.theme === 'light' ? ' lt' : '';
    this.shadowRoot.innerHTML = `<style>${VARS}${CSS}</style><ha-card class="${c.variant}${th}">${body}</ha-card>`;
    if (c.variant === 'header') this._hdrUpd();
    const card = this.shadowRoot.querySelector('ha-card');
    if (!NOENTITY.includes(c.variant)) card.addEventListener('click', () => this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: c.entity }, bubbles: true, composed: true })));
    this.shadowRoot.querySelectorAll('button[data-h]').forEach((b) => b.addEventListener('click', (ev) => {
      ev.stopPropagation(); this._roseH = Number(b.dataset.h); this._bins = null; this._render();
      this._loadRose().then(() => this._render()).catch((e) => console.warn('pws-station-card', e));
    }));
    this.shadowRoot.querySelectorAll('button[data-r]').forEach((b) => b.addEventListener('click', () => {
      WSC_NAV.off = 0;
      try { localStorage.setItem('pws-station-card-range', b.dataset.r); } catch (e) { /* no storage: selection is not kept */ }
      window.dispatchEvent(new Event('pws-station-card-range'));
    }));
    this.shadowRoot.querySelectorAll('button[data-o]').forEach((b) => b.addEventListener('click', () => { WSC_NAV.off = Math.max(0, WSC_NAV.off + Number(b.dataset.o)); window.dispatchEvent(new Event('pws-station-card-range')); }));
    this.shadowRoot.querySelectorAll('button[data-cmp]').forEach((b) => b.addEventListener('click', () => {
      try { localStorage.setItem('pws-station-card-cmp', getCmp() ? '0' : '1'); } catch (e) { /* no storage */ }
      window.dispatchEvent(new Event('pws-station-card-range'));
    }));
    this.shadowRoot.querySelectorAll('button[data-m]').forEach((b) => b.addEventListener('click', () => { this._mode = b.dataset.m; this._render(); }));
    this.shadowRoot.querySelectorAll('a[data-p]').forEach((a) => a.addEventListener('click', (ev) => {
      ev.preventDefault(); history.pushState(null, '', a.dataset.p);
      window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
    }));
  }

  _phase() {
    const s = this._hass.states['sun.sun']; if (!s) return 'day';
    const el = Number(s.attributes && s.attributes.elevation);
    return !isNaN(el) ? (el < -6 ? 'night' : el < 6 ? 'dusk' : 'day') : s.state === 'below_horizon' ? 'night' : 'day';
  }
  _raining() { const s = this._c.rain_rate && this._hass.states[this._c.rain_rate]; return !!s && Number(s.state) > 0; }
  _frost() { const s = this._c.entity && this._hass.states[this._c.entity]; const v = s ? Number(s.state) : NaN; return !isNaN(v) && v <= 0; }
  // Optional seasonal pond (e.g. fish ponds that are drained every autumn). Without `pond:` the water is always full.
  _pond() {
    const cfg = this._c.pond; if (!cfg) return { st: 'none', L: 1, label: '' };
    const c = typeof cfg === 'object' ? cfg : {}, P = this._t.pond, now = new Date(), y = now.getFullYear();
    const D = (s, d) => { const m = String(s || d).split('-').map(Number); return new Date(y, m[0] - 1, m[1]).getTime(); };
    const fs = D(c.fill_start, '03-01'), fl = D(c.full, '04-15'), dr = D(c.drain, '10-25'), em = D(c.empty, '11-01'), t = now.getTime();
    if (t >= fl && t < dr) return { st: 'full', L: 1, label: P.full };
    if (t >= dr && t < em) { const q = (t - dr) / (em - dr); return { st: 'drain', L: 0.35 * (1 - q) + 0.04, label: P.drain }; }
    if (t >= fs && t < fl) { const L = 0.08 + 0.92 * (t - fs) / (fl - fs); return { st: 'fill', L, label: P.fill(Math.round(L * 100)) }; }
    return { st: 'empty', L: 0, label: P.empty(new Date(fs).toLocaleDateString(this._loc, { month: 'long' })) };
  }
  _hdrUpd() {
    const r = this.shadowRoot, h = this._hass, c = this._c, T = this._t, loc = this._loc; if (!r || !h) return;
    const set = (id, t) => { const e = r.getElementById(id); if (e && e.textContent !== t) e.textContent = t; };
    set('h-time', new Date().toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', ...WSC_F.t }) + T.clock);
    if (!this._ids) { const pre = c.prefix || (c.entity.split('_')[0] + '_'); this._ids = Object.keys(h.states).filter((k) => k.startsWith(pre)); }
    let nw = 0; this._ids.forEach((k) => { const s = h.states[k]; if (s) { const t = new Date(s.last_reported || s.last_updated).getTime(); if (t > nw) nw = t; } });
    const sec = Math.max(0, Math.round((Date.now() - nw) / 1000)), live = nw > 0 && sec < 300;
    set('h-upd', !nw ? '' : sec < 10 ? T.now : sec < 90 ? T.secs(sec) : T.mins(live, Math.round(sec / 60)));
    const dot = r.getElementById('h-dot'); if (dot) dot.className = 'dot' + (live ? '' : ' off');
    const n = (e, d) => { const s = e && h.states[e]; const v = s ? Number(s.state) : NaN; return isNaN(v) ? null : v.toLocaleString(WSC_F.n, { minimumFractionDigits: d, maximumFractionDigits: d }); };
    const t = n(c.entity, 1); set('h-t', t == null ? '–' : t + '°');
    const parts = [], fe = n(c.feels, 1), hu = n(c.humidity, 0);
    if (fe != null) parts.push(T.feels(fe)); if (hu != null) parts.push(T.hum(hu)); set('h-f', parts.join(' · '));
    const ch = [], w = n(c.wind, 1), ru = unitOf(h, c.rain_today, 'mm'), pu = unitOf(h, c.pressure, 'hPa'), rt = n(c.rain_today, /^in/i.test(ru) ? 2 : 1), p = n(c.pressure, /inHg|psi/i.test(pu) ? 2 : /kPa/i.test(pu) ? 1 : 0);
    if (w != null) { const wd = c.wind_dir && h.states[c.wind_dir] ? Number(h.states[c.wind_dir].state) : NaN; ch.push(T.wind(w, isNaN(wd) ? '' : T.dirs[Math.round(wd / 22.5) % 16], esc(unitOf(h, c.wind, 'km/h')))); }
    if (rt != null) ch.push(T.rain(rt, esc(ru))); if (p != null) ch.push(T.press(p, esc(pu)));
    const pl = this._pond().label; if (pl) ch.push(pl);
    const cc = r.getElementById('h-ch'); if (cc) { const html = ch.map((x) => `<span>${x}</span>`).join(''); if (cc.innerHTML !== html) cc.innerHTML = html; }
  }

  _header() {
    const c = this._c, ph = this._phase(), rain = this._raining();
    const sky = rain && ph === 'day' ? ['#56677a', '#a9b6c3'] : ph === 'day' ? ['#2f7fd6', '#bfe1fb'] : ph === 'dusk' ? ['#27345f', '#f2a65a'] : ['#060a1c', '#1d2c52'];
    const wat = ph === 'night' ? ['#1a2c56', '#080f22'] : ph === 'dusk' ? ['#c98a5e', '#343a66'] : rain ? ['#8496a6', '#4f5f70'] : ['#86c5f0', '#2a6fb0'];
    const shore = ph === 'night' ? '#0a142b' : ph === 'dusk' ? '#232c4d' : rain ? '#3f5a4a' : '#3f7d4e';
    let s = `<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient><linearGradient id="wa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${wat[0]}"/><stop offset="1" stop-color="${wat[1]}"/></linearGradient><radialGradient id="sg"><stop offset="0" stop-color="rgba(255,230,140,.75)"/><stop offset="1" stop-color="rgba(255,230,140,0)"/></radialGradient></defs><rect width="600" height="200" fill="url(#sk)"/>`;
    if (ph === 'night') { for (let k = 0; k < 46; k++) s += `<circle cx="${(k * 137 + 31) % 600}" cy="${(k * 53 + 7) % 118}" r="${(0.5 + (k % 4) * 0.28).toFixed(2)}" fill="#fff" class="tw" style="animation-delay:${((k * 0.37) % 3).toFixed(2)}s"/>`; s += `<circle cx="325" cy="80" r="46" fill="url(#sg)" opacity=".35"/><circle cx="325" cy="80" r="19" fill="#f4f1de"/><circle cx="334" cy="74" r="17" fill="${sky[0]}"/>`; }
    else if (ph === 'dusk') s += `<circle cx="325" cy="132" r="70" fill="url(#sg)"/><circle cx="325" cy="132" r="26" fill="#ffd9a0"/>`;
    else if (!rain) s += `<circle cx="325" cy="80" r="58" fill="url(#sg)" class="tw"/><circle cx="325" cy="80" r="24" fill="#ffe27a"/>`;
    const cf = ph === 'night' ? 'rgba(200,210,235,.16)' : ph === 'dusk' ? 'rgba(255,214,190,.55)' : rain ? 'rgba(225,231,236,.92)' : 'rgba(255,255,255,.9)';
    [[30, 62, 1, 95, 0], [70, 96, 0.7, 130, -50], [18, 40, 0.55, 160, -105], [48, 78, 0.85, 110, -70]].slice(0, rain ? 4 : 3).forEach((q) => { s += `<g class="cl" style="animation-duration:${q[3]}s;animation-delay:${q[4]}s"><g transform="translate(0,${q[0]}) scale(${q[2]})" fill="${cf}"><ellipse cx="60" cy="20" rx="46" ry="15"/><ellipse cx="42" cy="12" rx="22" ry="14"/><ellipse cx="74" cy="8" rx="26" ry="17"/><ellipse cx="100" cy="18" rx="24" ry="12"/></g></g>`; });
    const P = this._pond(), fr = this._frost(), mo = new Date().getMonth() + 1, sea = mo === 12 || mo <= 2 ? 'wi' : mo <= 5 ? 'sp' : mo <= 8 ? 'su' : 'au';
    const SH = { sp: ['#5f9a4e', '#86b85c'], su: ['#3f7d4e', '#356b42'], au: ['#7a7436', '#b0642b'], wi: ['#5e6552', '#787866'] }[sea];
    const sh2 = ph !== 'day' ? [shore, shore] : fr ? ['#9aa39a', '#c9d0d2'] : rain ? [SH[0], SH[0]] : SH;
    for (let k = 0; k < 13; k++) s += `<ellipse cx="${k * 50 + (k % 3) * 9}" cy="${141 - (k % 4)}" rx="${34 + (k % 3) * 8}" ry="${9 + (k % 5) * 2.2}" fill="${sh2[k % 3 === 1 ? 1 : 0]}"/>`;
    const wy = 200 - 60 * P.L, wet = P.L > 0.02;
    if (P.L < 1) {
      const md = ph === 'night' ? ['#1d1812', '#0d0b09'] : ph === 'dusk' ? ['#5a4038', '#2e2430'] : fr ? ['#b4ada2', '#8b8377'] : rain ? ['#6e5640', '#463527'] : ['#8d6c49', '#5a4330'];
      s += `<linearGradient id="md" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${md[0]}"/><stop offset="1" stop-color="${md[1]}"/></linearGradient><rect y="140" width="600" height="60" fill="url(#md)"/>`;
      for (let k = 0; k < 9; k++) s += `<path d="M${(k * 71 + 20) % 600},${146 + (k * 13) % 50}q22,-2 44,1t40,-1" fill="none" stroke="rgba(0,0,0,.16)" stroke-width="1.2" stroke-linecap="round"/>`;
      if (!wet) [[120, 178, 40, 5], [265, 189, 56, 6], [420, 175, 46, 5], [540, 191, 32, 4]].forEach((q) => { s += `<ellipse cx="${q[0]}" cy="${q[1]}" rx="${q[2]}" ry="${q[3]}" fill="${fr ? '#e4eef3' : 'url(#wa)'}" opacity=".9"/>`; });
    }
    if (wet) {
      const hh = 200 - wy, sc = hh / 60, cy = f(wy + hh * 0.37);
      s += `<rect y="${f(wy)}" width="600" height="${f(hh)}" fill="url(#wa)"/>`;
      if (ph === 'night') s += `<ellipse cx="325" cy="${cy}" rx="5" ry="${f(15 * sc)}" fill="#f4f1de" opacity=".28" class="wv"/>`; else if (ph === 'dusk') s += `<ellipse cx="325" cy="${cy}" rx="22" ry="${f(20 * sc)}" fill="#ffd9a0" opacity=".4" class="wv"/>`; else if (!rain) s += `<ellipse cx="325" cy="${cy}" rx="9" ry="${f(17 * sc)}" fill="#fff3b8" opacity=".4" class="wv"/>`;
      if (hh > 16) for (let k = 0; k < 7; k++) s += `<path d="M${40 + k * 84 + (k % 2) * 30},${f(wy + 10 + (k * 17) % Math.max(4, Math.round(hh - 18)))}q14,-3 28,0t28,0" fill="none" stroke="rgba(255,255,255,${ph === 'night' ? 0.14 : 0.34})" stroke-width="1.3" stroke-linecap="round" class="wv" style="animation-delay:${-k * 0.9}s"/>`;
      if (P.st === 'drain') s += `<path d="M330,${f(wy - 1)}h64l-9,7h-46z" fill="#5b3a22"/><line x1="346" y1="${f(wy - 1)}" x2="354" y2="${f(wy - 17)}" stroke="#3a2a1c" stroke-width="1.5" stroke-linecap="round"/>${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${250 + i * 13}" cy="${f(wy + 2)}" r="1.8" fill="#e8722c"/>`).join('')}`;
    }
    if (P.L >= 0.9 && sea !== 'wi' && !fr) s += `<g class="fj"><ellipse cx="440" cy="150" rx="9" ry="4" fill="#d98b3a"/><path d="M431,150l-7,-4v8z" fill="#c2732a"/><circle cx="445" cy="149" r=".9" fill="#2b2620"/></g>`;
    if (P.L < 0.4 && ph !== 'night' && !rain) s += `<path d="M468,185l2,-18M474,185l-1,-18" fill="none" stroke="#5f666d" stroke-width="1.4" stroke-linecap="round"/><ellipse cx="473" cy="162" rx="11" ry="5.5" fill="#9aa3ab" transform="rotate(-18 473 162)"/><path d="M464,160q-6,-9 -1,-17" fill="none" stroke="#9aa3ab" stroke-width="3" stroke-linecap="round"/><circle cx="463" cy="142" r="3" fill="#c9cfd4"/><path d="M461,142l-9,1.5" stroke="#d9a441" stroke-width="1.6" stroke-linecap="round"/><path d="M465,140.5l6,-2" stroke="#2b2f33" stroke-width="1" stroke-linecap="round"/>`;
    const RC = ph === 'night' ? ['#16301f', '#16301f', '#2a1c12'] : fr ? ['#a9a397', '#bdb7aa', '#6e5a44'] : { sp: ['#6aa24a', '#80bd58', '#6b4226'], su: ['#4f7a3a', '#5d8f45', '#6b4226'], au: ['#9c8446', '#b09a58', '#5e3b22'], wi: ['#8a7853', '#9b8862', '#7a5d3e'] }[sea];
    const reed = (x, hh, k) => `<g class="rd" style="animation-delay:${-k * 0.7}s"><path d="M${x},200Q${x + 2},${200 - hh / 2} ${x},${200 - hh}" fill="none" stroke="${RC[0]}" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="${x}" cy="${200 - hh + 3}" rx="2.8" ry="9" fill="${RC[2]}"/><path d="M${x},200q${k % 2 ? 12 : -12},-${hh * 0.45} ${k % 2 ? 20 : -20},-${hh * 0.62}" fill="none" stroke="${RC[1]}" stroke-width="1.8" stroke-linecap="round"/></g>`;
    [[14, 70], [27, 92], [41, 62], [55, 80], [548, 66], [562, 90], [575, 72], [589, 84]].forEach((q, k) => { s += reed(q[0], q[1], k); });
    if (rain) for (let k = 0; k < 44; k++) s += `<line x1="${(k * 67) % 620}" y1="0" x2="${(k * 67) % 620 - 3}" y2="11" stroke="rgba(235,243,250,.75)" stroke-width="1.2" stroke-linecap="round" class="rn" style="animation-delay:${(-(k * 0.13) % 0.8).toFixed(2)}s;animation-duration:${(0.7 + (k % 5) * 0.08).toFixed(2)}s"/>`;
    const here = (typeof location !== 'undefined' && location.pathname) || '', ls = (Array.isArray(c.links) ? c.links : []).filter((l) => l && safePath(l.path)), known = ls.some((l) => l.path === here);
    const links = ls.map((l, i) => `<a class="l${here === l.path || (!known && i === 0) ? ' on' : ''}" href="${esc(l.path)}" data-p="${esc(l.path)}">${esc(l.label)}</a>`).join('');
    return `<svg class="sky" viewBox="0 0 600 200" preserveAspectRatio="xMidYMax slice">${s}</svg><div class="hx"><div><div class="hn">${esc(c.title || '')}</div><div class="hl">${c.location ? esc(c.location) + ' · ' : ''}<span id="h-time"></span></div><div class="hu"><i id="h-dot" class="dot"></i><span id="h-upd"></span></div></div><div class="hr"><div class="ht" id="h-t"></div><div class="hf" id="h-f"></div></div></div><div class="ch" id="h-ch"></div>${links ? `<div class="nav">${links}</div>` : ''}`;
  }

  _table(v, unit, dec) {
    const c = this._c, T = this._t, loc = this._loc;
    if (c.variant === 'compass' || c.variant === 'rose') return '';
    const rain = c.variant === 'rain', cols = rain ? ['dmax', 'sum'] : (Array.isArray(c.stats) ? c.stats.filter((k) => ['max', 'min', 'mean'].includes(k)) : ['max', 'min']);
    const n = (x) => (x == null || x === '' || isNaN(x) ? '–' : Number(x).toLocaleString(WSC_F.n, { minimumFractionDigits: dec, maximumFractionDigits: dec }));
    let rows;
    if (rain) {
      const s = this._stats, t = isNaN(v) ? 0 : v;
      rows = s ? [['', n(v)], [n(Math.max(s.maxMonth, t)), n(s.month)], [n(Math.max(s.maxYear, t)), n(s.year)]] : [['', n(v)], ['–', '–'], ['–', '–']];
    } else {
      const s = this._stats || [];
      rows = [0, 1, 2].map((i) => cols.map((k) => {
        let x = s[i] ? s[i][k] : null;
        if (!isNaN(v) && x != null) { if (k === 'max') x = Math.max(x, v); if (k === 'min') x = Math.min(x, v); }
        return n(x);
      }));
    }
    let h = `<div class="st"><span></span>${T.rows.map((r) => `<span class="h">${r}</span>`).join('')}`;
    cols.forEach((k, j) => { h += `<span class="l"><i style="background:${STAT_COL[k] || '#888'}"></i>${T.stat[k]}</span>${[0, 1, 2].map((i) => `<span class="v">${rows[i][j] || '–'}</span>`).join('')}`; });
    return h + '</div>';
  }

  // Speed / pressure / any value: open 240° arc with a gradient fill, today's peak as a short mark.
  _dial(v, val, unit) {
    const c = this._c, T = this._t, min = num(c.min, 0), max = num(c.max, 100) === min ? min + 1 : num(c.max, 100), cols = (Array.isArray(c.colors) && c.colors.length ? c.colors : BLUES).map((x, i) => col(x, BLUES[i % BLUES.length])), id = 'g' + rid();
    const A = (t) => 150 + 240 * t, P = (x) => clamp((x - min) / (max - min), 0, 1), t = isNaN(v) ? 0 : P(v);
    let s = `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="22" y1="0" x2="178" y2="0">${cols.map((col, i) => `<stop offset="${cols.length > 1 ? (i / (cols.length - 1)).toFixed(3) : 0}" stop-color="${col}"/>`).join('')}</linearGradient></defs>`;
    s += `<path d="${arc(100, 100, 78, A(0), A(1))}" fill="none" stroke="var(--wh)" stroke-width="12" stroke-linecap="round"/>`;
    if (t > 0.004) s += `<path d="${arc(100, 100, 78, A(0), A(t))}" fill="none" stroke="url(#${id})" stroke-width="12" stroke-linecap="round"/>`;
    (Array.isArray(c.ticks) ? c.ticks : []).forEach((tk) => {
      const tv = num(tk && typeof tk === 'object' ? tk.v : tk, NaN), tl = esc(tk && typeof tk === 'object' ? (tk.l != null ? tk.l : tk.v) : tk); if (isNaN(tv)) return; const a = A(P(tv));
      const [x0, y0] = pol(100, 100, 88, a), [x1, y1] = pol(100, 100, 92, a), [x, y] = pol(100, 100, 100, a);
      s += `<line x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}" stroke="var(--w2)" stroke-width="1.2"/><text x="${f(x)}" y="${f(y + 3)}" text-anchor="middle" font-size="10" fill="var(--w2)">${tl}</text>`;
    });
    const dm = this._stats && this._stats[0] && this._stats[0].max;
    if (dm != null) {
      const a = A(P(isNaN(v) ? dm : Math.max(dm, v))), [x0, y0] = pol(100, 100, 69, a), [x1, y1] = pol(100, 100, 88, a);
      s += `<line x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}" stroke="var(--wt)" stroke-width="2.5" stroke-linecap="round"><title>${T.peak}</title></line>`;
    }
    if (!isNaN(v)) { const [kx, ky] = pol(100, 100, 78, A(t)); s += `<circle cx="${f(kx)}" cy="${f(ky)}" r="8.5" fill="var(--wb)" stroke="var(--wt)" stroke-width="2.5"/>`; }
    const [ax, ay] = pol(100, 100, 78, A(0)), [bx] = pol(100, 100, 78, A(1));
    if (!(Array.isArray(c.ticks) ? c.ticks : []).length) s += `<text x="${f(ax)}" y="${f(ay + 24)}" text-anchor="middle" font-size="10" fill="var(--w2)">${min}</text><text x="${f(bx)}" y="${f(ay + 24)}" text-anchor="middle" font-size="10" fill="var(--w2)">${max}</text>`;
    s += `<text x="100" y="110" text-anchor="middle" font-size="38" font-weight="500" fill="var(--wt)">${val}</text><text x="100" y="132" text-anchor="middle" font-size="12" fill="var(--w2)">${unit}</text>`;
    return `<svg viewBox="-14 -14 228 184">${s}</svg>`;
  }

  // Temperature: big value over a colour band; today's range is lit, the dot is now.
  _thermo(v, val, unit) {
    const c = this._c, min = num(c.min, -20), max = num(c.max, 40) === min ? min + 1 : num(c.max, 40), id = 'g' + rid();
    const X = (x) => 20 + 200 * clamp((x - min) / (max - min), 0, 1);
    const TS = [[-20, '#4f6ff0'], [-5, '#5fb6f2'], [5, '#5fd0c4'], [14, '#9bd46a'], [21, '#f2c94c'], [28, '#f2994a'], [36, '#e5533d'], [45, '#b8304a']];
    const x0 = 20 - 200 * (min - TS[0][0]) / (max - min), x1 = 20 + 200 * (TS[TS.length - 1][0] - min) / (max - min);
    let s = `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(x0)}" y1="0" x2="${f(x1)}" y2="0">${TS.map((q) => `<stop offset="${((q[0] - TS[0][0]) / (TS[TS.length - 1][0] - TS[0][0])).toFixed(3)}" stop-color="${q[1]}"/>`).join('')}</linearGradient></defs>`;
    s += `<text x="120" y="54" text-anchor="middle" font-size="44" font-weight="500" fill="var(--wt)">${val}<tspan font-size="18" fill="var(--w2)" dx="3">${unit}</tspan></text>`;
    s += `<rect x="14" y="80" width="212" height="12" rx="6" fill="url(#${id})" opacity=".32"/>`;
    const d = this._stats && this._stats[0];
    if (d && d.min != null && d.max != null) {
      const lo = X(Math.min(d.min, isNaN(v) ? d.min : v)), hi = X(Math.max(d.max, isNaN(v) ? d.max : v));
      s += `<rect x="${f(lo - 6)}" y="80" width="${f(Math.max(12, hi - lo + 12))}" height="12" rx="6" fill="url(#${id})"/>`;
    }
    if (!isNaN(v)) s += `<circle cx="${f(X(v))}" cy="86" r="9" fill="var(--wb)" stroke="var(--wt)" stroke-width="3"/>`;
    for (let i = 0; i <= 4; i++) { const x = min + (max - min) * i / 4; s += `<text x="${f(X(x))}" y="114" text-anchor="middle" font-size="10" fill="var(--w2)">${Math.round(x * 10) / 10}°</text>`; }
    return `<svg viewBox="0 0 240 122" style="max-width:280px">${s}</svg>`;
  }

  // Rain: a drop that fills up to `max` (default 50 mm), with a slow wave on top.
  _rain(v, val, unit) {
    const c = this._c, max = num(c.max, 50) || 50, id = 'c' + rid();
    const D = 'M100,8C100,8 48,74 48,106A52,52 0 0 0 152,106C152,74 100,8 100,8Z';
    let s = `<clipPath id="${id}"><path d="${D}"/></clipPath><path d="${D}" fill="var(--wh)"/>`;
    if (!isNaN(v) && v > 0) {
      const y = 158 - clamp(v / max, 0.04, 1) * 150;
      let w = `M0,${f(y)}`; for (let k = 0; k < 6; k++) w += 'q12.5,-4 25,0t25,0';
      s += `<g clip-path="url(#${id})"><path class="rw" d="${w}V170H0Z" fill="#3bb4d6"/><path class="rw" d="${w}V170H0Z" fill="#1f7fa6" opacity=".35" transform="translate(0,6)"/></g>`;
    }
    s += `<text x="100" y="124" text-anchor="middle" font-size="30" font-weight="500" fill="var(--wt)">${val}</text><text x="100" y="142" text-anchor="middle" font-size="11" fill="var(--w2)">${unit}</text>`;
    return `<svg viewBox="0 0 200 162" style="max-width:190px">${s}</svg>`;
  }

  // Wind direction: tick ring with the letters outside; the arrow shows where the wind blows to.
  _compass(v) {
    const T = this._t;
    let s = '';
    if (!isNaN(v)) s += `<path d="${arc(100, 100, 79, v - 90 - 12, v - 90 + 12)}" fill="none" stroke="var(--wa)" stroke-width="14" opacity=".28"/>`;
    for (let i = 0; i < 72; i++) {
      const a = i * 5 - 90, big = i % 18 === 0, mid = i % 9 === 0, [x0, y0] = pol(100, 100, big ? 71 : mid ? 74 : 78, a), [x1, y1] = pol(100, 100, 85, a);
      s += `<line x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}" stroke="${big || mid ? 'var(--wt)' : 'var(--w2)'}" stroke-width="${big ? 2 : 1}" opacity="${big || mid ? 0.9 : 0.45}"/>`;
    }
    for (let i = 0; i < 8; i++) {
      const [x, y] = pol(100, 100, i % 2 ? 97 : 99, i * 45 - 90);
      s += `<text x="${f(x)}" y="${f(y + (i % 2 ? 3 : 4.5))}" text-anchor="middle" font-size="${i % 2 ? 9 : 13}" font-weight="${i % 2 ? 400 : 600}" fill="${i === 0 ? 'var(--wa)' : i % 2 ? 'var(--w2)' : 'var(--wt)'}">${T.comp[i]}</text>`;
    }
    if (!isNaN(v)) s += `<g transform="rotate(${f(v)} 100 100)"><line x1="100" y1="40" x2="100" y2="148" stroke="var(--wt)" stroke-width="3" stroke-linecap="round"/><circle cx="100" cy="38" r="5" fill="var(--wb)" stroke="var(--wt)" stroke-width="2.5"/><path d="M100,164L90,144Q100,149 110,144Z" fill="var(--wt)"/></g>`;
    s += `<circle cx="100" cy="100" r="27" fill="var(--wb)" stroke="var(--wg)" stroke-width="1.5"/><text x="100" y="${isNaN(v) ? 106 : 103}" text-anchor="middle" font-size="17" font-weight="600" fill="var(--wt)">${isNaN(v) ? '–' : Math.round(v) + '°'}</text>`;
    if (!isNaN(v)) s += `<text x="100" y="116" text-anchor="middle" font-size="10" fill="var(--w2)">${T.dirs[Math.round(v / 22.5) % 16]}</text>`;
    return `<svg viewBox="-14 -14 228 228">${s}</svg>`;
  }

  _rose(v, val, unit) {
    const c = this._c, T = this._t, b = this._bins, h = this._roseH, speed = c.mode === 'speed', R0 = 17, R1 = 82;
    let s = '';
    [33, 49, 66, 82].forEach((r) => { s += `<circle cx="100" cy="100" r="${r}" fill="none" stroke="var(--wg)" stroke-width="1"/>`; });
    for (let i = 0; i < 8; i++) { const [x0, y0] = pol(100, 100, R0, i * 45 - 90), [x1, y1] = pol(100, 100, R1, i * 45 - 90); s += `<line x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}" stroke="var(--wg)" stroke-width="1"/>`; }
    let info = b ? T.nodata : T.loading;
    if (b && b.tot) {
      const data = speed ? b.speed : b.share, mx = Math.max(...data), top = data.indexOf(mx);
      if (mx > 0) {
        data.forEach((p, i) => {
          if (p <= 0) return;
          const r = R0 + 3 + (R1 - R0 - 3) * p / mx, a0 = i * 22.5 - 90 - 9.5, a1 = i * 22.5 - 90 + 9.5;
          const [x0, y0] = pol(100, 100, R0 + 2, a0), [x1, y1] = pol(100, 100, r, a0), [x2, y2] = pol(100, 100, r, a1), [x3, y3] = pol(100, 100, R0 + 2, a1);
          s += `<path d="M${f(x0)},${f(y0)}L${f(x1)},${f(y1)}A${f(r)},${f(r)} 0 0 1 ${f(x2)},${f(y2)}L${f(x3)},${f(y3)}Z" fill="var(--wa)" fill-opacity="${(0.3 + 0.7 * p / mx).toFixed(2)}" stroke="var(--wa)" stroke-width="1.5" stroke-linejoin="round"/>`;
        });
        info = speed ? T.strongest(T.dirs[top], mx.toFixed(1), unit) : T.main(T.dirs[top], Math.round(mx * 100));
        if (!speed && c.speed_entity) info += ' · ' + T.calmp(Math.round(b.calm * 100));
      } else info = T.calmAll;
    }
    s += `<circle cx="100" cy="100" r="${R0}" fill="var(--wb)" stroke="var(--wg)" stroke-width="1"/>`;
    [0, 2, 4, 6].forEach((i) => { const [x, y] = pol(100, 100, 94, i * 45 - 90); s += `<text x="${f(x)}" y="${f(y + 4)}" text-anchor="middle" font-size="12" font-weight="600" fill="${i ? 'var(--w2)' : 'var(--wa)'}">${T.comp[i]}</text>`; });
    const btn = (hh, l) => `<button data-h="${hh}" class="${h === hh ? 'on' : ''}">${l}</button>`;
    return `<div><svg viewBox="-8 -8 216 216" style="max-width:212px;margin:0 auto">${s}</svg><div class="s">${info}</div><div class="bw"><div class="b">${btn(24, T.hours[0])}${btn(72, T.hours[1])}${btn(168, T.hours[2])}</div></div></div>`;
  }


  _chartBody(unit) {
    const c = this._c, T = this._t, loc = this._loc, ch = this._chart, series = this._series(), bar = c.mode === 'bar', dots = c.mode === 'dots';
    const small = window.matchMedia('(max-width:600px)').matches, W = small ? 380 : 600, H = 240, X0 = small ? 36 : 44, X1 = W - 4, Y0 = 8, Y1 = 212, dec = clamp(Math.round(num(c.decimals, 1)), 0, 6);
    const msg = (m) => `<div class="k"></div><svg class="c" viewBox="0 0 ${W} ${H}"><text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="13" fill="var(--w2)">${m}</text></svg>`;
    if (!ch) return msg(T.loading);
    const rows = series.map((s) => (ch.d[s.entity || c.entity] || []).filter((r) => r[s.stat] != null));
    // Previous year: one pale series (the mean, or whatever the card shows first), moved forward by a year.
    const pi = Math.max(0, series.findIndex((s) => s.stat === 'mean')), fw = (t) => { const d = new Date(t); d.setFullYear(d.getFullYear() + 1); return d.getTime(); };
    const prev = ch.q ? (ch.q[series[pi].entity || c.entity] || []).filter((r) => r[series[pi].stat] != null).map((r) => ({ ...r, start: fw(r.start), end: fw(r.end) })) : [];
    const cur = rows.flatMap((r, i) => r.map((x) => x[series[i].stat])), all = cur.concat(prev.map((x) => x[series[pi].stat]));
    if (!cur.length) return msg(T.notenough);
    let lo = Math.min(...all), hi = Math.max(...all);
    if (bar) lo = 0;
    lo = num(c.ymin, lo);
    hi = num(c.ymax, hi);
    if (hi - lo < 1e-9) hi = lo + 1;
    const raw = (hi - lo) / 6, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = dots ? 90 : [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw - 1e-12);
    lo = Math.floor(lo / step + 1e-9) * step; hi = Math.ceil(hi / step - 1e-9) * step;
    const sd = Math.max(0, Math.ceil(-Math.log10(step) - 1e-9) + (step / mag === 2.5 ? 1 : 0));
    const X = (t) => X0 + (X1 - X0) * (t - ch.t0) / (ch.t1 - ch.t0), Y = (v) => Y1 - (Y1 - Y0) * (v - lo) / (hi - lo);
    let s = '';
    for (let v = lo; v <= hi + step / 2; v += step) s += `<line x1="${X0}" y1="${f(Y(v))}" x2="${X1}" y2="${f(Y(v))}" stroke="var(--wg)" stroke-width="1"/><text x="${X0 - 8}" y="${f(Y(v) + 3.5)}" text-anchor="end" font-size="${small ? 11.5 : 10.5}" fill="var(--w2)">${v.toFixed(sd)}</text>`;
    s += `<line x1="${X0}" y1="${Y1}" x2="${X1}" y2="${Y1}" stroke="var(--w2)" stroke-width="1" opacity=".6"/>`;
    const fmt = { day: (d) => (/[ap]\.?m/i.test(d.toLocaleTimeString(loc, { hour: 'numeric', ...WSC_F.t })) ? d.toLocaleTimeString(loc, { hour: 'numeric', ...WSC_F.t }).replace(/\s/g, '') : String(d.getHours()).padStart(2, '0')), week: (d) => d.toLocaleDateString(loc, { weekday: 'short', day: 'numeric' }), month: (d) => d.toLocaleDateString(loc, { day: 'numeric', month: 'numeric' }), year: (d) => d.toLocaleDateString(loc, { month: 'short' }), all: (d) => (d.getMonth() ? d.toLocaleDateString(loc, { month: 'short' }) : String(d.getFullYear())) }[ch.rk];
    const ticks = [], d = new Date(ch.t0);
    if (ch.rk === 'day') { d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1); for (; d.getTime() <= ch.t1; d.setHours(d.getHours() + 2)) ticks.push(new Date(d)); }
    else if (ch.rk === 'all') { const mon = Math.max(1, Math.ceil((ch.t1 - ch.t0) / 2628e6 / 12)), q = [1, 2, 3, 6, 12].find((n) => n >= mon) || 12; d.setDate(1); d.setHours(0, 0, 0, 0); do d.setMonth(d.getMonth() + 1); while (d.getMonth() % q); for (; d.getTime() <= ch.t1; d.setMonth(d.getMonth() + q)) ticks.push(new Date(d)); }
    else if (ch.rk === 'year') { d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() + 1); for (; d.getTime() <= ch.t1; d.setMonth(d.getMonth() + 1)) ticks.push(new Date(d)); }
    else { d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 1); for (; d.getTime() <= ch.t1; d.setDate(d.getDate() + (ch.rk === 'week' ? 1 : 3))) ticks.push(new Date(d)); }
    ticks.forEach((t) => { const x = X(t.getTime()); s += `<line x1="${f(x)}" y1="${Y1}" x2="${f(x)}" y2="${Y1 + 4}" stroke="var(--w2)" stroke-width="1" opacity=".6"/><text x="${f(x)}" y="${Y1 + 17}" text-anchor="middle" font-size="${small ? 11.5 : 10.5}" fill="var(--w2)">${fmt(t)}</text>`; });
    // A gap in the record stays a gap: the line starts anew after missing values.
    let gaps = false;
    const line = (r, st, step) => r.map((x, j) => { const gap = j && step && x.start - r[j - 1].end > step * 1.5; if (gap) gaps = true; return `${j && !gap ? 'L' : 'M'}${f(clamp(X((x.start + x.end) / 2), X0, X1))},${f(Y(clamp(x[st], lo, hi)))}`; }).join('');
    const both = bar && prev.length;
    if (both) prev.forEach((x) => { const a = Math.max(X0, X(x.start)), b = Math.min(X1, X(x.end)), v = x[series[pi].stat], y = Y(clamp(v, lo, hi)); if (b - a > 0.5 && v > 0) s += `<rect x="${f(a + 0.5)}" y="${f(y)}" width="${f(Math.max(1, (b - a) / 2 - 1))}" height="${f(Y1 - y)}" rx="${b - a > 12 ? 2 : 0}" fill="var(--w2)" opacity=".45"/>`; });
    else if (prev.length) s += `<path d="${line(prev, series[pi].stat, ch.qstep)}" fill="none" stroke="var(--w2)" stroke-width="2" opacity=".55" stroke-dasharray="5 4" stroke-linejoin="round"/>`;
    gaps = false;
    rows.forEach((r, i) => {
      const st = series[i].stat, col = series[i].color;
      if (bar) r.forEach((x) => { const b = Math.min(X1, X(x.end)), a0 = Math.max(X0, X(x.start)), a = both ? (a0 + b) / 2 : a0, y = Y(clamp(x[st], lo, hi)); if (b - a > 0.5 && x[st] > 0) s += `<rect x="${f(a + 0.5)}" y="${f(y)}" width="${f(Math.max(1, b - a - 1))}" height="${f(Y1 - y)}" rx="${b - a > 6 ? 2 : 0}" fill="${col}"/>`; });
      else if (dots) r.forEach((x) => { s += `<circle cx="${f(X((x.start + x.end) / 2))}" cy="${f(Y(x[st]))}" r="1.8" fill="${col}"/>`; });
      else s += `<path d="${line(r, st, ch.step)}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    });
    const agg = (r, st) => { const a = r.map((x) => x[st]), sum = a.reduce((p, q) => p + q, 0); return st === 'min' ? Math.min(...a) : st === 'max' ? Math.max(...a) : st === 'change' ? sum : sum / a.length; };
    const pills = rows.map((r, i) => `<span><i style="background:${series[i].color}"></i>${esc(series[i].label)}${dots || !r.length ? '' : ` <b>${agg(r, series[i].stat).toLocaleString(WSC_F.n, { minimumFractionDigits: dec, maximumFractionDigits: dec })} ${unit}</b>`}</span>`).join('');
    const pp = !ch.q ? '' : prev.length ? `<span><i class="p" style="background:var(--w2)"></i>${T.prev} <b>${agg(prev, series[pi].stat).toLocaleString(WSC_F.n, { minimumFractionDigits: dec, maximumFractionDigits: dec })} ${unit}</b></span>` : `<span>${T.nocmp}</span>`;
    return `<div class="k">${pills}${pp}${gaps ? `<span>${T.gap}</span>` : ''}</div><svg class="c" viewBox="0 0 ${W} ${H}">${s}</svg>`;
  }

  _num(x, dec = 1) { return x == null || isNaN(x) ? '–' : Number(x).toLocaleString(WSC_F.n, { minimumFractionDigits: dec, maximumFractionDigits: dec }).replace('-', '−'); }
  _date(t, o) { return new Date(t).toLocaleDateString(this._loc, o || { day: 'numeric', month: 'long', year: 'numeric' }); }
  _years() { return [...new Set(this._days.map((d) => d.y))]; }

  // Review: one row per year, one tile per month.
  _heat() {
    const T = this._t.heat, m = this._mode, rain = m === 'rain', D = this._days, now = new Date(), U = wscUnits(this._hass, this._c), un = rain ? U.r : U.t, dec = rain ? U.rd - 1 : 1;
    const val = (a) => { const v = a.map((d) => d[m]).filter((x) => x != null); if (!v.length) return null; return rain ? v.reduce((p, q) => p + q, 0) : m === 'max' ? Math.max(...v) : m === 'min' ? Math.min(...v) : v.reduce((p, q) => p + q, 0) / v.length; };
    const TS = [[-15, 79, 111, 240], [-3, 95, 182, 242], [5, 95, 208, 196], [12, 155, 212, 106], [19, 242, 201, 76], [27, 242, 153, 74], [36, 229, 83, 61]], RS = [[0, 226, 240, 247], [40, 120, 196, 226], [90, 45, 140, 185]];
    const shade = (x) => { const v = rain ? U.MM(x) : U.C(x), S = rain ? RS : TS; if (v <= S[0][0]) return S[0].slice(1); for (let i = 1; i < S.length; i++) if (v <= S[i][0]) { const k = (v - S[i - 1][0]) / (S[i][0] - S[i - 1][0]); return [1, 2, 3].map((j) => Math.round(S[i - 1][j] + k * (S[i][j] - S[i - 1][j]))); } return S[S.length - 1].slice(1); };
    const cell = (v, cls, part, tip) => `<span class="${cls}" title="${tip}" ${cls ? '' : `style="background:rgb(${shade(v).join()});color:#12181d"`}><span class="w">${this._num(v, dec)}${part ? '*' : ''}</span><span class="n">${this._num(v, rain ? dec : 0)}${part ? '*' : ''}</span></span>`;
    let any = false, h = `<span class="mh"></span>${Array.from({ length: 12 }, (_, i) => `<span class="mh">${new Date(2024, i, 1).toLocaleDateString(this._loc, { month: 'short' }).replace('.', '').slice(0, 3)}</span>`).join('')}<span class="mh">${T.year}</span>`;
    this._years().reverse().forEach((y) => {
      h += `<span class="yh">${y}</span>`;
      for (let i = 0; i < 12; i++) {
        const a = D.filter((d) => d.y === y && d.m === i && d[m] != null), v = val(a), n = new Date(y, i + 1, 0).getDate(), part = a.length < n - 2 || (y === now.getFullYear() && i === now.getMonth());
        if (v == null) h += '<span class="e"></span>'; else { any = any || part; h += cell(v, '', part, `${new Date(y, i, 1).toLocaleDateString(this._loc, { month: 'long', year: 'numeric' })}: ${this._num(v, rain ? U.rd : 1)} ${un}`); }
      }
      const a = D.filter((d) => d.y === y && d[m] != null), part = a.length < 350; any = any || part;
      h += cell(val(a), 'ys', part, String(y));
    });
    return `<div class="hh"><span class="t">${T.title}</span><div class="b">${['mean', 'max', 'min', 'rain'].map((k) => `<button data-m="${k}" class="${k === m ? 'on' : ''}">${T[k]}</button>`).join('')}</div></div><div class="hm">${h}</div><div class="nt">${un}${any ? ' · ' + T.part : ''}</div>`;
  }

  _records() {
    const T = this._t.rec, D = this._days, Y = this._years(), U = wscUnits(this._hass, this._c);
    const best = (a, fn, lo) => a.reduce((b, d) => { const v = fn(d); return v == null ? b : !b || (lo ? v < b.v : v > b.v) ? { v, d } : b; }, null);
    const dry = (a) => { let b = null, c = null; a.forEach((d, i) => { const next = i && d.t - a[i - 1].t < 1.6 * 864e5; if (d.rain != null && U.MM(d.rain) < 0.1) { c = c && next ? { v: c.v + 1, d: c.d, e: d } : { v: 1, d, e: d }; if (!b || c.v > b.v) b = c; } else c = null; }); return b; };
    const L = [['hot', (a) => best(a, (d) => d.max), U.t, 1], ['cold', (a) => best(a, (d) => d.min, true), U.t, 1], ['span', (a) => best(a, (d) => (d.max == null ? null : d.max - d.min)), U.t, 1], ['wet', (a) => best(a, (d) => d.rain), U.r, U.rd], ['gust', (a) => best(a, (d) => d.gust), U.g, 0], ['dry', dry, T.days, 0]];
    const s = { day: 'numeric', month: 'numeric' };
    return `<div class="hh"><span class="t">${T.title}</span><span class="u">${D.length ? `${T.since} ${this._date(D[0].t)}` : ''}</span></div><div class="rl">${L.map(([k, fn, u, dec]) => {
      const b = fn(D); if (!b) return '';
      const when = k === 'dry' ? `${this._date(b.d.t, s)} – ${this._date(b.e.t)}` : this._date(b.d.t);
      return `<div><div class="rn1">${T[k]}</div><div class="rv">${this._num(b.v, dec)} ${u}</div><div class="rd1">${when}</div><div class="ry">${[...Y].reverse().map((y) => { const r = fn(D.filter((d) => d.y === y)); return r ? `${y}: ${this._num(r.v, dec)} ${u}${k === 'dry' ? '' : ` (${this._date(r.d.t, s)})`}` : ''; }).filter(Boolean).join('<br>')}</div></div>`;
    }).join('')}</div>`;
  }

  _dayTable() {
    const T0 = this._t.day, D = this._days, Y = this._years().reverse(), U = wscUnits(this._hass, this._c), T = Object.fromEntries(Object.entries(T0).map(([k, v]) => [k, /x$/.test(k) ? v.replace(/(\d+) °C/, (a, x) => (/F/.test(U.t) ? `${Math.round(x * 1.8 + 32)} °F` : a)).replace('1 mm', /^in/i.test(U.r) ? `${(0.04).toLocaleString(WSC_F.n)} in` : '1 mm') : v])), C = U.C;
    const cnt = (fn) => (a) => this._num(a.filter(fn).length, 0);
    const L = [['ice', cnt((d) => d.max != null && C(d.max) < 0)], ['frost', cnt((d) => d.min != null && C(d.min) < 0)], ['summer', cnt((d) => C(d.max) >= 25)], ['hot', cnt((d) => C(d.max) >= 30)], ['trop', cnt((d) => C(d.min) >= 20)], ['rain', cnt((d) => U.MM(d.rain) >= 1)],
      ['sum', (a) => this._num(a.reduce((p, d) => p + (d.rain || 0), 0), U.rd - 1) + ' ' + U.r], ['avg', (a) => { const v = a.filter((d) => d.mean != null); return this._num(v.reduce((p, d) => p + d.mean, 0) / v.length) + ' ' + U.t; }]];
    return `<div class="hh"><span class="t">${T.title}</span></div><table class="tb"><tr><th></th>${Y.map((y) => { const a = D.find((d) => d.y === y); return `<th>${y}${a.m || a.d > 3 ? `<small>${T.from} ${this._date(a.t, { day: 'numeric', month: 'short' })}</small>` : ''}</th>`; }).join('')}</tr>${L.map(([k, fn]) => `<tr><td>${T[k]}${T[k + 'x'] ? `<small>${T[k + 'x']}</small>` : ''}</td>${Y.map((y) => `<td>${fn(D.filter((d) => d.y === y))}</td>`).join('')}</tr>`).join('')}</table>`;
  }

  _thisday() {
    const T = this._t.otd, U = wscUnits(this._hass, this._c), n = new Date(), L = this._days.filter((d) => d.m === n.getMonth() && d.d === n.getDate()).reverse();
    const v = (x, u, dec) => (x == null ? '–' : `${this._num(x, dec)} ${u}`);
    return `<div class="hh"><span class="t">${T.title}</span><span class="u">${this._date(n, { day: 'numeric', month: 'long' })}</span></div><table class="tb"><tr><th></th>${L.map((d) => `<th>${d.y}${d.y === n.getFullYear() ? `<small>${T.today}</small>` : ''}</th>`).join('')}</tr>${[['max', 'max', U.t, 1], ['min', 'min', U.t, 1], ['rain', 'rain', U.r, U.rd], ['gust', 'gust', U.g, 0]].map(([k, l, u, dec]) => `<tr><td>${T[l]}</td>${L.map((d) => `<td>${v(d[k], u, dec)}</td>`).join('')}</tr>`).join('')}</table>`;
  }
}

/* ---------- Zambretti forecast card ---------- */
const ZF_I18N = {
  en: {
    txt: { A: 'Settled fine', B: 'Fine weather', C: 'Becoming fine', D: 'Fine, becoming less settled', E: 'Fine, possible showers', F: 'Fairly fine, improving', G: 'Fairly fine, possible showers early', H: 'Fairly fine, showery later', I: 'Showery early, improving', J: 'Changeable, mending', K: 'Fairly fine, showers likely', L: 'Rather unsettled, clearing later', M: 'Unsettled, probably improving', N: 'Showery, bright intervals', O: 'Showery, becoming less settled', P: 'Changeable, some rain', Q: 'Unsettled, short fine intervals', R: 'Unsettled, rain later', S: 'Unsettled, rain at times', T: 'Very unsettled, finer at times', U: 'Rain at times, worse later', V: 'Rain at times, becoming very unsettled', W: 'Rain at frequent intervals', X: 'Very unsettled, rain', Y: 'Stormy, possibly improving', Z: 'Stormy, much rain' },
    nopress: 'No pressure data', pressure: 'Pressure', calc: 'Trend is being calculated', up: '↗ rising', down: '↘ falling', flat: '→ steady', in3: 'in 3 h',
    raining: (v, u) => `It is raining (${v} ${u})`, fastfall: 'Pressure is falling very fast: storm possible', gusts: (v, u) => `Stormy gusts up to ${v} ${u}`,
    frost: 'Frost possible tonight', groundfrost: 'Ground frost possible tonight', fog: 'Fog or dew likely',
    yday: (v, w, u) => `${v} ${u} ${w ? 'warmer' : 'colder'} than yesterday at this time`, t3: (w, v, u) => `Temperature ${w ? 'rising' : 'falling'} (${v} ${u} in 3 h)`, today: (v, u) => `${v} ${u} of rain so far today`,
    title: 'Local forecast from the station · next 12 hours', multi: 'Multi-day forecast from the weather service',
    note: 'The local forecast follows the Zambretti rule: station pressure and its change over three hours. It is a rough tendency for the next half day, not a multi-day forecast.',
  },
  de: {
    txt: { A: 'Beständig schön', B: 'Schönes Wetter', C: 'Es wird schön', D: 'Schön, wird wechselhafter', E: 'Schön, Schauer möglich', F: 'Recht schön, Besserung', G: 'Recht schön, anfangs Schauer möglich', H: 'Recht schön, später Schauer', I: 'Anfangs Schauer, dann besser', J: 'Wechselhaft, Besserung', K: 'Recht schön, Schauer wahrscheinlich', L: 'Eher unbeständig, später Aufklaren', M: 'Unbeständig, wahrscheinlich Besserung', N: 'Schauer mit hellen Abschnitten', O: 'Schauer, wird unbeständiger', P: 'Wechselhaft, etwas Regen', Q: 'Unbeständig, kurze schöne Abschnitte', R: 'Unbeständig, später Regen', S: 'Unbeständig, zeitweise Regen', T: 'Sehr unbeständig, zeitweise freundlicher', U: 'Zeitweise Regen, später schlechter', V: 'Zeitweise Regen, wird sehr unbeständig', W: 'Häufig Regen', X: 'Sehr unbeständig, Regen', Y: 'Stürmisch, vielleicht Besserung', Z: 'Stürmisch, viel Regen' },
    nopress: 'Keine Druckdaten', pressure: 'Luftdruck', calc: 'Tendenz wird noch berechnet', up: '↗ steigt', down: '↘ fällt', flat: '→ gleichbleibend', in3: 'in 3 h',
    raining: (v, u) => `Es regnet gerade (${v} ${u})`, fastfall: 'Der Luftdruck fällt sehr schnell: Sturm möglich', gusts: (v, u) => `Stürmische Böen bis ${v} ${u}`,
    frost: 'Frost in der Nacht möglich', groundfrost: 'Bodenfrost in der Nacht möglich', fog: 'Nebel oder Tau wahrscheinlich',
    yday: (v, w, u) => `${v} ${u} ${w ? 'wärmer' : 'kälter'} als gestern um diese Zeit`, t3: (w, v, u) => `Temperatur ${w ? 'steigt' : 'fällt'} (${v} ${u} in 3 h)`, today: (v, u) => `Heute bisher ${v} ${u} Regen`,
    title: 'Eigene Prognose aus der Station · nächste 12 Stunden', multi: 'Mehrtagesvorhersage vom Wetterdienst',
    note: 'Die eigene Prognose folgt der Zambretti-Regel: Luftdruck an der Station und seine Änderung in drei Stunden. Sie ist eine grobe Tendenz für den halben Tag, keine Mehrtagesvorhersage.',
  },
};
class ZambrettiForecastCard extends HTMLElement {
  static getStubConfig(h) { const p = Object.keys((h && h.states) || {}).filter((i) => wscKind(h, i) === 'press'); return { pressure: p.find((i) => wscStation(h, i)) || p[0] || '' }; }
  static getConfigForm() {
    const T = WSC_UI(WSC_FORM), ent = (name) => ({ name, selector: { entity: { filter: { domain: 'sensor' } } } });
    return {
      schema: [
        { ...ent('pressure'), required: true }, ...['temp', 'dewpoint', 'wind', 'gust', 'rain_rate', 'rain_today'].map(ent),
        { name: 'weather', selector: { entity: { filter: { domain: 'weather' } } } },
        { name: 'title', selector: { text: {} } },
        { name: 'compact', selector: { boolean: {} } },
        { name: 'navigation_path', visible: { field: 'compact', operator: 'eq', value: true }, selector: { navigation: {} } },
        { name: 'show_note', default: true, selector: { boolean: {} } },
      ],
      computeLabel: (x) => T[x.name],
    };
  }
  setConfig(c) {
    if (!c || !c.pressure) throw new Error('pressure is required');
    this._c = c; this._sig = null;
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' }); WSC_A11Y(this, { keys: 'ha-card.cl > .row', hide: '.ic, .h > span:first-child' });
  }
  getCardSize() { return this._c.compact ? 2 : 6; }
  getGridOptions() { return { columns: 'full', rows: 'auto' }; }
  disconnectedCallback() { if (this._unsub) { this._unsub(); this._unsub = null; } this._subbed = false; }

  set hass(h) { WSC_SYNC(h);
    this._hass = h;
    const c = this._c;
    if (c.weather && !c.compact && !this._subbed && h.connection && h.connection.subscribeMessage) {
      this._subbed = true;
      h.connection.subscribeMessage((m) => { this._fc = m.forecast || []; this._render(); }, { type: 'weather/subscribe_forecast', forecast_type: 'daily', entity_id: c.weather }).then((u) => { this._unsub = u; }).catch(() => {});
    }
    const sig = ['pressure', 'temp', 'dewpoint', 'wind', 'gust', 'rain_rate', 'rain_today', 'wind_dir'].map((k) => (c[k] && h.states[c[k]] ? h.states[c[k]].state : '-')).join('|') + WSC_LANG(h);
    if (sig !== this._sig) { this._sig = sig; this._render(); }
    this._load();
  }

  async _load() {
    if (this._busy || Date.now() - (this._t || 0) < 600000 || !this._hass.callWS) return;
    this._busy = true;
    try {
      const end = new Date(), start = new Date(end.getTime() - 26 * 3600e3), c = this._c;
      this._st = await this._hass.callWS({ type: 'recorder/statistics_during_period', start_time: start.toISOString(), end_time: end.toISOString(), statistic_ids: [c.pressure, c.temp].filter(Boolean), period: '5minute', types: ['mean'] });
      this._t = Date.now();
    } catch (e) { this._t = Date.now() - 540000; }
    this._busy = false; this._render();
  }

  _render() {
    const h = this._hass, c = this._c; if (!h) return;
    const T = ZF_I18N[WSC_LANG(h)], loc = (h.locale && h.locale.language) || h.language || 'en';
    const num = (k) => { const s = c[k] && h.states[c[k]]; const v = s ? Number(s.state) : NaN; return isNaN(v) ? null : v; };
    const nf = (v, d) => (v == null ? '–' : v.toLocaleString(WSC_F.n, { minimumFractionDigits: d, maximumFractionDigits: d }));
    const ago = (id, hrs) => { const rows = this._st && this._st[id]; if (!rows || !rows.length) return null; const t = Date.now() - hrs * 3600e3; let best = null, bd = 1e15; rows.forEach((r) => { const s = typeof r.start === 'number' ? r.start : new Date(r.start).getTime(), d = Math.abs(s - t); if (d < bd && r.mean != null) { bd = d; best = r.mean; } }); return bd < 45 * 60e3 ? best : null; };
    const p = num('pressure'), t = num('temp'), dew = num('dewpoint'), wind = num('wind'), gust = num('gust'), rr = num('rain_rate'), rd = num('rain_today');
    const p3 = ago(c.pressure, 3), t24 = c.temp ? ago(c.temp, 24) : null, t3 = c.temp ? ago(c.temp, 3) : null;
    // Thresholds are defined in hPa, °C and km/h; values are shown in the unit of the sensor.
    const U = { p: unitOf(h, c.pressure, 'hPa'), t: unitOf(h, c.temp, '°C'), g: unitOf(h, c.gust, 'km/h'), rr: unitOf(h, c.rain_rate, 'mm/h'), rd: unitOf(h, c.rain_today, 'mm') };
    const hpa = { inHg: 33.8639, mmHg: 1.33322, kPa: 10, psi: 68.9476, Pa: 0.01 }[U.p] || 1, pd = /inHg|psi|kPa/.test(U.p) ? 2 : 1, F = /F/.test(U.t), C = (v) => (v == null || !F ? v : (v - 32) / 1.8), K = F ? 1.8 : 1;
    const dp = p != null && p3 != null ? (p - p3) * hpa : null;
    const trend = dp == null ? 0 : dp > 1.6 ? 1 : dp < -1.6 ? -1 : 0;
    const SEQ = { '-1': 'ABDHORUVX', 0: 'ABEKNPSWXZ', 1: 'ABCFGIJLMQTYZ' };
    let letter = null;
    if (p != null) { const P = p * hpa, z = trend < 0 ? 127 - 0.12 * P : trend > 0 ? 185 - 0.16 * P : 144 - 0.13 * P, base = trend < 0 ? 1 : trend > 0 ? 20 : 10, seq = SEQ[trend]; letter = seq[Math.max(0, Math.min(seq.length - 1, Math.round(z) - base))]; }
    const night = h.states['sun.sun'] && h.states['sun.sun'].state === 'below_horizon';
    const cls = !letter ? 'na' : 'ABC'.includes(letter) ? 'sun' : 'DEFG'.includes(letter) ? 'part' : 'HIJKNO'.includes(letter) ? 'shower' : 'LMPQ'.includes(letter) ? 'cloud' : 'XYZ'.includes(letter) ? 'storm' : 'rain';
    const ICON = { sun: night ? '🌙' : '☀️', part: night ? '☁️' : '🌤️', shower: '🌦️', cloud: '☁️', rain: '🌧️', storm: '⛈️', na: '❔' };
    const icon = rr != null && rr > 0 ? '🌧️' : ICON[cls];
    const tend = dp == null ? T.calc : `${trend > 0 ? T.up : trend < 0 ? T.down : T.flat} (${dp > 0 ? '+' : ''}${nf(dp / hpa, pd)} ${U.p} ${T.in3})`;
    const hints = [];
    if (rr != null && rr > 0) hints.push(['🌧️', T.raining(nf(rr, /^in/i.test(U.rr) ? 2 : 1), U.rr)]);
    if (dp != null && dp <= -6) hints.push(['⚠️', T.fastfall]);
    if (gust != null && gust * (SPEED[U.g] || 1) >= 50) hints.push(['💨', T.gusts(nf(gust, 0), U.g)]);
    if (t != null && dew != null) {
      if (C(dew) <= 0 && C(t) <= 4) hints.push(['❄️', T.frost]);
      else if (C(dew) <= 2 && C(t) <= 6) hints.push(['❄️', T.groundfrost]);
      if (t - dew < 1.5 * K && (wind == null || wind * (SPEED[unitOf(h, c.wind, 'km/h')] || 1) < 6)) hints.push(['🌫️', T.fog]);
    }
    if (t != null && t24 != null && Math.abs(t - t24) >= K) hints.push([t > t24 ? '🔺' : '🔻', T.yday(nf(Math.abs(t - t24), 1), t > t24, U.t)]);
    if (t != null && t3 != null && Math.abs(t - t3) >= 2 * K) hints.push(['🌡️', T.t3(t > t3, (t > t3 ? '+' : '') + nf(t - t3, 1), U.t)]);
    if (rd != null && rd > 0) hints.push(['☔', T.today(nf(rd, /^in/i.test(U.rd) ? 2 : 1), U.rd)]);
    const css = `ha-card{display:block;padding:14px;overflow:hidden}
.row{display:flex;align-items:center;gap:12px}
.ic{font-size:44px;line-height:1}
.tx{font-size:19px;font-weight:600;line-height:1.25}
.sb{font-size:12.5px;color:var(--secondary-text-color,#666);margin-top:3px}
.tp{margin-inline-start:auto;font-size:28px;font-weight:300;white-space:nowrap}
.hs{display:flex;flex-direction:column;gap:5px;margin-top:12px}
.h{display:flex;gap:8px;font-size:14px;align-items:baseline}
.cp{font-size:12px;color:var(--secondary-text-color,#666);text-transform:uppercase;letter-spacing:.04em;margin:14px 0 6px}
.fc{display:grid;grid-template-columns:repeat(auto-fit,minmax(52px,1fr));gap:6px}
.d{text-align:center;border:1px solid var(--divider-color,#ddd);border-radius:10px;padding:7px 2px}
.d b{display:block;font-size:12px;font-weight:600}.d i{display:block;font-style:normal;font-size:22px;line-height:1.3}
.d u{display:block;text-decoration:none;font-size:13px}.d s{text-decoration:none;color:var(--secondary-text-color,#666)}.d em{display:block;font-style:normal;font-size:11px;color:#3d8bd9;color:color-mix(in srgb,#3d8bd9 50%,var(--primary-text-color,#212121));min-height:14px}
.nt{font-size:11.5px;color:var(--secondary-text-color,#666);margin-top:10px}
.cl{cursor:pointer}`;
    const head = `<div class="row"><div class="ic">${icon}</div><div><div class="tx">${esc(letter ? T.txt[letter] : T.nopress)}</div><div class="sb">${c.compact ? '' : T.pressure + ' ' + nf(p, pd) + ' ' + esc(U.p) + ' · '}${esc(tend)}</div></div>${t != null ? `<div class="tp">${nf(t, 1)} ${esc(U.t)}</div>` : ''}</div>`;
    if (c.compact) {
      const one = hints.slice(0, 2).map((x) => `${x[0]} ${esc(x[1])}`).join(' · ');
      this.shadowRoot.innerHTML = `<style>${css}</style><ha-card class="${c.navigation_path ? 'cl' : ''}">${head}${one ? `<div class="sb" style="margin-top:8px">${one}</div>` : ''}</ha-card>`;
      if (c.navigation_path) this.shadowRoot.querySelector('ha-card').addEventListener('click', () => { history.pushState(null, '', c.navigation_path); window.dispatchEvent(new CustomEvent('location-changed', { bubbles: true, composed: true })); });
      return;
    }
    const CI = { 'clear-night': '🌙', cloudy: '☁️', fog: '🌫️', hail: '🌨️', lightning: '🌩️', 'lightning-rainy': '⛈️', partlycloudy: '⛅', pouring: '🌧️', rainy: '🌦️', snowy: '❄️', 'snowy-rainy': '🌨️', sunny: '☀️', windy: '💨', 'windy-variant': '💨', exceptional: '⚠️' };
    const days = (this._fc || []).slice(0, 6).map((d) => `<div class="d"><b>${new Date(d.datetime).toLocaleDateString(loc, { weekday: 'short' })}</b><i role="img" aria-label="${esc((h.localize && h.localize('component.weather.entity_component._.state.' + d.condition)) || d.condition)}">${CI[d.condition] || '❔'}</i><u>${d.temperature != null ? Math.round(d.temperature) + '°' : '–'} <s>${d.templow != null ? Math.round(d.templow) + '°' : ''}</s></u><em>${d.precipitation ? nf(d.precipitation, 1) + ' ' + esc((h.states[c.weather] && h.states[c.weather].attributes.precipitation_unit) || 'mm') : ''}</em></div>`).join('');
    this.shadowRoot.innerHTML = `<style>${css}</style><ha-card><div class="cp" style="margin-top:0">${esc(c.title || T.title)}</div>${head}<div class="hs">${hints.map((x) => `<div class="h"><span>${x[0]}</span><span>${esc(x[1])}</span></div>`).join('')}</div>${days ? `<div class="cp">${T.multi}</div><div class="fc">${days}</div>` : ''}${c.show_note === false ? '' : `<div class="nt">${T.note}</div>`}</ha-card>`;
  }
}

if (!customElements.get('pws-station-card')) customElements.define('pws-station-card', WeatherStationCard);
if (!customElements.get('zambretti-forecast-card')) customElements.define('zambretti-forecast-card', ZambrettiForecastCard);
window.customCards = window.customCards || [];
[['pws-station-card', 'PWS Station Card', 'Instruments and history charts for a personal weather station: dial, thermometer, rain gauge, compass, wind rose, chart and an animated header', wscSuggest],
  ['zambretti-forecast-card', 'Zambretti Forecast Card', 'Short-term forecast from local air pressure and its 3-hour trend',
    (h, id) => { const S = wscKind(h, id) === 'press' && wscStation(h, id); return S ? { config: { type: 'custom:zambretti-forecast-card', pressure: id, ...(S.temp ? { temp: S.temp } : {}), ...(S.wind ? { wind: S.wind } : {}), ...(S.gust ? { gust: S.gust } : {}) } } : null; }]]
  .forEach(([type, name, description, getEntitySuggestion]) => { if (!window.customCards.some((c) => c.type === type)) window.customCards.push({ type, name, description, preview: true, documentationURL: 'https://github.com/matthiasnattke/pws-station-card', getEntitySuggestion }); });
console.info(`%c PWS-STATION-CARD %c ${WSC_VERSION} `, 'color:#fff;background:#3d8bd0;font-weight:700', 'color:#3d8bd0;background:#fff');
{ const el = document.querySelector('home-assistant'); if (el && el.hass) WSC_LANG(el.hass); }
