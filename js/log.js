/* Kite Hours — Log tab: daily hours, goal, earnings, monthly note for the boss */

const MONTHS_AHEAD = 12;

const Log = {
  months: [],
  current: 0,

  open(){
    const s = parseIso(me().start);
    Log.months = [];
    for (let i = 0; i < MONTHS_AHEAD; i++) Log.months.push(new Date(s.getFullYear(), s.getMonth() + i, 1));
    let c = Log.months.findIndex(m => m.getFullYear() === now.getFullYear() && m.getMonth() === now.getMonth());
    if (c < 0) c = now < s ? 0 : Log.months.length - 1;
    Log.current = c;
  },

  month(){ return Log.months[Log.current]; },

  daysOf(m){
    const s = parseIso(me().start), out = [], d = new Date(m);
    if (d < s) d.setDate(s.getDate());
    while (d.getMonth() === m.getMonth()){ out.push(new Date(d)); d.setDate(d.getDate() + 1); }
    return out;
  },

  stats(){
    const p = me(), days = Log.daysOf(Log.month()).map(iso);
    const hrs = days.reduce((s,k) => s + hrsIn(p,k), 0);
    return { p, days, hrs, taught: days.filter(k => hrsIn(p,k) > 0) };
  },

  render(){ Log.renderMonths(); Log.renderRows(); Log.renderTotals(); },

  renderMonths(){
    const el = $('months'); el.innerHTML = '';
    Log.months.forEach((m, i) => {
      const b = document.createElement('button');
      b.className = 'chip' + (i === Log.current ? ' on' : '');
      b.textContent = MN[m.getMonth()].slice(0,3) + (m.getMonth() === 0 || i === 0 ? ' ' + String(m.getFullYear()).slice(2) : '');
      b.onclick = () => { Log.current = i; Log.render(); };
      el.appendChild(b);
      if (i === Log.current) setTimeout(() => b.scrollIntoView({ inline: 'center', block: 'nearest' }), 0);
    });
  },

  renderRows(){
    const p = me(), el = $('rows'); el.innerHTML = '';
    Log.daysOf(Log.month()).forEach(d => {
      const k = iso(d), day = document.createElement('div');
      day.className = 'day-group' + (k === todayKey ? ' today' : '') + (hrsIn(p,k) ? ' filled' : '');
      const lessons = lessonsOf(p, k);
      if (!lessons.length) lessons.push({ h: '', c: '' });

      const save1 = () => {
        const list = [...day.querySelectorAll('.row')].map(r => ({ h: r.querySelector('.hrs').value, c: r.querySelector('.client').value.trim() }));
        setLessons(p, k, list);
        day.classList.toggle('filled', !!hrsIn(p,k));
        save(); Log.renderTotals();
      };
      const addRow = (l, first) => {
        const row = document.createElement('div');
        row.className = 'row' + (first ? '' : ' extra');
        row.innerHTML = `<div class="date">${first
            ? `<span class="dow">${DOW[d.getDay()]}${k === todayKey ? ' · today' : ''}</span>${d.getDate()} ${MN[d.getMonth()].slice(0,3)}`
            : '<span class="more">+ lesson</span>'}</div>
          <input class="hrs" type="number" inputmode="decimal" step="0.5" min="0" placeholder="–" value="${escapeHtml(l.h ?? '')}">
          <input class="client" type="text" placeholder="Client name" value="${escapeHtml(l.c ?? '')}">
          <button class="row-btn" aria-label="${first ? 'Add another lesson this day' : 'Remove this lesson'}">${first ? '+' : '×'}</button>`;
        row.querySelectorAll('input').forEach(i => i.oninput = save1);
        row.querySelector('.row-btn').onclick = () => {
          if (first) { const r = addRow({ h: '', c: '' }, false); r.querySelector('.hrs').focus(); }
          else { row.remove(); save1(); }
        };
        day.appendChild(row);
        return row;
      };
      lessons.forEach((l, i) => addRow(l, i === 0));
      el.appendChild(day);
    });
  },

  renderTotals(){
    const { p, hrs, taught } = Log.stats();
    const m = Log.month(), name = MN[m.getMonth()];
    const isNow = m.getMonth() === now.getMonth() && m.getFullYear() === now.getFullYear();
    $('greeting').textContent = `Hey ${p.name} 👋`;
    $('heroLabel').textContent = isNow ? 'Hours this month' : `Hours in ${name}`;
    $('monthBig').innerHTML = fmt(hrs) + '<small>hrs</small>';
    $('monthSessions').textContent = taught.length;
    $('total').textContent = fmt(totalOf(p));
    $('footLbl').textContent = name + ' total';
    $('footHrs').textContent = fmt(hrs) + ' hrs';
    $('sendBtn').textContent = `Send ${name} hours`;

    // goal
    const goal = p.goals[ymKey(m)] || 0;
    // the hours you'd already done before you started logging count towards the month you started in
    const before = ymKey(m) === p.start.slice(0,7) ? (p.prior || 0) : 0;
    const toward = hrs + before;
    if (goal){
      const pct = Math.min(100, Math.round(toward / goal * 100));
      $('goalBar').style.width = pct + '%';
      $('goalTxt').textContent = toward >= goal ? `Goal of ${fmt(goal)} hrs smashed 🎉`
        : `${fmt(goal - toward)} hrs to go · goal ${fmt(goal)} hrs` + (before ? ` (incl. ${fmt(before)} done before)` : '');
      $('goalPct').textContent = pct + '%';
    } else {
      $('goalBar').style.width = '0';
      $('goalTxt').textContent = `Tap to set a ${name} goal`;
      $('goalPct').textContent = '';
    }

    // money
    if (p.rate){
      $('earned').textContent = money(toward * p.rate);
      Log.fitMoney();
      $('earnLbl').textContent = `Earned · R${fmt(p.rate)}/hr`;
    } else {
      $('earned').textContent = 'Set rate';
      $('earnLbl').textContent = 'Earned';
    }
  },

  fitMoney(){
    const el = $('earned'); el.style.fontSize = '';
    let size = 19;
    while (el.scrollWidth > el.clientWidth && size > 12) el.style.fontSize = (--size) + 'px';
  },

  /* ----- goal dialog ----- */
  openGoal(){
    const m = Log.month();
    $('goalDlgTitle').textContent = `${MN[m.getMonth()]} goal`;
    $('goalInput').value = me().goals[ymKey(m)] || '';
    $('goalDlg').showModal();
    setTimeout(() => $('goalInput').focus(), 50);
  },
  saveGoal(){
    const v = parseFloat($('goalInput').value) || 0;
    const k = ymKey(Log.month());
    if (v) me().goals[k] = v; else delete me().goals[k];
    save(); Log.renderTotals(); $('goalDlg').close(); toast(v ? 'Goal set 💪' : 'Goal cleared');
  },

  /* ----- monthly note for the boss ----- */
  buildNote(){
    const { p, hrs, taught } = Log.stats();
    const m = Log.month(), monthName = `${MN[m.getMonth()]} ${m.getFullYear()}`;
    const lines = ['KITE INSTRUCTING HOURS', '', `Instructor: ${p.name}`, `Month: ${monthName}`, ''];
    if (!taught.length) lines.push('No hours logged this month.');
    taught.forEach(k => {
      const d = parseIso(k);
      const date = `${DOW[d.getDay()]} ${d.getDate()} ${MN[d.getMonth()].slice(0,3)}`;
      lessonsOf(p, k).filter(l => parseFloat(l.h) || l.c).forEach(l => {
        const n = parseFloat(l.h) || 0;
        lines.push(`${date.padEnd(12)} ${(fmt(n) + (n === 1 ? ' hr' : ' hrs')).padEnd(9)} ${l.c || ''}`.trimEnd());
      });
    });
    lines.push('', `TOTAL FOR ${MN[m.getMonth()].toUpperCase()}: ${fmt(hrs)} hours`, `Days taught: ${taught.length}`);
    return { text: lines.join('\n'), file: `${p.name} - ${monthName} hours.txt`, title: `${p.name} – ${monthName} hours` };
  },

  async send(){
    const { text, file, title } = Log.buildNote();
    const blob = new Blob([text], { type: 'text/plain' });
    const f = new File([blob], file, { type: 'text/plain' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title }); return; }
      if (navigator.share) { await navigator.share({ title, text }); return; }
    } catch (err) { if (err && err.name === 'AbortError') return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = file; a.click();
    toast('Saved as a note file');
  },
};

$('goalBox').onclick = () => Log.openGoal();
$('goalSave').onclick = () => Log.saveGoal();
$('goalCancel').onclick = () => $('goalDlg').close();
$('earnStat').onclick = () => Settings.open(true);
$('sendBtn').onclick = () => Log.send();
window.addEventListener('resize', () => me() && Log.fitMoney());
