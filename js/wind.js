/* Kite Hours — Perspective tab: wind forecast → lesson days, lesson hours, goal planning.
   All the "kite instructor brain" rules live at the top of this file so they're easy to tweak. */

const SPOT = { name: 'Langebaan', lat: -33.0924, lon: 18.0336 };

// Student levels and the average wind (knots, at the beach) that works for them.
// min = lightest that still works, max = when it's blown out for that level (smallest kite 7 m).
const LEVELS = [
  { n: 0, name: 'Complete beginner',         what: 'Kite control on the 5.5 m / 8 m foil kites',      min: 5,  max: 20 },
  { n: 1, name: 'Kite control done',         what: 'Starting body drags',                              min: 10, max: 25 },
  { n: 2, name: 'Body drags',                what: 'Upwind body dragging',                             min: 11, max: 25 },
  { n: 3, name: 'First water starts',        what: 'Getting up on the board',                          min: 12, max: 25 },
  { n: 4, name: 'Riding both ways',          what: 'Both directions, a little upwind',                 min: 12, max: 27 },
  { n: 5, name: 'Upwind riding',             what: 'Holding ground, starting transitions',             min: 12, max: 28 },
  { n: 6, name: 'Transitions',               what: 'Full upwind, transitions, maybe a little jump',    min: 12, max: 30 },
  { n: 7, name: 'Independent',               what: 'Just wants tips',                                  min: 10, max: 32 },
];

const TEACH_FROM = 8, TEACH_TO = 19;   // lessons happen between 08:00 and 19:00 (and before sunset)
const VENTURI = 5;                     // Main Beach adds ~5 kn when it blows south
const COOL_DAY = 24;                   // °C — "cool day" for west wind riding at Shark Bay

// Which way the wind blows FROM, in degrees.
function sectorOf(deg){
  if (deg >= 146 && deg < 236) return 'S';   // SSE … SW  → our main wind
  if (deg >= 236 && deg < 304) return 'W';   // WSW … WNW → iffy
  if (deg >= 304 || deg < 34)  return 'N';   // NW … NNE  → second best
  return 'E';                                // NE … SE   → we don't teach
}
const SECTOR_NAME = { S: 'South', N: 'North', W: 'West', E: 'East' };
const compass = deg => ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'][Math.round(deg / 22.5) % 16];

// For one hour of forecast: what each beach actually gets, and which levels can go there.
function beachesFor(h){
  const sec = sectorOf(h.dir), ALL = [0,1,2,3,4,5,6,7];
  if (sec === 'S') return [
    { beach: 'Main Beach', avg: h.avg + VENTURI, gust: h.gust + VENTURI, levels: ALL },
    { beach: 'Shark Bay',  avg: h.avg,           gust: h.gust,           levels: ALL },
  ];
  if (sec === 'N') return [
    { beach: 'Main Beach', avg: h.avg, gust: h.gust, levels: ALL },            // Shark Bay is offshore in a north
  ];
  if (sec === 'W') {
    const out = [{ beach: 'Main Beach', avg: h.avg, gust: h.gust, levels: [0,1] }];
    if (h.gust >= 15 && h.temp < COOL_DAY) out.push({ beach: 'Shark Bay', avg: h.avg, gust: h.gust, levels: [3,4] });
    return out;
  }
  return [];                                                                  // east: no lessons
}

// 2 = definitely, 1 = possible, 0 = no
function levelStatus(L, avg, gust){
  if (avg > L.max + 2 || gust > L.max + 10) return 0;              // blown out
  if (avg >= L.min && avg <= L.max) return 2;
  if (avg > L.max) return 1;                                        // on the edge of too much
  if (avg >= L.min - 3 && gust >= L.min) return 1;                  // building / gusts get you there
  return 0;
}

// One hour → per level: { s: status, beach }
function evalHour(h){
  const res = LEVELS.map(() => ({ s: 0, beach: null }));
  for (const b of beachesFor(h)) {
    for (const n of b.levels) {
      const s = levelStatus(LEVELS[n], b.avg, b.gust);
      if (s > res[n].s) res[n] = { s, beach: b.beach };
    }
  }
  return res;
}

// Longest run of consecutive hours meeting a test → {start, len}
function longestRun(hours, test){
  let best = { start: -1, len: 0 }, cur = 0;
  hours.forEach((h, i) => {
    cur = test(h) ? cur + 1 : 0;
    if (cur > best.len) best = { start: i - cur + 1, len: cur };
  });
  return best;
}

const hhmm = x => `${pad(Math.floor(x))}:${x % 1 ? '30' : '00'}`;

// A whole day → verdict for the chosen level ('any' or 0–7)
function evalDay(day, level){
  const hours = day.hours;
  const levelsToCheck = level === 'any' ? LEVELS.map(l => l.n) : [level];
  const best = hours.map(h => Math.max(...levelsToCheck.map(n => h.eval[n].s)));
  hours.forEach((h, i) => h.best = best[i]);

  const run = longestRun(hours, h => h.best >= 1);
  const defRun = longestRun(hours, h => h.best === 2);
  const verdict = defRun.len >= 2 ? 'definite' : run.len >= 2 ? 'possible' : 'none';
  // +0.5 hr: you're rigged and on the beach before the wind fully fills in
  const lessonHrs = verdict === 'none' ? 0 : Math.min(8, Math.floor(run.len + 0.5));
  const window = verdict === 'none' ? null
    : { from: hhmm(hours[run.start].hour - 0.5), to: hhmm(hours[run.start].hour + run.len) };

  const perLevel = LEVELS.map(L => {
    const d = longestRun(hours, h => h.eval[L.n].s === 2).len;
    const p = longestRun(hours, h => h.eval[L.n].s >= 1).len;
    return d >= 2 ? 'd' : p >= 2 ? 'p' : '';
  });

  const inRun = run.len ? hours.slice(run.start, run.start + run.len) : hours;
  const beaches = [...new Set(inRun.flatMap(h => levelsToCheck.map(n => h.eval[n].beach)).filter(Boolean))];
  const secCount = {};
  inRun.forEach(h => secCount[sectorOf(h.dir)] = (secCount[sectorOf(h.dir)] || 0) + 1);
  const mainSec = Object.entries(secCount).sort((a,b) => b[1] - a[1])[0]?.[0] || 'S';
  const avgDir = inRun.length ? inRun[Math.floor(inRun.length / 2)].dir : 180;

  return {
    verdict, lessonHrs, window, perLevel, beaches, mainSec, avgDir,
    minAvg: Math.round(Math.min(...inRun.map(h => h.avg))),
    maxAvg: Math.round(Math.max(...inRun.map(h => h.avg))),
    maxGust: Math.round(Math.max(...inRun.map(h => h.gust))),
    maxTemp: Math.round(day.maxTemp),
  };
}

/* ---------------- data ---------------- */
const FORECAST_CACHE = 'kh.forecast.gfs';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
  latitude: SPOT.lat, longitude: SPOT.lon,
  hourly: 'wind_speed_10m,wind_gusts_10m,wind_direction_10m,temperature_2m',
  daily: 'sunset,temperature_2m_max',
  wind_speed_unit: 'kn', timezone: 'Africa/Johannesburg', forecast_days: 16,
  models: 'gfs_seamless',   // GFS — the same model as Windguru's main forecast line
});

async function getForecast(force){
  const cached = JSON.parse(localStorage.getItem(FORECAST_CACHE) || 'null');
  if (!force && cached && Date.now() - cached.t < 60 * 60 * 1000) return cached;
  const r = await fetch(FORECAST_URL);
  if (!r.ok) throw new Error('Forecast unavailable (' + r.status + ')');
  const data = await r.json();
  const out = { t: Date.now(), data };
  localStorage.setItem(FORECAST_CACHE, JSON.stringify(out));
  return out;
}

// Open-Meteo response → [{date, maxTemp, hours:[{hour, avg, gust, dir, temp, eval}]}]
function shapeDays(data){
  const days = data.daily.time.map((date, i) => ({
    date, maxTemp: data.daily.temperature_2m_max[i],
    sunset: parseInt(data.daily.sunset[i].slice(11,13), 10) + parseInt(data.daily.sunset[i].slice(14,16), 10) / 60,
    hours: [],
  }));
  const byDate = Object.fromEntries(days.map(d => [d.date, d]));
  data.hourly.time.forEach((t, i) => {
    const d = byDate[t.slice(0,10)], hour = parseInt(t.slice(11,13), 10);
    if (!d || hour < TEACH_FROM || hour >= TEACH_TO || hour + 1 > d.sunset) return;
    const h = {
      hour,
      avg:  data.hourly.wind_speed_10m[i] ?? 0,
      gust: data.hourly.wind_gusts_10m[i] ?? 0,
      dir:  data.hourly.wind_direction_10m[i] ?? 0,
      temp: data.hourly.temperature_2m[i] ?? 20,
    };
    h.eval = evalHour(h);
    d.hours.push(h);
  });
  return days.filter(d => d.hours.length);
}

/* ---------------- UI ---------------- */
const Wind = {
  level: (() => { const v = localStorage.getItem('kh.level'); return v === null || v === 'any' ? 'any' : +v; })(),
  days: null,
  results: null,
  open: {},
  loading: false,

  async show(force){
    Wind.renderLevels();
    Wind.renderRules();
    if (Wind.loading) return;
    if (!Wind.days || force) {
      Wind.loading = true;
      if (!Wind.days) $('dayList').innerHTML = '<div class="empty"><span class="spin"></span> Loading wind…</div>';
      try {
        const f = await getForecast(force);
        Wind.days = shapeDays(f.data);
        Wind.updated = f.t;
      } catch (e) {
        $('dayList').innerHTML = `<div class="empty">Couldn't load the forecast.<br>Check your signal and tap ↻ Refresh.<br><span class="muted" style="font-size:12px">${escapeHtml(e.message)}</span></div>`;
        Wind.loading = false; return;
      }
      Wind.loading = false;
    }
    Wind.compute();
    Wind.render();
  },

  compute(){
    Wind.results = Wind.days.map(d => {
      // today: only count the hours still ahead
      const day = d.date === todayKey ? { ...d, hours: d.hours.filter(h => h.hour > now.getHours()) } : d;
      if (!day.hours.length) return { date: d.date, past: true, verdict: 'none', lessonHrs: 0, perLevel: [] , day: d};
      return { date: d.date, day, ...evalDay(day, Wind.level) };
    });
  },

  renderLevels(){
    const el = $('levelChips'); el.innerHTML = '';
    ['any', ...LEVELS.map(l => l.n)].forEach(v => {
      const b = document.createElement('button');
      b.className = 'chip' + (v === Wind.level ? ' on' : '');
      b.textContent = v === 'any' ? 'Any level' : 'Level ' + v;
      b.onclick = () => {
        Wind.level = v; localStorage.setItem('kh.level', v);
        Wind.renderLevels();
        if (Wind.days) { Wind.compute(); Wind.render(); }
      };
      el.appendChild(b);
    });
    const L = Wind.level === 'any' ? null : LEVELS[Wind.level];
    $('levelDesc').textContent = L ? `Level ${L.n} · ${L.name} — ${L.what}. Works in about ${L.min}–${L.max} kn.`
                                   : 'Showing the best lesson for any level. Pick a level to see the days for that student.';
  },

  render(){
    Wind.renderDays();
    Wind.renderDayTypes();
    Wind.renderGoal();
    const t = new Date(Wind.updated);
    $('windUpdated').textContent = `Forecast updated ${pad(t.getHours())}:${pad(t.getMinutes())}`;
  },

  renderDays(){
    const el = $('dayList'); el.innerHTML = '';
    Wind.results.forEach(r => {
      const d = parseIso(r.date), div = document.createElement('div');
      div.className = 'day';
      const label = r.date === todayKey ? 'Today' : DOW[d.getDay()];
      if (r.past) {
        div.innerHTML = `<div class="day-top"><div class="day-date"><span>${label}</span><b>${d.getDate()}</b></div>
          <div class="day-mid"><div class="day-sub">No more lesson hours today</div></div></div>`;
        el.appendChild(div); return;
      }
      const verdictTxt = { definite: 'Definitely', possible: 'Possible', none: 'No lessons' }[r.verdict];
      const arrow = `<svg class="arrow" viewBox="0 0 24 24" style="transform:rotate(${(r.avgDir + 180) % 360}deg)"><path d="M12 3l5 9h-4v9h-2v-9H7z" fill="currentColor"/></svg>`;
      const why = r.mainSec === 'E' && r.verdict === 'none' ? 'East wind — no teaching' : (r.beaches.join(' · ') || '—');
      div.innerHTML = `
        <div class="day-top">
          <div class="day-date"><span>${label}</span><b>${d.getDate()}</b></div>
          <div class="day-mid">
            <div class="day-wind">${arrow}${SECTOR_NAME[r.mainSec]} ${r.minAvg}–${r.maxAvg} kn</div>
            <div class="day-sub">gust ${r.maxGust} · ${r.maxTemp}°C · ${escapeHtml(why)}</div>
          </div>
          <div class="day-right">
            <div class="badge ${r.verdict}">${verdictTxt}</div>
            <div class="day-hrs">${r.lessonHrs ? `${r.lessonHrs} hr day · ${r.window.from}–${r.window.to}` : '&nbsp;'}</div>
            ${hrsIn(me(), r.date) ? `<div class="day-hrs" style="color:var(--teal)">✓ Logged ${fmt(hrsIn(me(), r.date))} hrs</div>` : ''}
          </div>
        </div>
        <div class="lv">${r.perLevel.map((s, n) => `<span class="${s}" title="Level ${n}">L${n}</span>`).join('')}</div>
        ${Wind.open[r.date] ? Wind.hourTable(r) : ''}`;
      div.onclick = () => { Wind.open[r.date] = !Wind.open[r.date]; Wind.renderDays(); };
      el.appendChild(div);
    });
  },

  hourTable(r){
    const lv = Wind.level === 'any' ? LEVELS.map(l => l.n) : [Wind.level];
    return `<div class="hours">${r.day.hours.map(h => {
      const ok = lv.filter(n => h.eval[n].s >= 1);
      const beach = [...new Set(ok.map(n => h.eval[n].beach.replace(' Beach','')))].join(' / ');
      const lvTxt = ok.length ? (ok.length > 1 ? `L${ok[0]}–${ok[ok.length-1]}` : `L${ok[0]}`) : '';
      const cls = h.best === 2 ? 'd' : h.best === 1 ? 'p' : 'n';
      return `<div><b>${pad(h.hour)}:00</b><span>${compass(h.dir)} ${Math.round(h.avg)}/${Math.round(h.gust)}</span>
        <span class="muted">${beach || (sectorOf(h.dir) === 'E' ? 'East — no' : '—')}</span><span><i class="dot ${cls}"></i> ${lvTxt}</span></div>`;
    }).join('')}</div>`;
  },

  renderDayTypes(){
    const live = Wind.results.filter(r => !r.past);
    let html = '<tr><th>Lesson day</th><th>Definitely</th><th>Possible</th><th>Total</th></tr>';
    for (let n = 2; n <= 8; n++) {
      const d = live.filter(r => r.verdict === 'definite' && r.lessonHrs >= n).length;
      const p = live.filter(r => r.verdict === 'possible' && r.lessonHrs >= n).length;
      html += `<tr><td class="n">${n} hr</td><td style="color:var(--green);font-weight:700">${d}</td><td style="color:var(--amber);font-weight:700">${p}</td><td>${d + p} days</td></tr>`;
    }
    $('dayTypes').innerHTML = html;
  },

  renderGoal(){
    const p = me(), ym = ymKey(now), goal = p.goals[ym] || 0;
    const done = monthHoursOf(p, ym), left = Math.max(0, goal - done);
    const box = $('goalPlan');
    if (!goal) {
      box.innerHTML = `<div class="empty">Set a goal for ${MN[now.getMonth()]} on the Log tab (tap the bar under your hours)
        and this will show how many lesson days you need.<br><br><button class="icon-btn primary" id="goGoal">Set my goal</button></div>`;
      $('goGoal').onclick = () => { App.showTab('log'); Log.openGoal(); };
      return;
    }
    if (left === 0) { box.innerHTML = `<div class="empty">🎉 You've hit your ${MN[now.getMonth()]} goal of ${fmt(goal)} hrs. Legend.</div>`; return; }

    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const daysLeft = monthEnd.getDate() - now.getDate() + 1;
    // realistic: lesson days from the forecast that are still in this month
    const usable = Wind.results.filter(r => !r.past && r.lessonHrs >= 2 && r.date.startsWith(ym) && !hrsIn(p, r.date));

    let html = `<div class="pad" style="padding-bottom:6px;font-size:14px">
      <b>${fmt(done)}</b> of <b>${fmt(goal)}</b> hrs done · <b>${fmt(left)} hrs</b> to go · ${daysLeft} days left in ${MN[now.getMonth()]}</div>
      <table class="t"><tr><th>Per day</th><th>If it blew every day</th><th>Going by the forecast</th></tr>`;
    for (let n = 2; n <= 8; n++) {
      const ideal = Math.ceil(left / n);
      const idealTxt = ideal <= daysLeft ? `${ideal} days` : `${ideal} days <span class="muted">(only ${daysLeft} left)</span>`;
      let acc = 0, count = 0, hitOn = null;
      for (const r of usable) { acc += Math.min(n, r.lessonHrs); count++; if (acc >= left) { hitOn = r.date; break; } }
      let real;
      if (hitOn) { const d = parseIso(hitOn); real = `<b>${count} days</b> <span class="muted">· by ${DOW[d.getDay()]} ${d.getDate()}</span>`; }
      else real = `<span class="muted">${count} days get ${fmt(acc)} hrs · short ${fmt(left - acc)}</span>`;
      html += `<tr><td class="n">${n} hr</td><td>${idealTxt}</td><td>${real}</td></tr>`;
    }
    html += '</table>';
    const last = Wind.results[Wind.results.length - 1]?.date;
    if (last && last < iso(monthEnd)) html += `<p class="note" style="margin:10px 16px 14px">The forecast only goes to ${parseIso(last).getDate()} ${MN[parseIso(last).getMonth()].slice(0,3)}, so later days aren't counted yet.</p>`;
    box.innerHTML = html;
  },

  renderRules(){
    $('rulesBox').innerHTML = `
      <b>South</b> — our wind. Both beaches work. Main Beach gets about +${VENTURI} kn from the venturi; if it's blown out there, Shark Bay is the backup.<br>
      <b>North</b> — second best. Main Beach only (Shark Bay is offshore).<br>
      <b>West</b> — iffy. Main Beach for level 0–1 kite control. Shark Bay for level 3–4 riding only if gusts hit 15+ kn on a cool day (under ${COOL_DAY}°C) — depends on student weight.<br>
      <b>East</b> — no lessons.<br><br>
      <b>Definitely</b> = at least 2 hours in a row inside the level's wind range. <b>Possible</b> = building wind, gusts getting there, or near the top end.
      Lesson time starts half an hour before the wind fills in (rigging &amp; setup). Lessons counted between ${TEACH_FROM}:00 and ${TEACH_TO}:00, before sunset. Kites: 7–15 m, plus 5.5 m and 8 m foils.`;
  },
};

$('windRefresh').onclick = () => Wind.show(true);
