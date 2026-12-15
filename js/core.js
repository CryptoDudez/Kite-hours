/* Kite Hours — shared bits: storage, helpers, profiles, tabs, settings */

const KEY = 'kiteHours.v2';            // same key as v1 of the app, so nobody loses their hours
const MN  = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DOW = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const $ = id => document.getElementById(id);

const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const ymKey = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}`;
const parseIso = s => { const [y,m,d] = s.slice(0,10).split('-').map(Number); return new Date(y, m-1, d); };
const fmt = n => (Math.round(n*100)/100).toString();
const money = n => 'R ' + Math.round(n).toLocaleString('en-ZA');
const escapeHtml = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const now = new Date();
const todayKey = iso(now);

function toast(msg){
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2400);
}

/* ---------- storage ---------- */
let db = JSON.parse(localStorage.getItem(KEY) || 'null') || { active: null, profiles: {} };
for (const p of Object.values(db.profiles)) { p.goals ||= {}; p.rate ??= 0; p.entries ||= {}; }
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
const me = () => db.profiles[db.active];

// A day holds one or more lessons: { h, c, x: [{h, c}, ...] } (x = extra lessons that day)
const lessonsOf = (p, k) => { const e = p.entries[k]; return e ? [{ h: e.h, c: e.c }, ...(e.x || [])] : []; };
function setLessons(p, k, list){
  list = list.filter(l => l.h || l.c);
  if (!list.length) { delete p.entries[k]; return; }
  p.entries[k] = { h: list[0].h, c: list[0].c };
  if (list.length > 1) p.entries[k].x = list.slice(1);
}
const hrsIn   = (p, k) => lessonsOf(p, k).reduce((s, l) => s + (parseFloat(l.h) || 0), 0);
const totalOf = p => (p.prior || 0) + Object.keys(p.entries).reduce((s,k) => s + hrsIn(p,k), 0);
const monthHoursOf = (p, ym) => Object.keys(p.entries).filter(k => k.startsWith(ym)).reduce((s,k) => s + hrsIn(p,k), 0);

/* ---------- app shell ---------- */
const App = {
  tab: 'log',

  start(){
    // home-screen icon (iOS wants a PNG)
    const c = document.createElement('canvas'); c.width = c.height = 180;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0,0,180,180); g.addColorStop(0,'#0f766e'); g.addColorStop(1,'#14b8a6');
    x.fillStyle = g; x.fillRect(0,0,180,180);
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(90,28); x.lineTo(140,82); x.lineTo(90,124); x.lineTo(40,82); x.closePath(); x.fill();
    x.strokeStyle = '#fff'; x.lineWidth = 8; x.lineCap = 'round';
    x.beginPath(); x.moveTo(90,124); x.quadraticCurveTo(76,140,94,158); x.stroke();
    $('touchIcon').href = c.toDataURL('image/png');

    document.querySelectorAll('.tabbar button').forEach(b => b.onclick = () => App.showTab(b.dataset.tab));
    Settings.init();
    Welcome.init();
    Cal.handleRedirect();   // finishes a Google sign-in if we just came back from one

    if (db.active && db.profiles[db.active]) App.showApp(); else Welcome.show();
  },

  showApp(){
    $('welcomeView').classList.add('hidden');
    $('appView').classList.remove('hidden');
    Log.open();
    App.showTab(sessionStorage.getItem('kh.tab') || 'log');
  },

  showTab(name){
    if (!['log','cal'].includes(name)) name = 'log';
    App.tab = name;
    sessionStorage.setItem('kh.tab', name);
    ['log','cal'].forEach(t => $('tab-' + t).classList.toggle('hidden', t !== name));
    document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    window.scrollTo(0, 0);
    if (name === 'log')  Log.render();
    if (name === 'cal')  Cal.show();
  },
};

/* ---------- welcome / profiles ---------- */
const Welcome = {
  init(){
    $('startBtn').onclick = () => {
      const name = $('nameInput').value.trim();
      if (!name){ $('nameInput').focus(); toast('Pop your name in first'); return; }
      const id = 'p' + Date.now();
      db.profiles[id] = { name, prior: parseFloat($('priorInput').value) || 0, start: $('startInput').value || todayKey,
                          entries: {}, goals: {}, rate: 0 };
      db.active = id; save(); App.showApp();
    };
  },
  show(){
    $('appView').classList.add('hidden');
    $('welcomeView').classList.remove('hidden');
    $('nameInput').value = ''; $('priorInput').value = ''; $('startInput').value = todayKey;
    const ids = Object.keys(db.profiles);
    $('peopleBlock').classList.toggle('hidden', ids.length === 0);
    $('welcomeTitle').textContent = ids.length ? "Who's logging?" : 'Welcome to Kite Hours';
    const list = $('people'); list.innerHTML = '';
    ids.forEach(id => {
      const p = db.profiles[id];
      const b = document.createElement('button'); b.className = 'person';
      b.innerHTML = `${escapeHtml(p.name)} <span>${fmt(totalOf(p))} hrs ›</span>`;
      b.onclick = () => { db.active = id; save(); App.showApp(); };
      list.appendChild(b);
    });
  },
};

/* ---------- settings ---------- */
const Settings = {
  init(){
    const dlg = $('settings');
    $('settingsBtn').onclick = () => Settings.open();
    $('cancelSet').onclick = () => dlg.close();
    $('saveSet').onclick = () => {
      const p = me();
      p.name  = $('setName').value.trim() || p.name;
      p.prior = parseFloat($('setPrior').value) || 0;
      p.rate  = parseFloat($('setRate').value) || 0;
      save(); Log.render(); dlg.close(); toast('Saved');
    };
    $('switchBtn').onclick = () => { dlg.close(); Welcome.show(); };
    $('deleteBtn').onclick = () => {
      if (!confirm(`Delete ${me().name}'s profile and all their hours on this phone? This can't be undone.`)) return;
      delete db.profiles[db.active]; db.active = null; save(); dlg.close(); Welcome.show();
    };
  },
  open(focusRate){
    const p = me();
    $('setName').value = p.name; $('setPrior').value = p.prior; $('setRate').value = p.rate || '';
    $('settings').showModal();
    if (focusRate) setTimeout(() => $('setRate').focus(), 50);
  },
};
