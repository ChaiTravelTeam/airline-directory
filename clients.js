/* Chai Travel Advisors · Clients and trip requests (admins, and advisors whose company has the "clients" section)
   An advisor sees only their own clients; the database enforces that, this file only decides what to draw. */

// Where the client's form lives. Change this one line if the form moves to its own address.
const TRIP_FORM_BASE = 'https://trips.chaitravel.com/';
const tripLink = r => `${TRIP_FORM_BASE}?t=${r.token}`;

let MYMODS = null, MYMODS_FOR = null;
async function clientsInit() {                       // once per signed-in person
  if (!profile || MYMODS_FOR === profile.email) return;
  MYMODS = []; MYMODS_FOR = profile.email;
  if (isAdmin()) return;
  try { const { data } = await sb.rpc('my_modules'); MYMODS = Array.isArray(data) ? data : []; } catch (_) { MYMODS = []; }
}
const clientsOn = () => isAdmin() || (MYMODS || []).includes('clients');

const cName = c => `${cCase(c.preferred_name || c.given_name)} ${cCase(c.surname)}`.trim();
const cCase = s => { s = String(s || '').trim(); return s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s\-'])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : s; };
const cDay = t => t ? new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const cExpired = r => r.status === 'sent' && new Date(r.expires_at) < new Date();
const cIsNew = r => r.status === 'submitted' && !r.seen_at;
const C_NEW = '<span class="cnew">New</span>';
// Where the advisor is with an answered request. The database accepts exactly these values.
const C_STAGES = [['new', 'New request'], ['planning', 'Planning in progress'], ['proposal_sent', 'Proposal sent'], ['booked', 'Booked'], ['complete', 'Trip complete'], ['closed_no_booking', 'Closed without booking']];
const cStage = v => (C_STAGES.find(x => x[0] === v) || C_STAGES[0])[1];
function cStatus(r) {
  if (r.status === 'submitted') return `Answered ${cDay(r.submitted_at)}`;
  if (r.status === 'cancelled') return 'Cancelled';
  if (cExpired(r)) return `Link expired ${cDay(r.expires_at)}`;
  return `Sent ${cDay(r.created_at)} · ${r.opened_at ? 'opened, not yet answered' : 'not opened yet'}`;
}

/* ---------- labels ---------- */
const C_GROUPS = [['sty', 'Travel style'], ['int', 'Interests'], ['htl', 'Hotels'], ['din', 'Dining'], ['biz', 'Flights and ground'], ['per', 'Personal']];
const C_SEAT = { A: 'Aisle', W: 'Window' };
const cPrefLabel = k => k.replace(/^[a-z]+_/, '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
const C_ANS = [['story', 'In their own words'], ['adults', 'Adults'], ['children', 'Children'], ['ages', 'Ages and others'], ['when', 'When'], ['flex', 'Date flexibility'], ['departure', 'Starting from'], ['destination', 'Destination'], ['inspire', 'Open to ideas'],
  ['budget', 'Budget'], ['budget_basis', 'Budget is'], ['budget_air', 'Includes flights'], ['purpose', 'Trip is for'], ['pace', 'Pace'], ['stops', 'Stops'], ['lodging', 'Likes to stay in'],
  ['must', 'Must do or see'], ['avoid', 'Would rather avoid'], ['occasion', 'Celebrating'], ['cabin', 'Cabin'], ['points', 'Use points or miles'], ['diet', 'Dietary needs'], ['mobility', 'Mobility or access'],
  ['passport', 'Passports valid 6 months'], ['changes', 'Different from profile this trip'], ['else', 'Anything else']];
const C_VAL = { fixed: 'Dates are fixed', days: 'A few days either way', weeks: 'Flexible by a week or more', open: 'Open', total: 'For the whole trip', person: 'Per person', yes: 'Yes', no: 'No', unsure: 'Not sure', one: 'One base', few: 'Two or three stops', many: 'Keep moving' };
const cVal = v => v === true ? 'Yes' : Array.isArray(v) ? v.join(', ') : (C_VAL[v] || String(v));
const cAnswers = a => { const known = C_ANS.filter(([k]) => a[k] !== undefined && a[k] !== '' && a[k] !== null), extra = Object.keys(a).filter(k => !C_ANS.some(x => x[0] === k)).map(k => [k, cPrefLabel(k)]);
  return `<dl class="cdl">${[...known, ...extra].map(([k, l]) => `<dt>${esc(l)}</dt><dd>${esc(cVal(a[k]))}</dd>`).join('')}</dl>`; };

/* ---------- data ---------- */
const REQ_COLS = 'id,client_id,token,label,advisor_note,status,stage,answers,created_at,expires_at,opened_at,submitted_at,seen_at,notified_at';
function clientsGate() { if (clientsOn()) return true; app.innerHTML = '<p class="empty">This section isn’t available on your account.</p>'; return false; }

/* ---------- list ---------- */
let clientsQ = '', clientsStage = '';
async function renderClients(alive = () => true) {
  if (!clientsGate()) return;
  const [{ data: clients, error: e1 }, { data: reqs, error: e2 }] = await Promise.all([
    sb.from('clients').select('id,given_name,surname,preferred_name,email,pcc,advisor_code,intake_status,client_groups(name,kind)').order('surname').order('given_name'),
    sb.from('trip_requests').select('id,client_id,label,status,stage,created_at,expires_at,opened_at,submitted_at,seen_at').order('created_at', { ascending: false })]);
  if (!alive()) return;
  if (e1 || e2) throw new Error((e1 || e2).message);
  const by = {}; for (const r of reqs) (by[r.client_id] = by[r.client_id] || []).push(r);
  const cBy = Object.fromEntries(clients.map(c => [c.id, c]));
  const fresh = reqs.filter(r => cIsNew(r) && cBy[r.client_id]);
  const summary = c => { const l = by[c.id] || []; if (!l.length) return '<span class="muted">None yet</span>'; const nw = l.filter(cIsNew).length, wait = l.filter(r => r.status === 'sent' && !cExpired(r)).length, ans = l.filter(r => r.status === 'submitted');
    const stages = C_STAGES.map(([k, lab]) => { const n = ans.filter(r => (r.stage || 'new') === k).length; return n ? `${n > 1 ? n + ' × ' : ''}${esc(lab)}` : ''; });
    return [nw ? `${C_NEW} ${nw} to read` : '', wait ? `${wait} awaiting answer` : '', ...stages].filter(Boolean).join(' · ') || '<span class="muted">None open</span>'; };
  const w = clientsQ.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = clients.filter(c => { const h = `${c.given_name} ${c.surname} ${c.preferred_name || ''} ${c.email || ''} ${c.client_groups?.name || ''} ${c.advisor_code || ''}`.toLowerCase(); return w.every(x => h.includes(x)) && (!clientsStage || (by[c.id] || []).some(r => r.status === 'submitted' && (r.stage || 'new') === clientsStage)); });
  app.innerHTML = `<a class="back" href="#/">← All airlines</a>
  <div class="ahead"><h2>Clients</h2><span class="src">${clients.length} ${clients.length === 1 ? 'client' : 'clients'}${isAdmin() ? ' · you see everyone’s as an admin' : ''}</span><span class="cbtns"><button class="btn2 mini primary" id="cadd">Add client</button></span></div>
  ${fresh.length ? `<section class="s"><h3>New trip requests (${fresh.length})</h3>${fresh.map(r => `<div class="erow"><div class="etext">${C_NEW} <b><a href="#/client/${r.client_id}">${esc(cName(cBy[r.client_id]))}</a></b>${r.label ? ' · ' + esc(r.label) : ''} · <span class="muted">answered ${cDay(r.submitted_at)}</span></div><div class="eact"><a class="btn2 mini clinkbtn" href="#/client/${r.client_id}">Read answers</a></div></div>`).join('')}</section>` : ''}
  <section class="s"><div class="tools ctools"><input type="search" id="cq" placeholder="Search name, email or group" value="${esc(clientsQ)}"><label class="lsel">Stage <select id="cstagef"><option value="">Any</option>${C_STAGES.map(([k, l]) => `<option value="${k}" ${clientsStage === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div>
  ${clients.length ? `<div class="wrap"><table><thead><tr><th>Client</th><th>Group</th>${isAdmin() ? '<th>Advisor</th>' : ''}<th>Sabre profile</th><th>Trip requests</th><th></th></tr></thead><tbody>
  ${rows.map(c => `<tr><td><a href="#/client/${c.id}"><b>${esc(cName(c))}</b></a>${c.email ? `<br><span class="muted">${esc(c.email)}</span>` : ''}</td><td>${esc(c.client_groups?.name || '—')}</td>${isAdmin() ? `<td>${esc(c.advisor_code || '—')}</td>` : ''}<td>${c.intake_status ? esc(c.intake_status) : '<span class="muted">No profile yet</span>'}</td><td>${summary(c)}</td><td class="eact"><button class="btn2 mini" data-req="${c.id}">Request a trip</button></td></tr>`).join('') || `<tr><td colspan="6" class="empty">No clients match.</td></tr>`}
  </tbody></table></div>` : '<p class="empty">No clients yet. A client appears here once their traveller profile form has been received.</p>'}</section>`;
  const cq = document.getElementById('cq'); cq.oninput = e => { clientsQ = e.target.value; const pos = cq.selectionStart; renderClients(alive).then(() => { const n = document.getElementById('cq'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }); };
  document.getElementById('cadd').onclick = () => clientAdd(clients);
  document.getElementById('cstagef').onchange = e => { clientsStage = e.target.value; renderClients(alive); };
  app.querySelectorAll('[data-req]').forEach(b => b.onclick = () => clientRequestTrip(cBy[b.dataset.req], () => renderClients(alive)));
  window.scrollTo(0, 0);
}

/* ---------- add a client by hand ---------- */
// For someone with no traveller profile yet. If their profile form arrives later with the same name and email,
// the database joins it to this record instead of making a second client.
async function clientAdd(existing) {
  const { data: codes, error: e0 } = await sb.from('advisor_codes').select('advisor_code,email').order('advisor_code');
  if (e0) return toast(e0.message, true);
  if (!codes.length) return toast('No advisor code is linked to your sign-in yet, so there is nowhere to file the client. Please ask an admin.', true);
  const uniq = [...new Map(codes.map(c => [c.advisor_code + '|' + c.email, c])).values()];
  const mine = uniq.find(c => c.email === String(profile.email || '').toLowerCase());
  const fields = [{ key: 'given_name', label: 'First name' }, { key: 'surname', label: 'Last name' }, { key: 'email', label: 'Email', type: 'email', hint: 'used to join their traveller profile to this record later' }];
  if (uniq.length > 1) fields.push({ key: 'advisor_code', label: 'Advisor', type: 'select', options: uniq.map(c => [c.advisor_code, isAdmin() ? `${c.advisor_code} · ${c.email}` : c.advisor_code]) });
  const v = await modalForm('Add client', fields, { advisor_code: (mine || uniq[0]).advisor_code }, 'Add client');
  if (!v) return;
  if (!v.given_name || !v.surname) return toast('First and last name are both needed.', true);
  const email = v.email ? v.email.toLowerCase() : null;
  if (email && !/^[^@\s,]+@[^@\s,]+\.[^@\s,]+$/.test(email)) return toast('That email address doesn’t look right.', true);
  const dup = email && existing.find(c => (c.email || '').toLowerCase() === email);
  if (dup && !(await confirmBox(`${cName(dup)} is already on the list with that email. Add another client anyway?`))) return;
  const { data, error } = await sb.from('clients').insert({ given_name: v.given_name, surname: v.surname, email, advisor_code: v.advisor_code || uniq[0].advisor_code }).select('id').single();
  if (error) return toast(error.message, true);
  toast('Client added'); location.hash = '#/client/' + data.id;
}

/* ---------- request a trip ---------- */
async function clientRequestTrip(c, again) {
  const v = await modalForm(`Request a trip · ${cName(c)}`, [
    { key: 'label', label: 'Name for this trip', hint: 'optional, the client sees it', placeholder: 'e.g. Summer 2027' },
    { key: 'advisor_note', label: 'Note to the client', type: 'textarea', rows: 3, hint: 'optional, shown at the top of their form' }], {}, 'Create link');
  if (!v) return;
  const { data, error } = await sb.from('trip_requests').insert({ client_id: c.id, label: v.label ? v.label.slice(0, 120) : null, advisor_note: v.advisor_note ? v.advisor_note.slice(0, 1000) : null, created_by: session.user.id }).select(REQ_COLS).single();
  if (error) return toast(error.message, true);
  await clientLinkBox(c, data); again();
}
function clientLinkBox(c, r) {
  return new Promise(resolve => {
    const url = tripLink(r), first = cCase(c.preferred_name || c.given_name);
    const mail = `mailto:${encodeURIComponent(c.email || '')}?subject=${encodeURIComponent('Your trip request')}&body=${encodeURIComponent(`Hi ${first},\n\nSo I can plan this well for you, please take five minutes to tell me about the trip you have in mind:\n\n${url}\n\nThe link is private to you. Thank you!`)}`;
    const wrap = document.createElement('div'); wrap.className = 'modal-bg';
    wrap.innerHTML = `<div class="modal" role="dialog" aria-label="Trip request link"><h3>Link for ${esc(cName(c))}</h3>
      <p class="muted" style="margin:0 0 12px;font-size:14px">Send this private link to your client. It works for 60 days, needs no sign-in, and can be answered once. You’ll get an email when they answer.</p>
      <label class="fld"><span>Trip request link</span><input type="text" id="clink" readonly value="${esc(url)}"></label>
      <div class="modal-actions"><button type="button" class="btn2" data-x>Done</button><a class="btn2 clinkbtn" href="${esc(mail)}">Open an email</a><button type="button" class="btn2 primary" data-copy>Copy link</button></div></div>`;
    document.body.appendChild(wrap);
    const inp = wrap.querySelector('#clink'); inp.onfocus = () => inp.select();
    const onKey = e => { if (e.key === 'Escape') close(); };
    const close = () => { document.removeEventListener('keydown', onKey); wrap.remove(); resolve(); };
    document.addEventListener('keydown', onKey);
    wrap.querySelector('[data-x]').onclick = close;
    wrap.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch (_) { inp.focus(); inp.select(); toast('Press Ctrl+C or ⌘C to copy', true); } };
    wrap.querySelector('[data-copy]').focus();
  });
}

/* ---------- one client ---------- */
async function renderClient(id, alive = () => true) {
  if (!clientsGate()) return;
  const [{ data: c, error: e1 }, { data: reqs, error: e2 }] = await Promise.all([
    sb.from('clients').select('*,client_groups(name,kind)').eq('id', id).maybeSingle(),
    sb.from('trip_requests').select(REQ_COLS).eq('client_id', id).order('created_at', { ascending: false })]);
  if (!alive()) return;
  if (e1 || e2) throw new Error((e1 || e2).message);
  if (!c) { app.innerHTML = '<a class="back" href="#/clients">← All clients</a><p class="empty">That client isn’t on your list.</p>'; return; }
  const again = () => renderClient(id, alive);
  const P = c.preferences || {}, D = P.req_defaults || null;
  const groups = C_GROUPS.map(([pre, title]) => [title, Object.keys(P).filter(k => k.startsWith(pre + '_') && typeof P[k] === 'string' && P[k].trim())]).filter(g => g[1].length);
  const basics = [['Home airport', c.home_airport], ['Seat', C_SEAT[c.seat_pref] || c.seat_pref], ['Meal', c.meal_pref],
    ['Passport', c.has_passport ? `On file${c.passport_expiry ? ', expires ' + cDay(c.passport_expiry + 'T12:00:00') : ''}` : 'Not on file'], ['Trusted traveller', c.has_trusted_traveler ? 'Yes' : 'No'],
    ['Loyalty programmes', (c.loyalty_programs || []).map(l => l.vendor).filter(Boolean).join(', ')], ['Notes', c.notes]].filter(b => b[1]);
  const reqRow = r => `<div class="erow creq"><div class="etext">${cIsNew(r) ? C_NEW + ' ' : ''}<b>${esc(r.label || 'Leisure trip')}</b> · <span class="muted">${esc(cStatus(r))}${r.status === 'submitted' ? (r.notified_at ? ' · advisor emailed' : '') : ''}</span>
    ${r.advisor_note ? `<p class="muted cnote">Your note: ${esc(r.advisor_note)}</p>` : ''}${r.status === 'submitted' && r.answers ? cAnswers(r.answers) : ''}</div>
    <div class="eact">${r.status === 'submitted' ? `<label class="lsel cstage">Stage <select data-stage="${r.id}">${C_STAGES.map(([k, l]) => `<option value="${k}" ${(r.stage || 'new') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : ''}${r.status === 'sent' && !cExpired(r) ? `<button class="btn2 mini" data-link="${r.id}">Get link</button><button class="btn2 mini" data-cancel="${r.id}">Cancel</button>` : ''}<button class="btn2 mini" data-del="${r.id}">Delete</button></div></div>`;
  app.innerHTML = `<a class="back" href="#/clients">← All clients</a>
  <div class="ahead"><h2>${esc(cName(c))}</h2><span class="src">${[c.client_groups?.name, c.email, c.intake_status ? 'Sabre profile: ' + c.intake_status : ''].filter(Boolean).map(esc).join(' · ')}</span>
    <span class="cbtns"><button class="btn2 mini" id="cedit">Edit</button><button class="btn2 mini primary" id="creq">Request a trip</button></span></div>
  <section class="s"><h3>Trip requests</h3>${reqs.length ? reqs.map(reqRow).join('') : '<p class="muted">Nothing sent yet. Use “Request a trip” to create a private link for this client.</p>'}</section>
  <section class="s"><h3>Profile</h3>${basics.length ? `<dl class="cdl">${basics.map(([l, v]) => `<dt>${esc(l)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
    ${D ? `<h4 class="ch4">From their trip requests${D.as_of ? ` <small>as of ${esc(D.as_of)}</small>` : ''}</h4><dl class="cdl">${Object.keys(D).filter(k => k !== 'as_of').map(k => `<dt>${esc((C_ANS.find(x => x[0] === k) || [k, cPrefLabel(k)])[1])}</dt><dd>${esc(cVal(D[k]))}</dd>`).join('')}</dl>` : ''}
    ${groups.map(([title, keys]) => `<h4 class="ch4">${esc(title)}</h4><dl class="cdl">${keys.map(k => `<dt>${esc(cPrefLabel(k))}</dt><dd>${esc(P[k])}</dd>`).join('')}</dl>`).join('')}
    ${!groups.length && !D ? '<p class="muted">No travel-style preferences yet. Their first trip request will start to fill this in.</p>' : ''}</section>`;
  document.getElementById('creq').onclick = () => clientRequestTrip(c, again);
  document.getElementById('cedit').onclick = async () => {
    const v = await modalForm(`Edit · ${cName(c)}`, [
      { key: 'preferred_name', label: 'Preferred first name' }, { key: 'home_airport', label: 'Home airport' },
      { key: 'seat_pref', label: 'Seat', type: 'select', options: [['', 'No preference'], ['A', 'Aisle'], ['W', 'Window']] }, { key: 'meal_pref', label: 'Meal' },
      { key: 'notes', label: 'Notes', type: 'textarea', rows: 4, hint: 'once you save, later profile form updates no longer overwrite this client’s details here' }],
      { preferred_name: c.preferred_name || '', home_airport: c.home_airport || '', seat_pref: c.seat_pref || '', meal_pref: c.meal_pref || '', notes: c.notes || '' });
    if (!v) return;
    const { error } = await sb.from('clients').update(v).eq('id', c.id);
    if (error) return toast(error.message, true); toast('Saved'); again();
  };
  const rBy = Object.fromEntries(reqs.map(r => [r.id, r]));
  app.querySelectorAll('[data-link]').forEach(b => b.onclick = () => clientLinkBox(c, rBy[b.dataset.link]));
  app.querySelectorAll('[data-cancel]').forEach(b => b.onclick = async () => {
    if (!(await confirmBox('Cancel this request? The client’s link will stop working.'))) return;
    const { error } = await sb.from('trip_requests').update({ status: 'cancelled' }).eq('id', b.dataset.cancel);
    if (error) return toast(error.message, true); toast('Cancelled'); again();
  });
  app.querySelectorAll('[data-stage]').forEach(sel => sel.onchange = async () => {
    const r = rBy[sel.dataset.stage], { error } = await sb.from('trip_requests').update({ stage: sel.value }).eq('id', r.id);
    if (error) { sel.value = r.stage || 'new'; return toast(error.message, true); }
    r.stage = sel.value; toast(`Stage: ${cStage(sel.value)}`);
  });
  app.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    const r = rBy[b.dataset.del];
    if (!(await confirmBox(r.status === 'submitted' ? 'Delete this request and the client’s answers? This can’t be undone.' : 'Delete this request? The client’s link will stop working. This can’t be undone.'))) return;
    const { error } = await sb.from('trip_requests').delete().eq('id', r.id);
    if (error) return toast(error.message, true); toast('Deleted'); again();
  });
  // opening the page counts as reading the new answers
  const unseen = reqs.filter(cIsNew).map(r => r.id);
  if (unseen.length) sb.from('trip_requests').update({ seen_at: new Date().toISOString() }).in('id', unseen).then(() => {});
  window.scrollTo(0, 0);
}

function clientsRoute(alive) {
  const m = location.hash.match(/^#\/client\/([0-9a-f\-]{36})/);
  return m ? renderClient(m[1], alive) : renderClients(alive);
}
