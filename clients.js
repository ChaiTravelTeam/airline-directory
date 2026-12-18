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

/* ---------- the Clients screen: list on the left, the chosen client on the right ---------- */
let clientsQ = '', clientsStage = '', clientsScroll = 0;
const cClosed = r => r.status === 'cancelled' || cExpired(r) || (r.status === 'submitted' && ['complete', 'closed_no_booking'].includes(r.stage));
// One line under each name in the list: where their most recent trip stands.
function cRowSub(c, l) {
  const r = l[0];
  if (!r) return c.client_groups?.name || 'No trips yet';
  const what = r.status === 'submitted' ? cStage(r.stage) : r.status === 'cancelled' ? 'Cancelled' : cExpired(r) ? 'Link expired' : 'Awaiting answer';
  return `${r.label ? r.label + ' · ' : ''}${what}`;
}
function clientsFilter() {
  const w = clientsQ.toLowerCase().split(/\s+/).filter(Boolean); let n = 0;
  app.querySelectorAll('.clrow').forEach(a => { const ok = w.every(x => a.dataset.h.includes(x)) && (!clientsStage || a.dataset.st.split(' ').includes(clientsStage)); a.hidden = !ok; if (ok) n++; });
  const none = document.getElementById('clnone'); if (none) none.hidden = n > 0;
}

async function renderClients(id, alive = () => true) {
  if (!clientsGate()) return;
  const old = app.querySelector('.clrows'); if (old) clientsScroll = old.scrollTop;
  const [{ data: clients, error: e1 }, { data: reqs, error: e2 }, one, full, tk] = await Promise.all([
    sb.from('clients').select('id,given_name,surname,preferred_name,email,pcc,advisor_code,intake_status,client_groups(name,kind)').order('surname').order('given_name'),
    sb.from('trip_requests').select('id,client_id,label,status,stage,created_at,expires_at,opened_at,submitted_at,seen_at').order('created_at', { ascending: false }),
    id ? sb.from('clients').select('*,client_groups(name,kind)').eq('id', id).maybeSingle() : { data: null },
    id ? sb.from('trip_requests').select(REQ_COLS + ',trip_profiles(level,content,generated_at,edited_at,runs)').eq('client_id', id).order('created_at', { ascending: false }) : { data: [] },
    id ? sb.from('client_tasks').select(TASK_COLS).eq('client_id', id).order('due_on', { ascending: true, nullsFirst: false }) : tkMineLoad().then(data => ({ data }), error => ({ error }))]);
  if (!alive()) return;
  const err = e1 || e2 || one.error || full.error || tk.error; if (err) throw new Error(err.message);
  const tasks = tk.data || [];
  const by = {}; for (const r of reqs) (by[r.client_id] = by[r.client_id] || []).push(r);
  const cBy = Object.fromEntries(clients.map(c => [c.id, c]));
  const again = () => renderClients(id, alive);
  const row = c => { const l = by[c.id] || [], nw = l.some(cIsNew);
    return `<a class="clrow${c.id === id ? ' on' : ''}" href="#/client/${c.id}" data-h="${esc(`${c.given_name} ${c.surname} ${c.preferred_name || ''} ${c.email || ''} ${c.client_groups?.name || ''} ${c.advisor_code || ''}`.toLowerCase())}" data-st="${l.filter(r => r.status === 'submitted').map(r => r.stage || 'new').join(' ')}">
      <span class="clname">${esc(cName(c))}${nw ? '<i class="cldot" title="New trip request to read"></i>' : ''}</span>
      <span class="clsub">${esc(cRowSub(c, l))}${isAdmin() && c.advisor_code ? ` · ${esc(c.advisor_code)}` : ''}</span></a>`; };
  app.innerHTML = `<div class="cpanes${id ? ' has-sel' : ''}">
  <aside class="clist">
    <div class="clhead"><h2>Clients</h2><button class="btn2 mini primary" id="cadd">Add client</button></div>
    ${cViews('list')}
    <input type="search" id="cq" placeholder="Search name, email or group" value="${esc(clientsQ)}" aria-label="Search clients">
    <label class="lsel clstage">Stage <select id="cstagef"><option value="">Any</option>${C_STAGES.map(([k, l]) => `<option value="${k}" ${clientsStage === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
    <nav class="clrows" aria-label="Clients">${clients.map(row).join('')}<p class="muted clempty" id="clnone" hidden>No clients match.</p>
      ${clients.length ? '' : '<p class="muted clempty">No clients yet. A client appears here once their traveller profile form has been received.</p>'}</nav>
    <p class="clcount">${clients.length} ${clients.length === 1 ? 'client' : 'clients'}${isAdmin() ? ' · you see everyone’s as an admin' : ''}</p>
  </aside>
  <div class="cmain">${id ? clientDetail(one.data, full.data, tasks) : clientsWelcome(tasks, reqs.filter(r => cIsNew(r) && cBy[r.client_id]), cBy, clients.length)}</div></div>`;
  const rows = app.querySelector('.clrows'); rows.scrollTop = clientsScroll;
  const on = rows.querySelector('.clrow.on'); if (on && (on.offsetTop < rows.scrollTop || on.offsetTop + on.offsetHeight > rows.scrollTop + rows.clientHeight)) rows.scrollTop = on.offsetTop - 60;
  clientsFilter();
  document.getElementById('cq').oninput = e => { clientsQ = e.target.value; clientsFilter(); };
  document.getElementById('cstagef').onchange = e => { clientsStage = e.target.value; clientsFilter(); };
  document.getElementById('cadd').onclick = () => clientAdd(clients);
  if (id && one.data) clientWire(one.data, full.data, again, tasks); else if (!id) tkWire(app.querySelector('.cmain'), tasks, again);
  window.scrollTo(0, 0);
}

// Right-hand pane before anyone is chosen: what is waiting to be read.
function clientsWelcome(tasks, fresh, cBy, total) {
  return `<div class="cwelcome"><section class="s ctasks"><div class="tkhead"><h3>My tasks</h3></div>${tkMineHtml(tasks, 12)}</section>${fresh.length ? `<section class="s"><h3>New trip requests (${fresh.length})</h3>${fresh.map(r => `<div class="erow"><div class="etext">${C_NEW} <b><a href="#/client/${r.client_id}">${esc(cName(cBy[r.client_id]))}</a></b>${r.label ? ' · ' + esc(r.label) : ''} · <span class="muted">answered ${cDay(r.submitted_at)}</span></div><div class="eact"><a class="btn2 mini clinkbtn" href="#/client/${r.client_id}">Read answers</a></div></div>`).join('')}</section>` : ''}
    <p class="muted cpick">${total ? 'Choose a client from the list to see their details and trips.' : 'Use “Add client” to start your list.'}</p></div>`;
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
  await clientLinkBox(c, data); if (location.hash === '#/client/' + c.id) again(); else location.hash = '#/client/' + c.id;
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

/* ---------- one client (right-hand pane) ---------- */
function clientDetail(c, reqs, tasks = []) {
  if (!c) return '<a class="back cback" href="#/clients">← All clients</a><p class="empty">That client isn’t on your list.</p>';
  const P = c.preferences || {}, D = P.req_defaults || null;
  const groups = C_GROUPS.map(([pre, title]) => [title, Object.keys(P).filter(k => k.startsWith(pre + '_') && typeof P[k] === 'string' && P[k].trim())]).filter(g => g[1].length);
  const basics = [['Home airport', c.home_airport], ['Seat', C_SEAT[c.seat_pref] || c.seat_pref], ['Meal', c.meal_pref],
    ['Passport', c.has_passport ? `On file${c.passport_expiry ? ', expires ' + cDay(c.passport_expiry + 'T12:00:00') : ''}` : 'Not on file'], ['Trusted traveller', c.has_trusted_traveler ? 'Yes' : 'No'],
    ['Loyalty programmes', (c.loyalty_programs || []).map(l => l.vendor).filter(Boolean).join(', ')], ['Sabre profile', c.intake_status || 'No profile yet'], ['Group', c.client_groups?.name]].filter(b => b[1]);
  const more = (D ? Object.keys(D).length - (D.as_of ? 1 : 0) : 0) + groups.reduce((n, g) => n + g[1].length, 0);
  const trip = (r, i) => `<details class="ctrip" data-trip="${r.id}" ${!cClosed(r) || (i === 0 && r.status === 'submitted') ? 'open' : ''}>
    <summary><span class="cttl">${cIsNew(r) ? C_NEW + ' ' : ''}<b>${esc(r.label || 'Leisure trip')}</b></span><span class="ctmeta">${r.status === 'submitted' ? `<span class="ctstage">${esc(cStage(r.stage))}</span>` : ''}<span class="muted">${esc(cStatus(r))}</span></span></summary>
    <div class="ctbody">${r.advisor_note ? `<p class="muted cnote">Your note: ${esc(r.advisor_note)}</p>` : ''}
      <div class="ctact">${r.status === 'submitted' ? `<label class="lsel cstage">Stage <select data-stage="${r.id}">${C_STAGES.map(([k, l]) => `<option value="${k}" ${(r.stage || 'new') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : ''}${r.status === 'sent' && !cExpired(r) ? `<button class="btn2 mini" data-link="${r.id}">Get link</button><button class="btn2 mini" data-cancel="${r.id}">Cancel</button>` : ''}<button class="btn2 mini" data-del="${r.id}">Delete</button></div>
      ${r.status === 'submitted' && r.answers ? `<details class="ctans" ${i === 0 && !(r.trip_profiles || []).length ? 'open' : ''}><summary>Their answers</summary>${cAnswers(r.answers)}</details>${tpBox(r)}` : ''}</div></details>`;
  return `<a class="back cback" href="#/clients">← All clients</a>
  <div class="chead"><div><h2>${esc(cName(c))}</h2><p class="src">${[c.client_groups?.name, c.email].filter(Boolean).map(esc).join(' · ')}</p></div>
    <span class="cbtns"><button class="btn2 mini" id="cedit">Edit</button><button class="btn2 mini primary" id="creq">Request a trip</button></span></div>
  <section class="s cinfo"><h3>Client details</h3>
    <dl class="cfacts">${basics.map(([l, v]) => `<div><dt>${esc(l)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${c.notes ? `<p class="cnotes"><span class="muted">Notes</span>${esc(c.notes)}</p>` : ''}
    ${more ? `<details class="cmore"><summary>Travel preferences (${more})</summary>
      ${D ? `<h4 class="ch4">From their trip requests${D.as_of ? ` <small>as of ${esc(D.as_of)}</small>` : ''}</h4><dl class="cdl">${Object.keys(D).filter(k => k !== 'as_of').map(k => `<dt>${esc((C_ANS.find(x => x[0] === k) || [k, cPrefLabel(k)])[1])}</dt><dd>${esc(cVal(D[k]))}</dd>`).join('')}</dl>` : ''}
      ${groups.map(([title, keys]) => `<h4 class="ch4">${esc(title)}</h4><dl class="cdl">${keys.map(k => `<dt>${esc(cPrefLabel(k))}</dt><dd>${esc(P[k])}</dd>`).join('')}</dl>`).join('')}</details>`
      : '<p class="muted cnoprefs">No travel-style preferences yet. Their first trip request will start to fill this in.</p>'}</section>
  ${tkSection(tasks, reqs)}
  <div class="ctrips"><h3>Trips</h3>${reqs.length ? reqs.map(trip).join('') : '<p class="muted">Nothing sent yet. Use “Request a trip” to create a private link for this client.</p>'}</div>
  <section class="ctl" id="ctl" aria-label="Activity"></section>`;
}

function clientWire(c, reqs, again, tasks = []) {
  tkWire(app.querySelector('.cmain'), tasks, again, reqs);
  document.getElementById('tkadd').onclick = () => tkAdd(c, reqs, again);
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
    toast(`Stage: ${cStage(sel.value)}`); again();
  });
  app.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    const r = rBy[b.dataset.del];
    if (!(await confirmBox(r.status === 'submitted' ? 'Delete this request and the client’s answers? This can’t be undone.' : 'Delete this request? The client’s link will stop working. This can’t be undone.'))) return;
    const { error } = await sb.from('trip_requests').delete().eq('id', r.id);
    if (error) return toast(error.message, true); toast('Deleted'); again();
  });
  tpWire(c, reqs);
  tlLoad(c);
  // opening the client counts as reading the new answers
  const unseen = reqs.filter(cIsNew).map(r => r.id);
  if (unseen.length) sb.from('trip_requests').update({ seen_at: new Date().toISOString() }).in('id', unseen).then(() => {});
}

function clientsRoute(alive) {
  if (location.hash.startsWith('#/clients/board')) return renderBoard(alive);
  const m = location.hash.match(/^#\/client\/([0-9a-f\-]{36})/);
  return renderClients(m ? m[1] : null, alive);
}

/* ---------- trip profile: the client's details and this request, at three levels of detail ----------
   "Client info" is built here from what is already on the page. "Itinerary ideas" and "Full detail" are written
   by an AI assistant in the trip-profile function, only when the advisor asks, and saved on the request so they can be
   reopened, edited, copied or emailed without running again. */
const TP_LEVELS = [['info', 'Client info'], ['ideas', 'Itinerary ideas'], ['detail', 'Full detail']];
const TP_ASK = { ideas: ['Write itinerary ideas', 'Two or three ways this trip could go, each with a route and why it suits this client. Takes about half a minute.'],
  detail: ['Write the full itinerary', 'One recommended trip, day by day, with where to stay, flights and what to check. Takes about a minute.'] };
const TP_FAIL = { limit: 'This draft has been rewritten as many times as allowed. You can still edit the text.', declined: 'The AI assistant declined to write this one. Check the request for anything unusual and try again.',
  signed_out: 'Your sign-in has expired. Refresh the page and sign in again.', not_ready: 'This request has no answers yet.', not_found: 'That request is no longer on your list.' };
const tpBusy = {}, tpOpen = {};                      // drafts being written, and which level each request is showing

// The few Markdown marks the drafts use: "## " headings, "- " bullets (one nested level) and **bold**.
function tpHtml(md) {
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const out = []; let depth = 0;
  const to = d => { while (depth < d) { out.push('<ul>'); depth++; } while (depth > d) { out.push('</ul>'); depth--; } };
  for (const raw of String(md || '').split(/\r?\n/)) {
    const line = raw.trimEnd(), h = line.match(/^#{1,4}\s+(.*)$/), b = line.match(/^(\s*)[-*]\s+(.*)$/);
    if (h) { to(0); out.push(`<h5>${inline(h[1])}</h5>`); }
    else if (b) { to(b[1].length >= 2 ? 2 : 1); out.push(`<li>${inline(b[2])}</li>`); }
    else if (!line.trim()) to(0);
    else { to(0); out.push(`<p>${inline(line)}</p>`); }
  }
  to(0); return out.join('');
}
const tpPlain = md => String(md || '').replace(/^#{1,4}\s+(.*)$/gm, (m, t) => t.toUpperCase()).replace(/\*\*/g, '');

// Level one: everything the agency knows that matters for planning, plus this request, on one page.
function tpInfo(c, r) {
  const P = c.preferences || {}, A = r.answers || {}, L = [];
  const row = (l, v) => { if (v !== undefined && v !== null && v !== '' && v !== false) L.push(`- **${l}:** ${cVal(v)}`); };
  L.push('## This trip'); row('Trip', r.label);
  for (const [k, l] of C_ANS) row(l, A[k]);
  L.push('', '## Client'); row('Name', cName(c)); row('Group', c.client_groups?.name); row('Home airport', c.home_airport); row('Seat', C_SEAT[c.seat_pref] || c.seat_pref); row('Meal', c.meal_pref);
  row('Passport', c.has_passport ? `On file${c.passport_expiry ? ', expires ' + cDay(c.passport_expiry + 'T12:00:00') : ''}` : 'Not on file'); row('Trusted traveller', c.has_trusted_traveler ? 'Yes' : '');
  row('Loyalty programmes', (c.loyalty_programs || []).map(l => l.vendor).filter(Boolean).join(', ')); row('Notes', c.notes);
  for (const [pre, title] of C_GROUPS) { const keys = Object.keys(P).filter(k => k.startsWith(pre + '_') && typeof P[k] === 'string' && P[k].trim()).sort(); if (keys.length) { L.push('', '## ' + title); keys.forEach(k => row(cPrefLabel(k), cCase(P[k]))); } }
  return L.join('\n');
}

const tpSaved = (r, lv) => (r.trip_profiles || []).find(p => p.level === lv);
function tpBox(r) {
  return `<div class="tprof" data-prof="${r.id}"><div class="tphead"><h4>Trip profile</h4>
    <div class="tptabs" role="tablist">${TP_LEVELS.map(([k, l]) => `<button type="button" role="tab" data-lv="${k}">${esc(l)}${k !== 'info' && tpSaved(r, k) ? '<i title="Saved draft"></i>' : ''}</button>`).join('')}</div></div>
    <div class="tpbody"><p class="muted tphint">Choose how much you want: a one-page client summary, a few itinerary ideas, or a full day-by-day draft. The last two are written by an AI assistant only when you ask.</p></div></div>`;
}

function tpShow(box, c, r, lv, editing) {
  tpOpen[r.id] = lv;
  box.querySelectorAll('[data-lv]').forEach(b => { b.classList.toggle('on', b.dataset.lv === lv); b.setAttribute('aria-selected', b.dataset.lv === lv); });
  const body = box.querySelector('.tpbody'), saved = lv === 'info' ? null : tpSaved(r, lv), key = r.id + lv;
  const md = lv === 'info' ? tpInfo(c, r) : saved?.content;
  const tools = extra => `<div class="tptools">${extra}<button class="btn2 mini" data-tp="copy">Copy</button><button class="btn2 mini" data-tp="email">Email to me</button></div>`;
  if (tpBusy[key]) body.innerHTML = `<p class="tpwait"><span class="tpspin" aria-hidden="true"></span>An AI assistant is writing this now. It takes ${lv === 'detail' ? 'about a minute' : 'about half a minute'}; you can keep working and come back.</p>`;
  else if (lv !== 'info' && !saved) body.innerHTML = `<div class="tpask"><p>${esc(TP_ASK[lv][1])}</p><button class="btn2 mini primary" data-tp="write">${esc(TP_ASK[lv][0])}</button>
    <p class="muted tpfine">The AI assistant sees first names, travel preferences and this request. It does not see surnames, contact details, passport or loyalty numbers.</p></div>`;
  else if (editing) body.innerHTML = `<textarea class="tpedit" rows="18" aria-label="Edit the draft">${esc(md)}</textarea>
    <div class="tptools"><span class="muted tpfine">Lines starting with ## are headings, lines starting with - are bullets, **two stars** make bold.</span><button class="btn2 mini" data-tp="cancel">Cancel</button><button class="btn2 mini primary" data-tp="save">Save</button></div>`;
  else body.innerHTML = `${tools(lv === 'info' ? '<span class="muted tpfine">Built from the client’s profile and this request. Nothing is sent to an AI assistant.</span>'
      : `<span class="muted tpfine">Draft by an AI assistant, ${cDay(saved.generated_at)}${saved.edited_at ? ' · edited ' + cDay(saved.edited_at) : ''}. Check dates, prices and entry rules before sharing.</span><button class="btn2 mini" data-tp="edit">Edit</button><button class="btn2 mini" data-tp="write">Write again</button>`)}
    <div class="tpdoc">${tpHtml(md)}</div>`;
  const act = n => body.querySelector(`[data-tp="${n}"]`);
  if (act('write')) act('write').onclick = async () => {
    if (saved && !(await confirmBox(saved.edited_at ? 'Write this again? Your edits to the current draft will be replaced.' : 'Write this again? The current draft will be replaced.'))) return;
    tpWrite(c, r, lv);
  };
  if (act('edit')) act('edit').onclick = () => tpShow(box, c, r, lv, true);
  if (act('cancel')) act('cancel').onclick = () => tpShow(box, c, r, lv);
  if (act('save')) act('save').onclick = async () => {
    const text = body.querySelector('.tpedit').value.trim();
    if (!text) return toast('The draft can’t be empty. Use Cancel to keep the old one.', true);
    const { error } = await sb.from('trip_profiles').update({ content: text }).eq('request_id', r.id).eq('level', lv);
    if (error) return toast(error.message, true);
    saved.content = text; saved.edited_at = new Date().toISOString(); toast('Saved'); tpShow(box, c, r, lv);
  };
  if (act('copy')) act('copy').onclick = async () => {
    try {
      if (window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([tpHtml(md)], { type: 'text/html' }), 'text/plain': new Blob([tpPlain(md)], { type: 'text/plain' }) })]);
      else await navigator.clipboard.writeText(tpPlain(md));
      toast('Copied');
    } catch (_) { toast('Couldn’t copy from here. Select the text and press Ctrl+C or ⌘C.', true); }
  };
  if (act('email')) act('email').onclick = async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Sending…';
    const out = await tpCall({ action: 'email', request_id: r.id, level: lv });
    b.disabled = false; b.textContent = 'Email to me';
    toast(out.state === 'ok' ? `Sent to ${out.to || 'your email'}` : (TP_FAIL[out.state] || 'Couldn’t send the email just now. Please try again.'), out.state !== 'ok');
  };
}

async function tpCall(body) {
  try {
    const { data } = await sb.auth.getSession(), token = data?.session?.access_token;
    if (!token) return { state: 'signed_out' };
    const res = await fetch(`${SUPABASE_URL}/functions/v1/trip-profile`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    return await res.json();
  } catch (_) { return { state: 'unavailable' }; }
}

// Writing carries on if the advisor looks at another client meanwhile; the result is saved either way.
function tpWrite(c, r, lv) {
  const key = r.id + lv, find = () => app.querySelector(`[data-prof="${r.id}"]`);
  tpBusy[key] = true; if (find()) tpShow(find(), c, r, lv);
  tpCall({ action: 'generate', request_id: r.id, level: lv }).then(out => {
    delete tpBusy[key];
    if (out.state === 'ok' && out.profile) { r.trip_profiles = [...(r.trip_profiles || []).filter(p => p.level !== lv), out.profile]; toast(`${TP_LEVELS.find(x => x[0] === lv)[1]} ready for ${cName(c)}`); }
    else toast(TP_FAIL[out.state] || 'The AI assistant couldn’t write this just now. Please try again in a minute.', true);
    const box = find(); if (!box) return;
    const tab = box.querySelector(`[data-lv="${lv}"]`); if (out.state === 'ok' && !tab.querySelector('i')) tab.insertAdjacentHTML('beforeend', '<i title="Saved draft"></i>');
    if (tpOpen[r.id] === lv) tpShow(box, c, r, lv);
  });
}

function tpWire(c, reqs) {
  app.querySelectorAll('[data-prof]').forEach(box => {
    const r = reqs.find(x => x.id === box.dataset.prof); if (!r) return;
    box.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => tpShow(box, c, r, b.dataset.lv));
    const lv = tpOpen[r.id] || TP_LEVELS.map(x => x[0]).find(k => tpBusy[r.id + k]); if (lv) tpShow(box, c, r, lv);
  });
}

/* ---------- tasks (tk): things to do for a client, by hand or created by a stage move ----------
   The database creates the automatic follow-ups (table stage_followups says which stage creates what) and
   decides who can see a task: the same people who can see the client. */
const TASK_COLS = 'id,client_id,request_id,title,due_on,advisor_email,source,done_at,created_at';
const cViews = on => `<div class="cviews" role="tablist" aria-label="View"><a role="tab" class="${on === 'list' ? 'on' : ''}" href="#/clients">List</a><a role="tab" class="${on === 'board' ? 'on' : ''}" href="#/clients/board">Board</a></div>`;
const tkToday = () => new Date().toLocaleDateString('en-CA');
const tkShort = d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const tkDays = d => Math.round((new Date(d + 'T12:00:00') - new Date(tkToday() + 'T12:00:00')) / 864e5);
function tkDue(t) {
  if (t.done_at) return `<span class="tkdue">Done ${cDay(t.done_at)}</span>`;
  if (!t.due_on) return '<span class="tkdue">No date</span>';
  const n = tkDays(t.due_on);
  return n < 0 ? `<span class="tkdue late">Overdue · ${tkShort(t.due_on)}</span>` : n === 0 ? '<span class="tkdue today">Today</span>' : n === 1 ? '<span class="tkdue">Tomorrow</span>' : `<span class="tkdue">${tkShort(t.due_on)}</span>`;
}
// ctx is ready-made HTML: which client or trip the task is for.
function tkRow(t, ctx = '') {
  return `<div class="tkrow${t.done_at ? ' done' : ''}" data-task="${t.id}"><input type="checkbox" ${t.done_at ? 'checked' : ''} aria-label="Done: ${esc(t.title)}">
    <span class="tktext"><button type="button" class="tktitle" data-tkedit title="Change the wording or date">${esc(t.title)}</button>${ctx ? `<span class="tkctx">${ctx}</span>` : ''}</span>${tkDue(t)}<button type="button" class="tkdel" data-tkdel aria-label="Delete task" title="Delete">×</button></div>`;
}
const tkFields = reqs => [{ key: 'title', label: 'What needs doing' }, { key: 'due_on', label: 'Due', type: 'date' },
  ...(reqs && reqs.length ? [{ key: 'request_id', label: 'For trip', type: 'select', options: [['', 'No particular trip'], ...reqs.map(r => [r.id, r.label || `Leisure trip, ${cDay(r.created_at)}`])] }] : [])];
async function tkAdd(c, reqs, again) {
  const v = await modalForm(`Add task · ${cName(c)}`, tkFields(reqs), { due_on: tkToday(), request_id: '' }, 'Add task');
  if (!v) return;
  if (!v.title) return toast('Say what needs doing.', true);
  const { error } = await sb.from('client_tasks').insert({ client_id: c.id, request_id: v.request_id || null, title: v.title.slice(0, 200), due_on: v.due_on });
  if (error) return toast(error.message, true); toast('Task added'); again();
}
function tkWire(root, tasks, again) {
  if (!root) return;
  const by = Object.fromEntries(tasks.map(t => [t.id, t]));
  root.querySelectorAll('[data-task]').forEach(row => {
    const t = by[row.dataset.task]; if (!t) return;
    row.querySelector('input').onchange = async e => {
      const box = e.target, { error } = await sb.from('client_tasks').update({ done_at: box.checked ? new Date().toISOString() : null }).eq('id', t.id);
      if (error) { box.checked = !box.checked; return toast(error.message, true); }
      toast(box.checked ? 'Done' : 'Reopened'); again();
    };
    row.querySelector('[data-tkedit]').onclick = async () => {
      const v = await modalForm('Change task', tkFields(), { title: t.title, due_on: t.due_on || '' });
      if (!v) return;
      if (!v.title) return toast('Say what needs doing.', true);
      const { error } = await sb.from('client_tasks').update({ title: v.title.slice(0, 200), due_on: v.due_on }).eq('id', t.id);
      if (error) return toast(error.message, true); toast('Saved'); again();
    };
    row.querySelector('[data-tkdel]').onclick = async () => {
      if (!(await confirmBox(`Delete the task “${t.title}”?`))) return;
      const { error } = await sb.from('client_tasks').delete().eq('id', t.id);
      if (error) return toast(error.message, true); toast('Deleted'); again();
    };
  });
}
// On a client's page: open tasks, then the finished ones folded away.
function tkSection(tasks, reqs) {
  const lab = Object.fromEntries(reqs.map(r => [r.id, r.label || 'Leisure trip']));
  const ctx = t => [t.request_id && lab[t.request_id] ? esc(lab[t.request_id]) : '', t.source === 'auto' ? 'automatic follow-up' : ''].filter(Boolean).join(' · ');
  const open = tasks.filter(t => !t.done_at), done = tasks.filter(t => t.done_at).sort((a, b) => b.done_at.localeCompare(a.done_at));
  return `<section class="s ctasks"><div class="tkhead"><h3>Tasks</h3><button class="btn2 mini" id="tkadd">Add task</button></div>
    ${open.length ? open.map(t => tkRow(t, ctx(t))).join('') : '<p class="muted tknone">Nothing to do for this client right now. Moving a trip to a new stage adds its follow-up here.</p>'}
    ${done.length ? `<details class="tkdone"><summary>Done (${done.length})</summary>${done.slice(0, 30).map(t => tkRow(t, ctx(t))).join('')}</details>` : ''}</section>`;
}
// Open tasks across clients, soonest first. An advisor only ever receives their own clients' tasks.
async function tkMineLoad() {
  const { data, error } = await sb.from('client_tasks').select(TASK_COLS + ',clients(given_name,surname,preferred_name),trip_requests(label)').is('done_at', null).order('due_on', { ascending: true, nullsFirst: false }).limit(300);
  if (error) throw new Error(error.message);
  return data.filter(t => t.clients);
}
function tkMineHtml(tasks, max = 8) {
  const me = String(profile.email || '').toLowerCase(), late = tasks.filter(t => t.due_on && tkDays(t.due_on) < 0).length;
  const ctx = t => [`<a href="#/client/${t.client_id}">${esc(cName(t.clients))}</a>`, t.trip_requests?.label ? esc(t.trip_requests.label) : '', isAdmin() && t.advisor_email !== me ? esc(t.advisor_email.split('@')[0]) : ''].filter(Boolean).join(' · ');
  if (!tasks.length) return '<p class="muted tknone">Nothing to do. Follow-ups appear here when a trip moves to a new stage, and you can add your own from a client’s page.</p>';
  return `${tasks.slice(0, max).map(t => tkRow(t, ctx(t))).join('')}
    <p class="tkfoot">${[late ? `${late} overdue` : '', tasks.length > max ? `${tasks.length - max} more on the clients’ pages` : '', isAdmin() ? 'you see everyone’s as an admin' : ''].filter(Boolean).join(' · ')}</p>`;
}

/* ---------- pipeline board (pb): answered trip requests, one column per stage, drag a card to move it ----------
   Moving a card only changes the request's stage; the database then adds the follow-up task and the timeline entry. */
let pbQ = '';
const PB_OLD = 12;                                     // finished columns show this many, newest first
async function renderBoard(alive = () => true) {
  if (!clientsGate()) return;
  const [{ data: reqs, error: e1 }, { data: tasks, error: e2 }] = await Promise.all([
    sb.from('trip_requests').select('id,client_id,label,status,stage,stage_changed_at,submitted_at,seen_at,expires_at,dest:answers->>destination,when:answers->>when,clients(given_name,surname,preferred_name,advisor_code)').in('status', ['submitted', 'sent']).order('submitted_at', { ascending: false, nullsFirst: false }),
    sb.from('client_tasks').select('id,request_id,title,due_on').is('done_at', null).not('request_id', 'is', null).order('due_on', { ascending: true, nullsFirst: false })]);
  if (!alive()) return;
  if (e1 || e2) throw new Error((e1 || e2).message);
  const again = () => renderBoard(alive);
  const next = {}; for (const t of tasks) if (!next[t.request_id]) next[t.request_id] = t;
  const live = reqs.filter(r => r.status === 'submitted' && r.clients), waiting = reqs.filter(r => r.status === 'sent' && !cExpired(r)).length;
  const opts = r => C_STAGES.map(([k, l]) => `<option value="${k}" ${(r.stage || 'new') === k ? 'selected' : ''}>${esc(l)}</option>`).join('');
  const card = r => {
    const t = next[r.id], d = Math.max(0, Math.floor((Date.now() - new Date(r.stage_changed_at || r.submitted_at)) / 864e5)), sub = [r.dest, r.when].filter(Boolean).join(' · ');
    return `<article class="pbcard" draggable="true" data-id="${r.id}" data-h="${esc(`${r.clients.given_name} ${r.clients.surname} ${r.clients.preferred_name || ''} ${r.label || ''} ${r.dest || ''}`.toLowerCase())}">
      <a class="pbname" href="#/client/${r.client_id}" draggable="false">${cIsNew(r) ? C_NEW + ' ' : ''}${esc(cName(r.clients))}</a>
      <span class="pbtrip">${esc(r.label || 'Leisure trip')}${isAdmin() && r.clients.advisor_code ? ` · ${esc(r.clients.advisor_code)}` : ''}</span>
      ${sub ? `<span class="pbsub">${esc(sub)}</span>` : ''}
      ${t ? `<span class="pbtask${t.due_on && tkDays(t.due_on) < 0 ? ' late' : ''}">${esc(t.title)}${t.due_on ? ` · ${tkDays(t.due_on) === 0 ? 'today' : tkShort(t.due_on)}` : ''}</span>` : ''}
      <span class="pbfoot"><span>${d < 1 ? 'Moved here today' : d === 1 ? '1 day here' : `${d} days here`}</span><select class="pbmove" data-move="${r.id}" aria-label="Move to another stage">${opts(r)}</select></span></article>`;
  };
  const col = ([k, l]) => {
    const all = live.filter(r => (r.stage || 'new') === k).sort((a, b) => String(b.stage_changed_at || b.submitted_at).localeCompare(String(a.stage_changed_at || a.submitted_at)));
    const fin = ['complete', 'closed_no_booking'].includes(k), list = fin ? all.slice(0, PB_OLD) : all;
    return `<section class="pbcol${fin ? ' fin' : ''}" data-stage="${k}" aria-label="${esc(l)}"><h3>${esc(l)} <span class="pbn">${all.length}</span></h3>
      <div class="pbcards">${list.map(card).join('')}</div>${all.length > list.length ? `<p class="pbmore">${all.length - list.length} older not shown</p>` : ''}</section>`;
  };
  app.innerHTML = `<div class="pboard">
    <div class="pbhead"><h2>Clients</h2>${cViews('board')}<input type="search" id="pbq" placeholder="Search name, trip or destination" value="${esc(pbQ)}" aria-label="Search the board"></div>
    <p class="pbhint">Drag a trip to the stage it has reached. A follow-up task is added when a stage has one.${waiting ? ` ${waiting} ${waiting === 1 ? 'request is' : 'requests are'} still waiting on the client and will appear under New request once answered.` : ''}${isAdmin() ? ' You see everyone’s as an admin.' : ''}</p>
    <div class="pbcols">${C_STAGES.map(col).join('')}</div></div>`;
  const filter = () => { const w = pbQ.toLowerCase().split(/\s+/).filter(Boolean); app.querySelectorAll('.pbcard').forEach(c => { c.hidden = !w.every(x => c.dataset.h.includes(x)); }); };
  filter(); document.getElementById('pbq').oninput = e => { pbQ = e.target.value; filter(); };
  const move = async (id, stage) => {
    const r = live.find(x => x.id === id), el = app.querySelector(`.pbcard[data-id="${id}"]`);
    if (!r || (r.stage || 'new') === stage) return;
    const to = app.querySelector(`.pbcol[data-stage="${stage}"] .pbcards`); if (el && to) to.prepend(el);   // show it at once, then save
    const { error } = await sb.from('trip_requests').update({ stage }).eq('id', id);
    toast(error ? error.message : `${cName(r.clients)}: ${cStage(stage)}`, !!error);
    if (alive()) again();
  };
  let dragId = null;
  app.querySelectorAll('.pbcard').forEach(c => {
    c.ondragstart = e => { dragId = c.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); setTimeout(() => c.classList.add('drag'), 0); };
    c.ondragend = () => { dragId = null; c.classList.remove('drag'); app.querySelectorAll('.pbcol.over').forEach(x => x.classList.remove('over')); };
  });
  app.querySelectorAll('.pbcol').forEach(colEl => {
    colEl.ondragover = e => { if (!dragId) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; colEl.classList.add('over'); };
    colEl.ondragleave = e => { if (!colEl.contains(e.relatedTarget)) colEl.classList.remove('over'); };
    colEl.ondrop = e => { e.preventDefault(); const id = dragId || e.dataTransfer.getData('text/plain'); colEl.classList.remove('over'); move(id, colEl.dataset.stage); };
  });
  app.querySelectorAll('[data-move]').forEach(sel => sel.onchange = () => move(sel.dataset.move, sel.value));
  window.scrollTo(0, 0);
}

/* ---------- activity timeline: everything that has happened with this client, newest first ----------
   Trip request events and stage changes are written by the database as they happen. Calls and notes are added here
   by the advisor. Emails arrive from Outlook for advisors who have switched that on (subject and a short preview only). */
const TL_KINDS = { email: 'Email', call: 'Call', note: 'Note', request: 'Trip request', stage_change: 'Stage', booking: 'Booking', task: 'Task' };
const TL_FILTERS = [['', 'All'], ['talk', 'Calls and notes'], ['email', 'Emails'], ['trip', 'Trips']];
const TL_IN = { talk: ['call', 'note'], email: ['email'], trip: ['request', 'stage_change', 'booking', 'task'] };
let tlFilter = '';
const tlWhen = t => { const d = new Date(t), now = new Date(), day = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
  return `${day}, ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`; };
const tlLocal = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);   // value for a datetime-local input
const tlLink = u => /^https:\/\//i.test(u || '') ? u : '';
async function tlLoad(c) {
  const box = document.getElementById('ctl'); if (!box) return;
  box.innerHTML = '<h3>Activity</h3><p class="muted">Loading…</p>';
  const { data, error } = await sb.from('client_activity').select('id,request_id,kind,occurred_at,title,body,meta,actor_email,created_by').eq('client_id', c.id).order('occurred_at', { ascending: false }).limit(300);
  if (!box.isConnected) return;
  if (error) { box.innerHTML = `<h3>Activity</h3><p class="muted">The activity list could not be loaded. ${esc(error.message)}</p>`; return; }
  tlShow(box, c, data);
}
function tlShow(box, c, list) {
  const me = String(profile.email || '').toLowerCase(), mine = a => ['call', 'note'].includes(a.kind) && (isAdmin() || a.created_by === session.user.id);
  const shown = list.filter(a => !tlFilter || TL_IN[tlFilter].includes(a.kind));
  const who = a => a.kind === 'email' ? (a.meta?.direction === 'in' ? 'received' : a.meta?.direction === 'out' ? 'sent' : '') : a.actor_email ? (a.actor_email === me ? 'you' : a.actor_email) : a.meta?.event === 'submitted' ? 'the client' : '';
  const item = a => { const link = a.kind === 'email' ? tlLink(a.meta?.web_link) : '';
    return `<li class="tli tl-${a.kind}"><i class="tldot" aria-hidden="true"></i><div class="tlbody">
      <div class="tltop"><span class="tlkind">${esc(TL_KINDS[a.kind] || a.kind)}</span><span class="muted">${esc(tlWhen(a.occurred_at))}${who(a) ? ' · ' + esc(who(a)) : ''}</span>${mine(a) ? `<button class="tldel" data-tldel="${a.id}" title="Delete this entry" aria-label="Delete this entry">×</button>` : ''}</div>
      <div class="tltitle">${esc(a.title)}</div>${a.body ? `<p class="tltext">${esc(a.body)}</p>` : ''}${link ? `<a class="tlopen" href="${esc(link)}" target="_blank" rel="noopener">Open in Outlook</a>` : ''}</div></li>`; };
  box.innerHTML = `<div class="tlhead"><h3>Activity</h3><button class="tlmail" id="tlmail" type="button">Email logging</button><span class="tlfilt" role="group" aria-label="Show">${TL_FILTERS.map(([k, l]) => `<button class="tlf${tlFilter === k ? ' on' : ''}" data-tlf="${k}">${esc(l)}</button>`).join('')}</span></div>
    <form class="tladd" id="tladd"><select name="kind" aria-label="Type"><option value="note">Note</option><option value="call">Call</option></select>
      <input type="datetime-local" name="at" aria-label="When" value="${tlLocal(new Date())}" max="${tlLocal(new Date(Date.now() + 864e5))}">
      <textarea name="text" rows="2" maxlength="4000" placeholder="What was said or agreed" aria-label="Note or call summary"></textarea>
      <button class="btn2 mini primary" type="submit">Add to timeline</button></form>
    ${shown.length ? `<ol class="tlist">${shown.map(item).join('')}</ol>` : `<p class="muted tlnone">${list.length ? 'Nothing of this kind yet.' : 'Nothing yet. Trip requests and stage changes appear here by themselves, and you can add a call or a note above.'}</p>`}`;
  box.querySelectorAll('[data-tlf]').forEach(b => b.onclick = () => { tlFilter = b.dataset.tlf; tlShow(box, c, list); });
  box.querySelector('#tlmail').onclick = () => tlEmailBox(c);
  const form = box.querySelector('#tladd');
  form.onsubmit = async e => {
    e.preventDefault();
    const text = form.elements.text.value.trim(), kind = form.elements.kind.value, at = form.elements.at.value ? new Date(form.elements.at.value) : new Date();
    if (!text) { form.elements.text.focus(); return toast('Write a line about the call or note first.', true); }
    if (isNaN(at)) return toast('That date doesn’t look right.', true);
    const first = text.split('\n')[0].trim(), cut = first.length > 120, title = cut ? first.slice(0, 117) + '…' : first, rest = cut ? text : text.slice(text.indexOf(first) + first.length).trim(), btn = form.querySelector('button'); btn.disabled = true;
    const { error } = await sb.from('client_activity').insert({ client_id: c.id, kind, occurred_at: at.toISOString(), title, body: rest || null, actor_email: String(session.user.email || '').toLowerCase(), created_by: session.user.id });
    btn.disabled = false;
    if (error) return toast(error.message, true);
    toast(kind === 'call' ? 'Call added' : 'Note added'); tlLoad(c);
  };
  box.querySelectorAll('[data-tldel]').forEach(b => b.onclick = async () => {
    if (!(await confirmBox('Delete this entry from the timeline? This can’t be undone.'))) return;
    const { error } = await sb.from('client_activity').delete().eq('id', b.dataset.tldel);
    if (error) return toast(error.message, true); toast('Deleted'); tlLoad(c);
  });
}

/* ---------- email logging: each advisor chooses whether their Outlook emails with clients are listed ----------
   Switching on gives the advisor a private key for their own Power Automate flow. The flow sends only the sender,
   recipients, subject, Outlook's short preview and a link; the message itself stays in Outlook. */
const tlMailUrl = () => SUPABASE_URL + '/functions/v1/client-email-log';   // app.js loads after this file
async function tlEmailBox(c) {
  const me = String(session.user.email || '').toLowerCase();
  const { data: row, error } = await sb.from('email_logging').select('email,enabled,enabled_at,last_logged_at,logged_count').eq('email', me).maybeSingle();
  if (error) return toast(error.message, true);
  const wrap = document.createElement('div'); wrap.className = 'modal-bg'; document.body.appendChild(wrap);
  const onKey = e => { if (e.key === 'Escape') close(); };
  const close = () => { document.removeEventListener('keydown', onKey); wrap.remove(); };
  document.addEventListener('keydown', onKey);
  const paint = (on, key) => {
    wrap.innerHTML = `<div class="modal tlmodal" role="dialog" aria-label="Email logging"><h3>Email logging</h3>
      <p class="muted">When this is on, emails between you and your clients are listed on each client’s timeline. Only the subject, the first line or two, and a link back to Outlook are saved. The message itself stays in Outlook, and emails with anyone who isn’t one of your clients are ignored. It is your choice, and you can turn it off at any time.</p>
      ${on ? `<p class="tlstate on">On for ${esc(me)}${on.logged_count ? ` · ${on.logged_count} ${on.logged_count === 1 ? 'email' : 'emails'} listed, last ${esc(cDay(on.last_logged_at))}` : key ? '' : ' · nothing received yet'}</p>` : '<p class="tlstate">Off</p>'}
      ${key ? `<label class="fld"><span>Your private key <small>shown once, copy it now</small></span><input type="text" id="tlkey" readonly value="${esc(key)}"></label>
        <label class="fld"><span>Address for the flow</span><input type="text" id="tlurl" readonly value="${esc(tlMailUrl())}"></label>
        <p class="muted">Paste both into your Outlook flow as the setup guide shows. Until the flow is running, nothing is logged.</p>` : ''}
      <div class="modal-actions"><button type="button" class="btn2" data-x>${key ? 'Done' : 'Close'}</button>${on ? `<button type="button" class="btn2" data-off>Turn off</button>${key ? '<button type="button" class="btn2 primary" data-copy>Copy key</button>' : '<button type="button" class="btn2" data-on>New key</button>'}` : '<button type="button" class="btn2 primary" data-on>Turn on</button>'}</div></div>`;
    wrap.querySelector('[data-x]').onclick = close;
    wrap.querySelectorAll('input[readonly]').forEach(i => i.onfocus = () => i.select());
    const b = n => wrap.querySelector(`[data-${n}]`);
    if (b('copy')) b('copy').onclick = async () => { try { await navigator.clipboard.writeText(key); toast('Key copied'); } catch (_) { const i = wrap.querySelector('#tlkey'); i.focus(); i.select(); toast('Press Ctrl+C or ⌘C to copy', true); } };
    if (b('on')) b('on').onclick = async () => {
      if (on && !(await confirmBox('Make a new key? The key in your flow stops working until you paste in the new one.'))) return;
      const { data, error } = await sb.rpc('email_logging_enable'); if (error) return toast(error.message, true);
      paint({ ...(on || {}), enabled: true }, data);
    };
    if (b('off')) b('off').onclick = async () => {
      if (!(await confirmBox('Turn email logging off? New emails stop being listed. Emails already on timelines stay.'))) return;
      const { error } = await sb.rpc('email_logging_disable'); if (error) return toast(error.message, true);
      toast('Email logging is off'); paint(null);
    };
  };
  paint(row && row.enabled ? row : null);
}
