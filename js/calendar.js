/* Kite Hours — Calendar tab: lessons from Google Calendar + your logged hours.
   Google sign-in uses a redirect (works in the home-screen app on iPhone and Android). */

// Paste the OAuth "Client ID" from Google Cloud here (see README). Not a secret.
const GOOGLE_CLIENT_ID = '449663959260-g0i82o8kr8mrsmi9o33bkr9mv51rp0q3.apps.googleusercontent.com';
const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
const GAPI = 'https://www.googleapis.com/calendar/v3';

const Cal = {
  view: new Date(now.getFullYear(), now.getMonth(), 1),
  sel: todayKey,
  events: {},          // ym -> [{title, start, end, allDay, cal}]
  loading: false,

  tokenKey: () => 'kh.gtoken.' + db.active,
  token(){
    const t = JSON.parse(localStorage.getItem(Cal.tokenKey()) || 'null');
    return t && t.exp > Date.now() + 60000 ? t.token : null;
  },
  connected: () => !!(me() && me().gcal),

  /* ----- Google sign-in (redirect) ----- */
  connect(){
    if (!GOOGLE_CLIENT_ID) { toast('Calendar sync needs a quick setup first'); return; }
    sessionStorage.setItem('kh.tab', 'cal');
    const params = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: location.origin + location.pathname.replace(/index\.html$/, ''),
      response_type: 'token',
      scope: GOOGLE_SCOPE,
      include_granted_scopes: 'true',
      state: db.active,
    });
    if (me().gcal?.email) params.set('login_hint', me().gcal.email);
    location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + params;
  },

  handleRedirect(){
    if (!location.hash.includes('access_token') && !location.hash.includes('error=')) return;
    const h = new URLSearchParams(location.hash.slice(1));
    history.replaceState(null, '', location.pathname + location.search);
    const pid = h.get('state');
    if (!pid || !db.profiles[pid]) return;
    db.active = pid;
    if (h.get('error')) { setTimeout(() => toast('Google sign-in cancelled'), 300); return; }
    localStorage.setItem('kh.gtoken.' + pid, JSON.stringify({ token: h.get('access_token'), exp: Date.now() + (+h.get('expires_in') || 3600) * 1000 }));
    db.profiles[pid].gcal ||= { calendars: null };
    save();
    sessionStorage.setItem('kh.tab', 'cal');
    Cal.justConnected = true;
  },

  disconnect(){
    localStorage.removeItem(Cal.tokenKey());
    localStorage.removeItem('kh.events.' + db.active);
    delete me().gcal; save();
    Cal.events = {};
    $('calPick').close(); Cal.show(); toast('Google Calendar disconnected');
  },

  async api(path){
    const t = Cal.token();
    if (!t) throw Object.assign(new Error('expired'), { expired: true });
    const r = await fetch(GAPI + path, { headers: { Authorization: 'Bearer ' + t } });
    if (r.status === 401) { localStorage.removeItem(Cal.tokenKey()); throw Object.assign(new Error('expired'), { expired: true }); }
    if (!r.ok) throw new Error('Google Calendar error ' + r.status);
    return r.json();
  },

  /* ----- choose calendars ----- */
  async openPicker(){
    let list;
    try { list = (await Cal.api('/users/me/calendarList?minAccessRole=reader')).items || []; }
    catch (e) { if (e.expired) return Cal.connect(); toast(e.message); return; }
    const chosen = me().gcal.calendars || ['primary'];
    const primary = list.find(c => c.primary);
    if (primary && !me().gcal.email) { me().gcal.email = primary.id; save(); }
    $('calPickList').innerHTML = list.map(c => {
      const id = c.primary ? 'primary' : c.id;
      return `<label class="check"><input type="checkbox" value="${escapeHtml(id)}" ${chosen.includes(id) ? 'checked' : ''}>
        <span><span class="dot" style="background:${escapeHtml(c.backgroundColor || '#14b8a6')}"></span> ${escapeHtml(c.summaryOverride || c.summary)}${c.primary ? ' <span class="muted">(main)</span>' : ''}</span></label>`;
    }).join('');
    $('calPick').showModal();
  },
  savePicker(){
    const ids = [...$('calPickList').querySelectorAll('input:checked')].map(i => i.value);
    me().gcal.calendars = ids.length ? ids : ['primary']; save();
    Cal.events = {}; localStorage.removeItem('kh.events.' + db.active);
    $('calPick').close(); Cal.load(true);
  },

  /* ----- events ----- */
  cacheGet(){ return JSON.parse(localStorage.getItem('kh.events.' + db.active) || '{}'); },
  cachePut(ym, evs){ const c = Cal.cacheGet(); c[ym] = evs; localStorage.setItem('kh.events.' + db.active, JSON.stringify(c)); },

  async load(force){
    const ym = ymKey(Cal.view);
    if (!Cal.connected()) return;
    if (!Cal.events[ym]) { const c = Cal.cacheGet(); if (c[ym]) Cal.events[ym] = c[ym]; }
    if (Cal.events[ym] && !force && Cal.events[ym]._fresh) return;
    if (!Cal.token()) { Cal.renderSetup('expired'); return; }
    Cal.loading = true; Cal.renderSetup();
    try {
      const from = new Date(Cal.view), to = new Date(Cal.view.getFullYear(), Cal.view.getMonth() + 1, 1);
      const q = new URLSearchParams({ timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250' });
      const cals = me().gcal.calendars || ['primary'];
      const all = [];
      for (const id of cals) {
        const res = await Cal.api(`/calendars/${encodeURIComponent(id)}/events?${q}`);
        (res.items || []).filter(e => e.status !== 'cancelled').forEach(e => all.push({
          title: e.summary || '(no title)',
          start: e.start.dateTime || e.start.date,
          end: e.end.dateTime || e.end.date,
          allDay: !e.start.dateTime,
          where: e.location || '',
        }));
      }
      all.sort((a,b) => a.start.localeCompare(b.start));
      Cal.cachePut(ym, all);
      Cal.events[ym] = Object.assign(all, { _fresh: true });
    } catch (e) {
      Cal.loading = false;
      if (e.expired) { Cal.renderSetup('expired'); return; }
      toast(e.message);
    }
    Cal.loading = false;
    Cal.render();
  },

  eventsOn(key){
    const list = Cal.events[key.slice(0,7)] || [];
    return list.filter(e => e.allDay ? (e.start <= key && key < e.end.slice(0,10)) : localKey(e.start) === key);
  },

  /* ----- UI ----- */
  show(){
    if (!me()) return;
    Cal.render();
    if (Cal.justConnected) { Cal.justConnected = false; Cal.openPicker(); return; }
    Cal.load();
  },

  renderSetup(state){
    const box = $('calSetup'), btn = $('calAction');
    if (!Cal.connected()) {
      btn.textContent = 'Connect';
      box.classList.remove('hidden');
      box.innerHTML = GOOGLE_CLIENT_ID
        ? `<div class="empty">Connect your Google Calendar to see your Cape Sports Center lessons here.<br><br>
             <button class="icon-btn primary" onclick="Cal.connect()">Connect Google Calendar</button></div>`
        : `<div class="empty"><b>Google Calendar sync is almost ready.</b><br>It needs a one-time Google setup (see the README on GitHub).
             Until then, this calendar shows the hours you've logged.</div>`;
      return;
    }
    btn.textContent = '⚙︎ Calendars';
    if (state === 'expired') {
      box.classList.remove('hidden');
      box.innerHTML = `<div class="empty">Your Google sign-in has timed out (it lasts an hour).<br><br>
        <button class="icon-btn primary" onclick="Cal.connect()">Refresh lessons</button></div>`;
    } else if (Cal.loading) {
      box.classList.remove('hidden');
      box.innerHTML = '<div class="empty"><span class="spin"></span> Getting your lessons…</div>';
    } else box.classList.add('hidden');
  },

  render(){
    Cal.renderSetup(Cal.connected() && !Cal.token() ? 'expired' : undefined);
    const v = Cal.view, p = me();
    $('calTitle').textContent = `${MN[v.getMonth()]} ${v.getFullYear()}`;
    const grid = $('calGrid');
    let html = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => `<div class="dh">${d[0]}</div>`).join('');
    const first = new Date(v); const offset = (first.getDay() + 6) % 7;
    const d = new Date(v); d.setDate(1 - offset);
    for (let i = 0; i < 42; i++) {
      const k = iso(d), inMonth = d.getMonth() === v.getMonth();
      if (i >= 35 && !inMonth) break;
      const evs = inMonth ? Cal.eventsOn(k) : [];
      const h = hrsIn(p, k);
      html += `<div class="cell${inMonth ? '' : ' out'}${k === todayKey ? ' today' : ''}${k === Cal.sel ? ' sel' : ''}" data-k="${k}">
        ${d.getDate()}
        <div class="marks">${evs.slice(0,3).map(() => '<i></i>').join('')}</div>
        ${h ? `<small>${fmt(h)}h</small>` : ''}</div>`;
      d.setDate(d.getDate() + 1);
    }
    grid.innerHTML = html;
    grid.querySelectorAll('.cell').forEach(c => c.onclick = () => {
      Cal.sel = c.dataset.k;
      const sd = parseIso(Cal.sel);
      if (sd.getMonth() !== Cal.view.getMonth()) { Cal.view = new Date(sd.getFullYear(), sd.getMonth(), 1); Cal.load(); }
      Cal.render();
    });
    Cal.renderDay();
  },

  renderDay(){
    const k = Cal.sel, d = parseIso(k), p = me();
    $('calDayTitle').textContent = (k === todayKey ? 'Today · ' : '') + `${DOW[d.getDay()]} ${d.getDate()} ${MN[d.getMonth()]}`;
    const evs = Cal.eventsOn(k), logged = p.entries[k];
    let html = '';
    if (evs.length) {
      html += evs.map(e => `<div class="ev"><div class="tm">${e.allDay ? 'All day' : timeOf(e.start) + '–' + timeOf(e.end)}</div>
        <div><div class="ti">${escapeHtml(e.title)}</div>${e.where ? `<div class="cn">${escapeHtml(e.where)}</div>` : ''}</div></div>`).join('');
      const timed = evs.filter(e => !e.allDay);
      const hrs = Math.round(timed.reduce((s,e) => s + (new Date(e.end) - new Date(e.start)) / 36e5, 0) * 2) / 2;
      if (hrs > 0) html += `<div class="pad"><button class="icon-btn primary big-btn" id="logFromCal">Log ${fmt(hrs)} hrs from these lessons</button></div>`;
      Cal._pending = { hrs, lessons: timed.map(e => ({ h: String(Math.round((new Date(e.end) - new Date(e.start)) / 36e5 * 2) / 2), c: e.title })) };
    } else {
      html += `<div class="empty">${Cal.connected() ? 'No lessons in your calendar this day.' : 'No calendar connected yet.'}</div>`;
    }
    if (logged && (logged.h || logged.c || logged.x)) {
      const names = lessonsOf(p, k).map(l => l.c).filter(Boolean).join(', ');
      html += `<div class="foot"><span>Logged: ${escapeHtml(names || '—')}</span><b>${fmt(hrsIn(p,k))} hrs</b></div>`;
    }
    $('calDay').innerHTML = html;
    const btn = $('logFromCal');
    if (btn) btn.onclick = () => {
      if (hrsIn(p, k) && !confirm(`You already logged ${fmt(hrsIn(p, k))} hrs on this day. Replace it?`)) return;
      setLessons(p, k, Cal._pending.lessons);
      save(); Cal.render(); toast(`Logged ${fmt(Cal._pending.hrs)} hrs`);
    };
  },
};

function localKey(dt){ return iso(new Date(dt)); }
function timeOf(dt){ const d = new Date(dt); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }

$('calPrev').onclick = () => { Cal.view = new Date(Cal.view.getFullYear(), Cal.view.getMonth() - 1, 1); Cal.render(); Cal.load(); };
$('calNext').onclick = () => { Cal.view = new Date(Cal.view.getFullYear(), Cal.view.getMonth() + 1, 1); Cal.render(); Cal.load(); };
$('calAction').onclick = () => Cal.connected() ? (Cal.token() ? Cal.openPicker() : Cal.connect()) : Cal.connect();
$('calPickSave').onclick = () => Cal.savePicker();
$('calPickCancel').onclick = () => $('calPick').close();
$('calDisconnect').onclick = () => Cal.disconnect();
