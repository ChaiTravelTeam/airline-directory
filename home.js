/* Chai Travel Advisors · Home screen (#/home)
   One front door: a tile for each section the person can use, then live panels that pull from other areas.
   Admins only for now; everyone else still lands on Airlines until it is switched on.

   Adding a panel later (for example upcoming travel from ChaiQ) means adding one entry to HOME_PANELS:
   on() decides who sees it, load() returns the panel's inner HTML. Each panel loads on its own, so a slow or
   failing source never holds up the rest of the page. */

const homeOn = () => isAdmin();

function homeTiles() {
  const t = [{ href: '#/', name: 'Airlines', sub: 'Contracts, contacts and desk numbers' }];
  if (isAdmin()) t.push({ href: '#/partners', name: 'Partners', sub: 'Land, cruise and hotel partners' });
  if (typeof clientsOn === 'function' && clientsOn()) t.push({ href: '#/clients', name: 'Clients', sub: 'Profiles and trip requests', badge: 'home-new' });
  if (typeof profileLinksOn === 'function' && profileLinksOn()) t.push({ href: '#/profile-link', name: 'Profile link', sub: 'Send a traveler the profile form' });
  if (typeof chaiqTestOn === 'function' && chaiqTestOn()) t.push({ href: '#', id: 'home-chaiq', name: 'ChaiQ', sub: 'Invoices, bookings and commissions', note: 'Test site' });
  if (isAdmin()) t.push({ href: '#/admin', name: 'Admin', sub: 'People, companies and sections' });
  return t;
}

const HOME_PANELS = [
  { id: 'tasks', title: 'My tasks', on: () => typeof clientsOn === 'function' && clientsOn(), load: homeTasks },
  { id: 'requests', title: 'New trip requests', on: () => typeof clientsOn === 'function' && clientsOn(), load: homeRequests },
  { id: 'travel', title: 'Upcoming travel', on: () => isAdmin(), load: async () =>
    `<p class="hsoon">Coming from ChaiQ: your clients’ trips departing in the next few weeks, read from Trams.</p>` },
];

// Open tasks, soonest first. Ticking one here saves it and reloads just this panel.
async function homeTasks() {
  const tasks = await tkMineLoad();
  return { html: `${tkMineHtml(tasks, 6)}<p class="hfoot"><a href="#/clients/board">Pipeline board</a></p>`, wire: (body, reload) => tkWire(body, tasks, reload) };
}

async function homeRequests() {
  const { data, error } = await sb.from('trip_requests')
    .select('id,client_id,label,status,submitted_at,seen_at,expires_at,clients(given_name,surname,preferred_name)')
    .in('status', ['submitted', 'sent']).order('submitted_at', { ascending: false, nullsFirst: false });
  if (error) throw new Error(error.message);
  const fresh = data.filter(r => cIsNew(r) && r.clients), waiting = data.filter(r => r.status === 'sent' && !cExpired(r)).length;
  const badge = document.getElementById('home-new');
  if (badge && fresh.length) { badge.textContent = `${fresh.length} new`; badge.hidden = false; }
  const list = fresh.slice(0, 5).map(r => `<a class="hrow" href="#/client/${r.client_id}"><span>${C_NEW} <b>${esc(cName(r.clients))}</b>${r.label ? ' · ' + esc(r.label) : ''}</span><span class="muted">${cDay(r.submitted_at)}</span></a>`).join('');
  return `${list || '<p class="muted hnone">Nothing new to read.</p>'}
    <p class="hfoot">${fresh.length > 5 ? `${fresh.length - 5} more · ` : ''}${waiting} ${waiting === 1 ? 'link' : 'links'} waiting on the traveler · <a href="#/clients">All clients</a></p>`;
}

async function renderHome(alive = () => true) {
  if (!homeOn()) { location.hash = '#/'; return; }
  const h = new Date().getHours(), hi = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const first = String(profile.full_name || '').trim().split(/\s+/)[0];
  const panels = HOME_PANELS.filter(p => p.on());
  app.innerHTML = `<div class="home">
    <p class="hkick">${esc(hi)}${first ? ', ' + esc(first) : ''}</p>
    <h2>What would you like to work on?</h2>
    <div class="htiles">${homeTiles().map(t => `<a class="htile" href="${t.href}"${t.id ? ` id="${t.id}"` : ''}>
      <span class="hname">${esc(t.name)}${t.note ? ` <span class="hnote">${esc(t.note)}</span>` : ''}</span>
      <span class="hsub">${esc(t.sub)}</span>${t.badge ? `<span class="hbadge" id="${t.badge}" hidden></span>` : ''}</a>`).join('')}</div>
    ${panels.length ? `<div class="hpanels">${panels.map(p => `<section class="hpanel" data-panel="${p.id}"><h3>${esc(p.title)}</h3><div class="hbody"><p class="muted hnone">Loading…</p></div></section>`).join('')}</div>` : ''}
  </div>`;
  const cq = document.getElementById('home-chaiq'); if (cq) cq.onclick = openChaiQTest;
  window.scrollTo(0, 0);
  // load() returns the panel's HTML, or { html, wire } when the panel has controls of its own.
  const fill = async p => {
    let out;
    try { out = await p.load(); } catch (e) { out = `<p class="muted hnone">Couldn’t load this just now (${esc(e.message || e)}).</p>`; }
    if (!alive()) return;
    const body = app.querySelector(`[data-panel="${p.id}"] .hbody`); if (!body) return;
    body.innerHTML = typeof out === 'string' ? out : out.html;
    if (out.wire) out.wire(body, () => fill(p));
  };
  await Promise.all(panels.map(fill));
}
