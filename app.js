/* Chai Travel Advisors · Advisor Portal (formerly Airline Directory) */
const SUPABASE_URL = 'https://ijidkximugxmbxwbvdcs.supabase.co';
const SUPABASE_KEY = 'sb_publishable_wN5ikRMw9-4K8kS1B2_xJw_E1DNjXdv'; // publishable key: safe in the page, RLS enforces access
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const app = document.getElementById('app');
const hdrRight = document.getElementById('hdr-right');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const EMAIL = /[\w][\w.\-+]*@[\w.\-]+\.\w+/g, URLR = /(https?:\/\/[^\s)]+|\bwww\.[\w.\-\/]+[\w\/])/g, PHONE = /(\+?\d[\d .\-()]{7,}\d)/g;
function linkify(t) {
  let s = esc(t);
  s = s.replace(URLR, m => `<a href="${m.startsWith('http') ? m : 'https://' + m}" target="_blank" rel="noopener">${m}</a>`);
  s = s.replace(EMAIL, m => s.includes('href="mailto:' + m) ? m : `<a href="mailto:${m}">${m}</a>`);
  s = s.replace(PHONE, m => { const d = m.replace(/\D/g, ''); return d.length >= 10 && d.length <= 15 && !/^\d{2}[A-Z]{3}\d{2}$/.test(m) ? `<a href="tel:${(d.startsWith('1') || m.startsWith('+')) ? '+' + d : '+1' + d}">${m}</a>` : m; });
  return s;
}
const logo = (code, w, h) => `<span class="lgbox"><img src="https://pics.avs.io/${w}/${h}/${encodeURIComponent(code)}.png" width="${w}" height="${h}" alt="" loading="lazy" onerror="this.parentNode.classList.add('nologo')"><span class="fb">${esc(code)}</span></span>`;
const ICON_SEARCH = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#5E5B5C" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path></svg>';
const ICON_INFO = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 8v5M12 16h.01"></path></svg>';
const ICON_LINK = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2B4C7E" stroke-width="2" stroke-linecap="round"><path d="M10 14a5 5 0 007 0l2-2a5 5 0 00-7-7l-1 1"></path><path d="M14 10a5 5 0 00-7 0l-2 2a5 5 0 007 7l1-1"></path></svg>';
const initials = n => String(n || '?').trim().split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
const isAdmin = () => profile?.role === 'admin';
const MON = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
const fmtDate = d => { if (!d) return ''; const [y, m, dd] = d.split('-'); return dd + MON[+m - 1] + y.slice(2); };

/* ---------- branded addresses ----------
   The same site answers at /, /slate/, /travelong/ and so on. The first part of the address picks whose name and
   logo the sign-in page shows (companies.slug, read through public_brand). What a person can open after signing in
   still comes only from their own company and access, never from the address. */
const CHAI_LOGO = '/chai-logo.png';
const PATH_SLUG = (location.pathname.match(/^\/([a-z0-9][a-z0-9-]{1,30})\/(?:index\.html)?$/) || [])[1] || null;
let PATH_BRAND;                                   // undefined = not looked up yet, null = none
async function pathBrand() {
  if (PATH_BRAND !== undefined) return PATH_BRAND;
  PATH_BRAND = null;
  if (PATH_SLUG) try { const { data } = await sb.rpc('public_brand', { p_slug: PATH_SLUG }); const b = Array.isArray(data) ? data[0] : data; if (b && b.name) PATH_BRAND = b; } catch (_) {}
  return PATH_BRAND;
}

/* ---------- auth ---------- */
let session = null, profile = null;
const SITE = location.origin + location.pathname.replace(/[^/]*$/, '');

function renderLogin(msg) {
  hdrRight.innerHTML = ''; BRAND_FOR = null; setBrand(CHAI_LOGO, 'Chai Travel Advisors');
  app.className = '';
  app.innerHTML = `<div class="login">
    <img src="${CHAI_LOGO}" alt="Chai Travel Advisors" id="login-logo">
    <div><p class="lbrand" id="login-co" hidden></p><h2>Advisor Portal</h2><p style="margin-top:10px">Every tool. One <em>sign-in.</em></p></div>
    <div class="btns">
    <button class="btn" id="g"><svg viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.3l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.5-.8-3-.8-4.6s.3-3.1.8-4.6l-7.9-6.1C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.3 0 11.7-2.1 15.6-5.7l-7.7-6c-2.1 1.4-4.8 2.3-7.9 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg><span>Continue with Google</span></button>
    <button class="btn" id="m"><svg viewBox="0 0 23 23"><path fill="#f35325" d="M1 1h10v10H1z"/><path fill="#81bc06" d="M12 1h10v10H12z"/><path fill="#05a6f0" d="M1 12h10v10H1z"/><path fill="#ffba08" d="M12 12h10v10H12z"/></svg><span>Continue with Microsoft</span></button>
    </div>
    <div class="or"><span>or</span></div>
    <form class="magic" id="magic" novalidate>
      <label for="ml-email" class="sr">Work email</label>
      <input type="email" id="ml-email" name="email" placeholder="you@youragency.com" autocomplete="email" required>
      <button type="submit" class="btn2 primary" id="ml-go">Email me a sign-in code</button>
      <p class="hint">No Google or Microsoft account? We’ll email you a one-time sign-in code.</p>
    </form>
    <p class="fine">${msg ? esc(msg) : 'Access is by invitation. Not on the list? <a href="mailto:michael@chaitravel.com?subject=Advisor%20Portal%20access">Ask an administrator</a>.'}</p>
    <p class="foot">Chai Travel Advisors · internal use</p>
  </div>`;
  document.getElementById('g').onclick = () => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: SITE } });
  document.getElementById('m').onclick = () => sb.auth.signInWithOAuth({ provider: 'azure', options: { redirectTo: SITE, scopes: 'email openid profile' } });
  document.getElementById('magic').onsubmit = sendMagicLink;
  pathBrand().then(b => {
    const co = document.getElementById('login-co'), img = document.getElementById('login-logo');
    if (!b || !co) return;
    co.textContent = b.name; co.hidden = false; document.title = `${b.name} · Advisor Portal`;
    if (b.logo_path) { img.src = logoUrl(b.logo_path); img.alt = b.name; img.classList.add('co'); setBrand(logoUrl(b.logo_path), b.name); }
  });
}

async function sendMagicLink(e) {
  e.preventDefault();
  const form = e.currentTarget, input = form.querySelector('#ml-email'), go = form.querySelector('#ml-go');
  const email = input.value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { input.focus(); input.setCustomValidity('Enter a valid email address'); input.reportValidity(); return; }
  input.setCustomValidity('');
  go.disabled = true; go.textContent = 'Sending…';
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: SITE } });
  if (error) {
    go.disabled = false; go.textContent = 'Email me a sign-in code';
    const msg = /rate|limit/i.test(error.message) ? 'Too many requests — please wait a minute and try again.' : 'We couldn’t send the code. Please try again or use Google / Microsoft.';
    form.querySelector('.hint').innerHTML = `<span class="err">${esc(msg)}</span>`;
    return;
  }
  form.innerHTML = `<div class="sent"><strong>Check your inbox.</strong><p>We emailed a sign-in code to <b>${esc(email)}</b>. Enter it below — it expires in one hour.</p></div>
    <label for="ml-code" class="sr">Sign-in code</label>
    <input type="text" id="ml-code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="10" placeholder="Enter code" class="code" autofocus>
    <button type="submit" class="btn2 primary" id="ml-verify">Sign in</button>
    <p class="hint">Didn’t get it? Check spam, or <a href="#" id="ml-again">send another code</a>.</p>`;
  form.querySelector('#ml-again').onclick = ev => { ev.preventDefault(); renderLogin(); document.getElementById('ml-email').value = email; };
  form.onsubmit = ev => verifyCode(ev, email);
  form.querySelector('#ml-code').focus();
}

async function verifyCode(e, email) {
  e.preventDefault();
  const form = e.currentTarget, input = form.querySelector('#ml-code'), go = form.querySelector('#ml-verify');
  const token = input.value.replace(/\D/g, '');
  if (token.length < 6 || token.length > 10) { input.focus(); form.querySelector('.hint').innerHTML = '<span class="err">Enter the code from the email (digits only).</span>'; return; }
  go.disabled = true; go.textContent = 'Checking…';
  const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
  if (error) {
    go.disabled = false; go.textContent = 'Sign in';
    const msg = /expired|invalid|not found/i.test(error.message) ? 'That code didn’t match or has expired. Check the latest email, or send a new one.' : 'Something went wrong. Please try again.';
    form.querySelector('.hint').innerHTML = `<span class="err">${esc(msg)}</span> <a href="#" id="ml-again">Send another code</a>`;
    form.querySelector('#ml-again').onclick = ev => { ev.preventDefault(); renderLogin(); document.getElementById('ml-email').value = email; };
    input.select();
  }
  // on success onAuthStateChange fires SIGNED_IN and routes into the site
}

function renderNotAuthorized() {
  hdrRight.innerHTML = `<span>${esc(session.user.email)}</span><button id="out">Sign out</button>`;
  document.getElementById('out').onclick = signOut;
  app.innerHTML = `<div class="notice"><h2 style="margin-top:0">Not yet authorized</h2>
    <p>You signed in as <strong>${esc(session.user.email)}</strong>, but that address isn’t on the Chai Travel advisor list for this directory.</p>
    <p>If you’re a Chai advisor, email <a href="mailto:michael@chaitravel.com?subject=Advisor%20Portal%20access">michael@chaitravel.com</a> from the address you’d like to use and we’ll add you.</p></div>`;
}

async function signOut() { await sb.auth.signOut(); session = null; profile = null; location.hash = '#/'; renderLogin(); }

// Company logo top left: a signed-in person whose company has a logo sees it in place of Chai's.
const logoUrl = p => `${SUPABASE_URL}/storage/v1/object/public/logos/${p.split('/').map(encodeURIComponent).join('/')}`;
let BRAND_FOR = null;
function setBrand(src, alt) { const img = document.querySelector('.brand img'); if (!img) return; if (img.getAttribute('src') !== src) img.setAttribute('src', src); img.alt = alt; img.classList.toggle('co', src !== CHAI_LOGO); }
async function loadBrand(force) {
  if (!profile || (!force && BRAND_FOR === profile.email)) return;
  BRAND_FOR = profile.email;
  try { const { data } = await sb.rpc('my_company'); const c = Array.isArray(data) ? data[0] : null; if (c?.logo_path) return setBrand(logoUrl(c.logo_path), c.name); } catch (_) {}
  setBrand(CHAI_LOGO, 'Chai Travel Advisors');
}
// "Last active" on Admin: stamped when the portal is opened (the database writes at most once an hour).
let SEEN_FOR = null;
function touchSeen() { if (!profile || SEEN_FOR === profile.email) return; SEEN_FOR = profile.email; sb.rpc('touch_last_seen').then(() => {}, () => {}); }
async function loadProfile() {
  const { data } = await sb.from('profiles').select('email,full_name,role,is_active').eq('id', session.user.id).maybeSingle();
  profile = data;
}

/* ---------- data ---------- */
let AIRLINES = null;
async function loadAirlines() {
  if (AIRLINES) return AIRLINES;
  const { data, error } = await sb.from('airlines').select('id,code,name,slug,commission_status,f1s_unavailable,is_top,is_archived').order('name');
  if (error) throw error;
  // sales rep + support desk + contract count for the index
  const [{ data: contacts }, { data: contracts }] = await Promise.all([
    sb.from('contacts').select('airline_id,kind,label,name,phone,email').in('kind', ['sales_rep', 'support_desk']).order('position'),
    sb.from('contracts').select('airline_id')
  ]);
  const byA = {};
  for (const c of contacts || []) { const b = byA[c.airline_id] ||= { rep: null, desk: null, n: 0 }; if (c.kind === 'sales_rep' && !b.rep) b.rep = c; if (c.kind === 'support_desk' && !b.desk) b.desk = c; }
  for (const c of contracts || []) { (byA[c.airline_id] ||= { rep: null, desk: null, n: 0 }).n++; }
  AIRLINES = data.map(a => ({ ...a, ...(byA[a.id] || { rep: null, desk: null, n: 0 }) }));
  return AIRLINES;
}

const chip = a => (a.f1s_unavailable && isAdmin()) ? '<span class="chip warn">page unavailable</span>' : a.commission_status === 'commission' ? '<span class="chip ok">Commission</span>' : '<span class="chip no">No commission</span>';
const contactLine = c => c ? esc([c.name, c.phone, c.email].filter(Boolean).join(' · ') || c.label || '') : '';

/* ---------- index ---------- */
let filter = 'all', q = '', showRest = false;
async function renderIndex(alive = () => true) {
  const list = await loadAirlines();
  if (!alive()) return;
  app.className = '';
  const rows = list.filter(a => {
    if (a.is_archived && !isAdmin()) return false;
    if (filter === 'comm' && a.commission_status !== 'commission') return false;
    if (filter === 'nocomm' && a.commission_status === 'commission') return false;
    if (!q) return true;
    const h = [a.code, a.name, a.rep?.name, a.rep?.email, a.desk?.label, a.desk?.email, a.desk?.phone].join(' ').toLowerCase();
    return q.toLowerCase().split(/\s+/).every(w => h.includes(w));
  });
  const tile = a => `<a class="tile" href="#/airline/${esc(a.slug)}" title="${esc(a.name)}"><span class="top">${logo(a.code, 320, 160)}</span><span class="txt"><span class="codeline"><span class="code">${esc(a.code)}</span>${chip(a)}</span><span class="nm">${esc(a.name)}</span></span></a>`;
  const top = rows.filter(a => a.is_top), rest = rows.filter(a => !a.is_top);
  const searching = !!q || filter !== 'all';
  const expanded = searching || showRest;
  const group = (title, items) => items.length ? `<div class="grp"><h3>${title}<small>${items.length}</small></h3></div><div class="grid">${items.map(tile).join('')}</div>` : '';
  app.innerHTML = `
  <section class="hero"><div class="wrap-in">
    <p class="kicker">US point of sale · ${list.length} carriers</p>
    <h1>Find a carrier.</h1>
    <p class="sub">Sales contacts, support desks and commission contracts.</p>
    <div class="tools"><label class="search"><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Search carriers</span>${ICON_SEARCH}<input type="search" id="q" placeholder="Carrier, code, rep, desk, email…" value="${esc(q)}" autocomplete="off"><button type="button" class="clear ${q ? 'show' : ''}" id="qx" aria-label="Clear search">✕</button></label></div>
  </div></section>
  <div class="wrap-in index-body">
    <div class="filters"><div class="seg"><button data-f="all" class="${filter === 'all' ? 'on' : ''}">All carriers</button><button data-f="comm" class="${filter === 'comm' ? 'on' : ''}">Commission</button><button data-f="nocomm" class="${filter === 'nocomm' ? 'on' : ''}">No commission</button></div><p class="count">${searching ? `${rows.length} of ${list.length} carriers` : ''}</p></div>
    ${rows.length ? '' : `<p class="nores">No carriers match “${esc(q)}”. Try the two-letter code or part of the name.</p>`}
    ${group('Top carriers', top)}
    ${expanded ? group(searching ? 'Other carriers' : 'All other carriers', rest) : (rest.length ? `<div class="more"><button id="more">Show all other carriers (${rest.length})</button></div>` : '')}
  </div>
  <footer class="site"><div class="wrap-in"><p class="note">Contract terms are an index of the documents on file, not verified commission rules.</p><p class="note">Source: airline partnership pages, US point of sale.</p></div></footer>`;
  const qi = document.getElementById('q');
  qi.oninput = e => { q = e.target.value; const pos = qi.selectionStart; renderIndex().then(() => { const n = document.getElementById('q'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }); };
  document.getElementById('qx').onclick = () => { q = ''; renderIndex().then(() => document.getElementById('q')?.focus()); };
  document.querySelectorAll('.seg button').forEach(b => b.onclick = () => { filter = b.dataset.f; renderIndex(); });
  const more = document.getElementById('more'); if (more) more.onclick = () => { showRest = true; renderIndex(); };
}

/* ---------- carrier page ---------- */
async function renderAirline(slug, alive = () => true, editMode = false) {
  app.innerHTML = '<p class="muted">Loading…</p>';
  const { data: a } = await sb.from('airlines').select('*').eq('slug', slug).maybeSingle();
  if (!alive()) return;
  if (!a) { app.innerHTML = '<p class="empty">Carrier not found.</p>'; return; }
  const [{ data: sections }, { data: contacts }, { data: contracts }, { data: links }] = await Promise.all([
    sb.from('airline_sections').select('*').eq('airline_id', a.id).order('position'),
    sb.from('contacts').select('*').eq('airline_id', a.id).order('position'),
    sb.from('contracts').select('*').eq('airline_id', a.id).order('position'),
    sb.from('links').select('*').eq('airline_id', a.id).order('position')
  ]);
  if (!alive()) return;
  if (editMode) return renderAirlineEdit(a, { sections, contacts, contracts, links });
  const used = new Set();
  // contract titles behave like links inside note text, opening the Chai-hosted PDF
  const titleLinks = contracts.filter(c => c.chai_file_path).map(c => ({ id: 'contract:' + c.id, label: c.title, chai_file_path: c.chai_file_path, is_pdf: true }));
  function lineHtml(l) {
    const hits = [];
    for (const k of [...links, ...titleLinks].sort((x, y) => (y.label || '').length - (x.label || '').length)) {
      if (!k.label || k.label.length < 3) continue;
      const i = l.indexOf(k.label); if (i < 0) continue;
      const before = l[i - 1] || ' ', after = l[i + k.label.length] || ' ';
      if (/[\w\/.]/.test(before) || /[\w\/]/.test(after)) continue;
      if (hits.some(h => i < h.end && i + k.label.length > h.start)) continue;
      hits.push({ start: i, end: i + k.label.length, k }); used.add(k.id);
    }
    if (!hits.length) return linkify(l);
    hits.sort((p, r) => p.start - r.start); let out = '', pos = 0;
    for (const h of hits) { out += linkify(l.slice(pos, h.start)) + (h.k.chai_file_path
      ? `<a class="pdf" href="#" data-doc="${esc(h.k.chai_file_path)}">${esc(l.slice(h.start, h.end))}</a>`
      : `<a class="${h.k.is_pdf ? 'pdf' : ''}" href="${esc(h.k.url)}" target="_blank" rel="noopener">${esc(l.slice(h.start, h.end))}</a>`); pos = h.end; }
    return out + linkify(l.slice(pos));
  }
  app.className = '';
  const kindName = { sales_rep: 'Sales', support_desk: 'Support', groups: 'Groups', frequent_flyer: 'Frequent flyer', rates: 'Rates', refunds: 'Refunds', other: 'Other' };
  const admin = isAdmin();
  const today = new Date().toISOString().slice(0, 10), soon = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10);
  const main = [];
  // sales contacts: people cards
  const people = contacts.filter(c => c.kind === 'sales_rep' || (c.name && c.kind !== 'support_desk'));
  const desks = contacts.filter(c => !people.includes(c));
  const phones = [...desks.filter(c => c.phone), ...people.filter(c => c.phone)].slice(0, 5);
  const tel = p => { const d = p.replace(/\D/g, ''); return (d.startsWith('1') || p.startsWith('+')) ? '+' + d : '+1' + d; };
  const peopleCard = people.length ? `<div class="card people">${people.map(c => `<div class="contact">
      <span class="lab">${esc(c.label || kindName[c.kind] || '')}</span>
      ${c.name ? `<span class="name">${esc(c.name)}</span>` : ''}
      ${c.phone ? `<span class="tel">${linkify(c.phone)}${c.phone_mobile ? '<span class="tlab">desk</span>' : ''}</span>` : ''}
      ${c.phone_mobile ? `<span class="tel">${linkify(c.phone_mobile)}<span class="tlab">mobile</span></span>` : ''}
      ${c.email ? `<span><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></span>` : ''}
      ${c.hours ? `<span class="muted" style="font-size:13px">${esc(c.hours)}</span>` : ''}
      ${c.notes ? `<span class="muted" style="font-size:13px">${linkify(c.notes)}</span>` : ''}</div>`).join('')}</div>` : '<div class="card people"><p class="empty">No sales contact on file.</p></div>';
  const quickCard = phones.length ? `<div class="quick">${phones.map(c => `<a href="tel:${tel(c.phone)}"><span class="lab">${esc(c.label || c.name || kindName[c.kind] || '')}</span><span class="tel">${esc(c.phone)}</span></a>`).join('')}</div>` : '<div class="quick empty-q"><p>No phone numbers on file.</p></div>';
  main.push(`<div class="toprow">
    <div class="sec"><h3>Sales contacts</h3>${peopleCard}</div>
    <div class="sec"><h3>Quick dial<small>Tap to call</small></h3>${quickCard}</div>
  </div>`);
  if (desks.length) main.push(`<div class="sec"><h3>Support desks</h3><div class="desks">${desks.map(c => {
      const slots = [];
      if (c.phone) slots.push(linkify(c.phone));
      if (c.email) slots.push(`<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`);
      if (c.queue) slots.push(`<span class="queue" title="Sabre queue">${esc(c.queue)}</span>`);
      if (c.phone_mobile) slots.push(linkify(c.phone_mobile));
      const [p1, p2] = slots;
      return `<div class="desk">
      <span class="dl"><b>${esc(c.label || kindName[c.kind] || '')}</b>${c.name ? `<span class="sub">${esc(c.name)}</span>` : ''}${c.hours ? `<span class="sub">${esc(c.hours)}</span>` : ''}</span>
      <span class="dc">${p1 ? `<span class="tel">${p1}</span>` : '<span class="empty">—</span>'}${c.notes ? `<span class="sub">${linkify(c.notes)}</span>` : ''}</span>
      <span class="dc">${p2 ? `<span class="tel">${p2}</span>` : ''}${slots[2] ? `<span class="sub">${slots[2]}</span>` : ''}</span></div>`; }).join('')}</div></div>`);
  if (contracts.length) {
    // Notes from the page text: the remainder of any line that starts with a contract title (minus the "(CODE)")
    const cLines = sections.filter(s => s.heading === 'Contracts & commission').flatMap(s => s.body.split('\n'));
    const cnotes = {}, leftover = [];
    for (const l of cLines) {
      const hit = contracts.filter(c => l.startsWith(c.title)).sort((x, y) => y.title.length - x.title.length)[0];
      if (!hit) { if (l.trim() && !contracts.some(c => (c.summary || '').includes(l.trim()))) leftover.push(l); continue; }
      let rest = l.slice(hit.title.length).trim();
      if (hit.tour_code) rest = rest.replace(new RegExp('^\\(\\s*' + hit.tour_code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\)\\s*'), '');
      rest = rest.replace(/^\(\s*[A-Z0-9/# ]{3,20}\s*\)\s*/, '');
      for (const o of contracts) if (o.id !== hit.id && rest.includes(o.title)) rest = rest.replace(o.title, '').replace(/\(\s*[A-Z0-9/# ]{3,20}\s*\)/, '').trim();
      if (rest) cnotes[hit.id] = (cnotes[hit.id] ? cnotes[hit.id] + ' ' : '') + rest;
    }
    main.push(`<div class="sec"><h3>Contracts &amp; commission<small>An index of the documents on file, not verified commission rules</small></h3><div class="tbl"><table class="ctab"><thead><tr><th>Program</th><th>Tour code</th><th>Valid</th></tr></thead><tbody>${contracts.map(c => {
      const to = c.valid_to ? fmtDate(c.valid_to) : (c.valid_from ? 'UFN' : '');
      const cls = c.valid_to && c.valid_to < today ? 'exp' : c.valid_to && c.valid_to <= soon ? 'soon' : '';
      const doc = c.chai_file_path
        ? `<a class="pdf" href="#" data-doc="${esc(c.chai_file_path)}">${esc(c.title)}</a>`
        : c.f1s_pdf_url ? `<a class="pdf" href="${esc(c.f1s_pdf_url)}" target="_blank" rel="noopener" title="Opens on the partner SharePoint (separate login required)">${esc(c.title)}</a>` : esc(c.title);
      const valid = (c.valid_from || to) ? `<span class="dot"></span>${c.valid_from ? fmtDate(c.valid_from) + ' – ' : ''}${to}${cls === 'exp' ? ' · expired' : cls === 'soon' ? ' · expires soon' : ''}` : '<span class="empty">—</span>';
      return `<tr><td>${doc}${cnotes[c.id] ? `<div class="cnote">${lineHtml(cnotes[c.id])}</div>` : ''}${(c.summary || '').split('\n').filter(x => x.trim()).map(x => `<div class="cnote">${lineHtml(x)}</div>`).join('')}</td><td class="tcode">${esc(c.tour_code || '')}</td><td class="${cls}">${valid}</td></tr>`;
    }).join('')}${leftover.length ? '<tr class="extra hd"><td colspan="3">General notes · not tied to one program</td></tr>' : ''}${leftover.map(l => `<tr class="extra"><td colspan="3">${lineHtml(l)}</td></tr>`).join('')}</tbody></table></div></div>`);
  }
  const secs = sections.filter(s => s.heading !== 'Contracts & commission').map(s => `<section class="s"><h3>${lineHtml(s.heading)}</h3>${s.body.split('\n').map(l => `<p>${lineHtml(l)}</p>`).join('')}</section>`).join('');
  const other = links.filter(k => !used.has(k.id) && !contracts.some(c => c.f1s_pdf_url === k.url));
  const otherSec = other.length ? `<div class="sec"><h3>Other links</h3><div class="card links">${other.map(k => k.chai_file_path
    ? `<a class="pdf" href="#" data-doc="${esc(k.chai_file_path)}"><span>${esc(k.label || k.chai_file_path.split('/').pop())}</span></a>`
    : `<a class="${k.is_pdf ? 'pdf' : ''}" href="${esc(k.url)}" target="_blank" rel="noopener">${k.is_pdf ? '' : ICON_LINK}<span>${esc(k.label || k.url)}</span></a>`).join('')}</div></div>` : '';
  const adminNote = admin ? `<p class="note">Last captured ${a.f1s_captured_at ? new Date(a.f1s_captured_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}.${a.verified_at ? '' : ' Not yet verified by Chai.'}</p>` : '';
  app.innerHTML = `
  <div class="ahead-wrap"><div class="wrap-in">
    <nav class="crumb" aria-label="Breadcrumb"><a href="#/">Airlines</a><span aria-hidden="true">/</span><b>${esc(a.name)}</b></nav>
    <div class="ahead">${logo(a.code, 352, 176)}
      <div class="ttl">
        <div class="row1"><h2>${esc(a.name)}</h2>${chip(a)}</div>
        <p class="meta"><span class="big">${esc(a.code)}</span>${a.is_top ? '<span>Top carrier</span>' : ''}<span>US point of sale</span></p>
      </div>
      <span class="src"><button class="mini" id="rep">Report a problem</button>${admin ? `<a class="mini dark" href="#/airline/${esc(a.slug)}/edit">Edit</a>` : ''}</span>
    </div>
  </div></div>
  <div class="body"><div class="wrap-in">
    <div class="mainc">
      ${a.is_archived ? `<p class="chai-note admin">${ICON_INFO}<span><strong>Archived.</strong> This carrier has ceased operations or merged; the page is kept for reference${admin ? ' and is hidden from advisors' : ''}.</span></p>` : ''}
      ${a.notes ? `<p class="chai-note">${ICON_INFO}<span><strong>Chai note.</strong> ${linkify(a.notes)}</span></p>` : ''}
      ${admin && a.f1s_unavailable ? `<p class="chai-note admin">${ICON_INFO}<span><strong>Admin note · hidden from advisors.</strong> The partner page for this carrier did not load during capture.</span></p>` : ''}
      ${main.join('')}
      ${secs}
      ${otherSec}
      ${adminNote}
    </div>
  </div></div>`;
  document.getElementById('rep').onclick = () => reportProblem(a);
  // contract documents served from Chai's own storage via short-lived signed links
  document.querySelectorAll('a[data-doc]').forEach(a => a.onclick = async ev => {
    ev.preventDefault();
    const w = window.open('', '_blank');
    const { data, error } = await sb.storage.from('contracts').createSignedUrl(a.dataset.doc, 600);
    if (error || !data) { if (w) w.close(); alert('Could not open the document: ' + (error?.message || 'unknown error')); return; }
    if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
  });
  window.scrollTo(0, 0);
}

/* ---------- routing ---------- */
let routeSeq = 0;
async function route() {
  const seq = ++routeSeq;            // only the latest navigation may paint
  if (!session) return renderLogin();
  if (!profile) await loadProfile();
  if (seq !== routeSeq) return;
  if (!profile || !profile.is_active) return renderNotAuthorized();
  loadBrand(); touchSeen();
  if (typeof clientsInit === 'function') { await clientsInit(); if (seq !== routeSeq) return; }
  const showClients = typeof clientsOn === 'function' && clientsOn();
  const onClients = showClients && location.hash.startsWith('#/client');
  const showLinks = typeof profileLinksOn === 'function' && profileLinksOn();
  const onLinks = showLinks && location.hash.startsWith('#/profile-link');
  const showHome = typeof homeOn === 'function' && homeOn();
  const onHome = showHome && location.hash.startsWith('#/home');
  const showChaiQ = typeof chaiqTestOn === 'function' && chaiqTestOn();
  const onAccess = location.hash.startsWith('#/partners-access');
  const onAdmin = location.hash.startsWith('#/admin') || onAccess;
  const onLand = location.hash.startsWith('#/partner') && !onAccess;
  hdrRight.innerHTML = `${showHome ? `<a href="#/home" class="${onHome ? 'on' : ''}">Home</a>` : ''}<a href="#/" class="${(onAdmin || onLand || onClients || onLinks || onHome) ? '' : 'on'}">Airlines</a>${profile.role === 'admin' ? `<a href="#/partners" class="${onLand ? 'on' : ''}">Partners</a>` : ''}${showClients ? `<a href="#/clients" class="${onClients ? 'on' : ''}">Clients</a>` : ''}${showLinks ? `<a href="#/profile-link" class="${onLinks ? 'on' : ''}">Profile link</a>` : ''}${showChaiQ ? `<a href="#" id="chaiq-test" title="Opens the ChaiQ test site signed in as you, no PIN">ChaiQ test</a>` : ''}${profile.role === 'admin' ? `<a href="#/admin" class="${onAdmin ? 'on' : ''}">Admin</a>` : ''}<span class="who">${esc(profile.full_name || profile.email)}${profile.role === 'admin' ? ' · admin' : ''}</span><span class="avatar" aria-hidden="true">${esc(initials(profile.full_name || profile.email))}</span><button id="out">Sign out</button>`;
  document.getElementById('out').onclick = signOut;
  const cq = document.getElementById('chaiq-test'); if (cq) cq.onclick = openChaiQTest;
  const m = location.hash.match(/^#\/airline\/([a-z0-9\-]+)(\/edit)?/);
  app.className = (onAdmin || onClients || onLinks || onHome || (m && m[2])) ? 'epage' : '';
  try {
    const land = ((onLand || onAccess) && typeof landRoute === 'function') ? landRoute(() => seq === routeSeq) : null;
    const work = land ? land : onHome ? renderHome(() => seq === routeSeq) : onClients ? clientsRoute(() => seq === routeSeq) : onLinks ? renderProfileLink(() => seq === routeSeq) : location.hash.startsWith('#/admin') ? renderAdmin() : m ? renderAirline(m[1], () => seq === routeSeq, !!m[2] && profile.role === 'admin') : renderIndex(() => seq === routeSeq);
    await Promise.race([work, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000))]);
  } catch (e) {
    if (seq !== routeSeq) return;
    app.innerHTML = `<p class="empty">Couldn’t load data (${esc(e.message || e)}). <a href="#" id="retry">Try again</a></p>`;
    document.getElementById('retry').onclick = ev => { ev.preventDefault(); AIRLINES = null; route(); };
  }
}
window.addEventListener('hashchange', route);

(async () => {
  const { data } = await sb.auth.getSession();
  session = data.session;
  // Never await Supabase calls inside this callback (it holds the auth lock); defer instead.
  sb.auth.onAuthStateChange((ev, s) => {
    session = s;
    if (ev === 'SIGNED_OUT') { profile = null; setTimeout(route, 0); }
    else if (ev === 'SIGNED_IN') { profile = null; setTimeout(route, 0); }
  });
  if (location.hash.includes('access_token=')) history.replaceState(null, '', location.pathname + '#/');
  route();
})();
