/* Chai Travel Advisors · Companies, sections people see, Excel import · admins only
   Shown on the Admin page (renderAdmin in edit.js) since v44; #/partners-access now forwards there. Uses modalForm/toast from edit.js. */
// Labels only: the keys on the left are what the database stores, so they never change.
// 'accounting' is ChaiQ itself; 'chaiq' is early access to the ChaiQ test site through the portal sign-in.
const ACC_MODULES = [['air', 'Air'], ['land', 'Partners'], ['hr', 'HR'], ['accounting', 'ChaiQ'], ['clients', 'Clients'], ['profiles', 'Profile link'], ['chaiq', 'ChaiQ test (portal sign-in)']];
const accMods = a => (a || []).map(m => (ACC_MODULES.find(x => x[0] === m) || [m, m])[1]).join(', ') || '—';
const accParseMods = s => String(s || '').toLowerCase().split(/[,;\s]+/).filter(m => ACC_MODULES.some(x => x[0] === m));
function accLoadXlsx() {
  return window.XLSX ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'; s.onload = res; s.onerror = () => rej(new Error('Could not load the Excel reader')); document.head.appendChild(s); });
}
const ACC_COLS = {
  email: ['email', 'e-mail', 'email address', 'mail', 'user principal name', 'userprincipalname', 'upn', 'username'],
  name: ['name', 'full name', 'display name', 'displayname'],
  role: ['role'], company: ['company', 'company name', 'companyname', 'agency'], iata: ['iata', 'iata number', 'iata #'],
  type: ['type', 'advisor type']
};
function accRows(grid) {           // grid: array of arrays; first row with an email-like header is the header
  if (!grid.length) return [];
  const norm = s => String(s ?? '').trim().toLowerCase();
  let hi = grid.findIndex(r => r.some(c => ACC_COLS.email.includes(norm(c))));
  let map = {};
  if (hi >= 0) { grid[hi].forEach((c, i) => { for (const k in ACC_COLS) if (ACC_COLS[k].includes(norm(c)) && map[k] === undefined) map[k] = i; }); }
  else { hi = -1; map = { email: 0, name: 1, role: 2, company: 3, iata: 4 }; }   // no header: email, name, role, company, IATA
  return grid.slice(hi + 1).map(r => { const o = {}; for (const k in map) o[k] = String(r[map[k]] ?? '').trim(); return o; }).filter(o => o.email || o.name);
}

// sections a person ends up seeing: admins all; otherwise company defaults + extras − hidden
const accEff = (u, a, co) => { if (u.role === 'admin') return ACC_MODULES.map(m => m[0]); if (!a) return ['air']; const base = (co && co.default_modules) || ['air']; return [...new Set([...base, ...(a.extra_modules || [])])].filter(m => !(a.removed_modules || []).includes(m)); };
const accCompaniesHtml = (companies, access) => `<section class="s"><h3>Companies <button class="mini" id="co-add">+ Add company</button></h3>
  <p class="muted" style="font-size:14px">A company sets which sections its people see by default. A person can be given more (or less) than their company in Edit person. People with no company see Air only. Partners is still hidden from non-admins until partners are published.</p>
  ${companies.map(c => `<div class="erow"><div class="etext">${c.logo_path ? `<img class="colog" src="${logoUrl(c.logo_path)}" alt="">` : ''}<b>${esc(c.name)}</b>${c.iata ? ' · IATA ' + esc(c.iata) : ' · <span class="muted">no IATA</span>'} · sees ${esc(accMods(c.default_modules))}${c.slug ? ` · <a href="/${esc(c.slug)}/" target="_blank" rel="noopener">${esc(location.host)}/${esc(c.slug)}</a>` : ''} · <a href="#" data-show-co="${c.id}">${access.filter(a => a.company_id === c.id).length} people</a></div><div class="eact"><button class="mini" data-co="${c.id}">Edit</button></div></div>`).join('')}</section>`;
function accWire({ companies, access, allow, again }) {
  const accBy = Object.fromEntries(access.map(a => [a.email, a])), coBy = Object.fromEntries(companies.map(c => [c.id, c]));
  const coFields = [{ key: 'name', label: 'Company name' }, { key: 'iata', label: 'IATA number' }, { key: 'slug', label: 'Web address', hint: `their own sign-in page at ${location.host}/<this>/ showing their name and logo. Lower case letters, numbers and dashes; leave blank for none` }, { key: 'default_modules', label: 'Sections this company sees', type: 'checks', options: ACC_MODULES, hint: 'none ticked = Air only' }, { key: 'logo', label: 'Logo', type: 'file', accept: 'image/png,image/jpeg,image/svg+xml,image/webp', hint: 'shown top left for this company’s people instead of the Chai logo. PNG or SVG with a clear background works best, under 1 MB' }, { key: 'logo_clear', label: 'Remove the logo (back to the Chai logo)', type: 'checkbox' }, { key: 'notes', label: 'Notes' }];
  const coSave = async (v, id) => {
    if (!v || !v.name) return;
    const slug = String(v.slug || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '');
    if (slug && !/^[a-z0-9][a-z0-9-]{1,30}$/.test(slug)) return toast('Web address: use 2 to 31 lower case letters, numbers or dashes.', true);
    const row = { name: v.name, iata: v.iata, notes: v.notes, slug: slug || null, default_modules: accParseMods(v.default_modules).length ? accParseMods(v.default_modules) : ['air'] };
    if (v.logo) {
      if (v.logo.size > 1048576) return toast('Logo not saved: the file is over 1 MB', true);
      const path = `company/${Date.now()}-${v.logo.name.replace(/[^A-Za-z0-9._-]+/g, '_')}`;
      const { error } = await sb.storage.from('logos').upload(path, v.logo, { contentType: v.logo.type || 'image/png' });
      if (error) return toast('Logo not saved: ' + error.message, true);
      row.logo_path = path;
    } else if (v.logo_clear) row.logo_path = null;
    const { error } = id ? await sb.from('companies').update(row).eq('id', id) : await sb.from('companies').insert(row);
    if (error) return toast(error.message, true);
    toast('Saved'); if (typeof loadBrand === 'function') loadBrand(true); again();
  };
  document.getElementById('co-add').onclick = async () => coSave(await modalForm('Add company', coFields, { default_modules: 'air' }));
  document.querySelectorAll('[data-co]').forEach(b => b.onclick = async () => { const c = coBy[b.dataset.co]; coSave(await modalForm('Edit company', coFields, { ...c, default_modules: c.default_modules.join(', ') }), c.id); });
  document.getElementById('tpl').onclick = () => { const csv = 'Email,Name,Role,Company,IATA\njane@example.com,Jane Doe,user,' + (companies[0]?.name || 'Chai Travel') + ',\n'; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'people-import-template.csv'; a.click(); };
  const fi = document.getElementById('impf');
  document.getElementById('imp').onclick = () => fi.click();
  fi.onchange = async () => {
    const f = fi.files[0]; fi.value = ''; if (!f) return;
    let rows;
    try { await accLoadXlsx(); const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }); rows = accRows(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false })); }
    catch (e) { return toast('Could not read that file: ' + (e.message || e), true); }
    const allowBy = Object.fromEntries(allow.map(u => [u.email, u])), coName = Object.fromEntries(companies.map(c => [c.name.trim().toLowerCase(), c]));
    const seen = new Set(), add = [], upd = [], skip = [], unknownCo = new Set(), aRows = [], uRows = [];
    for (const r of rows) {
      const email = r.email.toLowerCase();
      if (!/^[^@\s,]+@[^@\s,]+\.[^@\s,]+$/.test(email)) { skip.push(`${r.email || r.name || '(blank)'} — not an email address`); continue; }
      if (seen.has(email)) { skip.push(`${email} — duplicate row`); continue; } seen.add(email);
      const cur = allowBy[email], roleIn = (r.role || '').toLowerCase(), role = ['admin', 'user'].includes(roleIn) ? roleIn : (cur?.role || 'user');
      const typeIn = (r.type || '').toLowerCase(), type = ['ic', 'house', 'staff'].includes(typeIn) ? typeIn : (cur?.advisor_type || 'ic');
      if (email === profile.email && role !== 'admin') { skip.push(`${email} — would remove your own admin role`); continue; }
      aRows.push({ email, full_name: r.name || cur?.full_name || null, role, advisor_type: type, is_active: cur ? cur.is_active : true, added_by: cur?.added_by || profile.email });
      (cur ? upd : add).push(email);
      const co = r.company ? coName[r.company.trim().toLowerCase()] : null;
      if (r.company && !co) unknownCo.add(r.company);
      if (co || r.iata) uRows.push({ email, company_id: co ? co.id : (accBy[email]?.company_id || null), iata: r.iata || accBy[email]?.iata || null, extra_modules: accBy[email]?.extra_modules || [], removed_modules: accBy[email]?.removed_modules || [], updated_at: new Date().toISOString() });
    }
    const summary = [`File: ${f.name}`, `${add.length} new people will be added`, `${upd.length} existing people will be updated`, `${uRows.length} will get a company / IATA`, `${skip.length} rows skipped`,
      ...(unknownCo.size ? ['', 'Companies not found (those people are imported WITHOUT a company — add the company first, then re-import):', ...[...unknownCo].map(c => '  • ' + c)] : []),
      ...(skip.length ? ['', 'Skipped:', ...skip.slice(0, 40).map(s => '  • ' + s), ...(skip.length > 40 ? [`  …and ${skip.length - 40} more`] : [])] : [])].join('\n');
    if (!aRows.length) { await modalForm('Nothing to import', [{ key: 's', label: 'Result', type: 'textarea', rows: 10 }], { s: summary }, 'Close'); return; }
    const ok = await modalForm('Review import', [{ key: 's', label: 'Nothing is saved until you press Import', type: 'textarea', rows: 14 }], { s: summary }, 'Import');
    if (!ok) return;
    for (let i = 0; i < aRows.length; i += 200) { const { error } = await sb.from('allowlist').upsert(aRows.slice(i, i + 200), { onConflict: 'email' }); if (error) return toast('Import stopped: ' + error.message, true); }
    for (let i = 0; i < uRows.length; i += 200) { const { error } = await sb.from('user_access').upsert(uRows.slice(i, i + 200), { onConflict: 'email' }); if (error) return toast('People saved, but company step failed: ' + error.message, true); }
    toast(`Imported ${add.length} new, ${upd.length} updated`); again();
  };
}
function renderAccess() { location.replace('#/admin'); }   // old links and bookmarks
