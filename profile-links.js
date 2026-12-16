/* Chai Travel Advisors · Profile links and the ChaiQ hand-off
   Profile links: the advisor's traveler-profile link builder, moved here from profiles.chaitravel.com so it sits behind
   the sign-in. Shown to admins and to people whose company has the "profiles" section.
   The traveler's form itself stays public at profiles.chaitravel.com; this page only builds the link. */

// Where the traveler's form lives. Change this one line if the form moves.
const PL_FORM = 'https://profiles.chaitravel.com/chai-traveler-profile-form.html';
const PL_PCCS = ['2AHK', '1AKL', '2APK', 'WG0L', 'DX0M', '7AYL'];
// Agency profiles an advisor can pick, per PCC. Names must match Sabre exactly. A PCC with no list falls back to a typed name.
const PL_AGY = {
  '2AHK': ['AGY2AHK', 'AGY2AHK ADRIANA', 'AGYET'],
  '2APK': ['AGY2APK'],
  'WG0L': ['AGYWG0L CATHY', 'AGYWG0L ERIN'],
  '1AKL': ['AGY1AKL'],
  'DX0M': ['AGYET'],
  '7AYL': ['AGY7AYL', 'AGYCOTOUR', 'AGYEVILPANDA', 'AGYGTB', 'AGYGTN', 'AGYITC', 'AGYMARTA', 'AGYPTS', 'AGYROBIN', 'AGYTRAVIERGE', 'AGYTTO'],
};
// Preselected when a PCC is chosen and the agent has no agency profile of their own on file.
const PL_AGY_DEFAULT = { '2AHK': 'AGY2AHK' };

const toolOn = m => isAdmin() || (MYMODS || []).includes(m);
const profileLinksOn = () => toolOn('profiles');

function plBuild(v) {
  const p = new URLSearchParams();
  const put = (k, x) => { x = String(x || '').trim(); if (x) p.set(k, x); };
  put('pcc', v.pcc); put('agy', v.agy); put(v.crpType === 'grp' ? 'grp' : 'crp', v.crp); put('adv', String(v.code || '').toUpperCase()); put('name', v.name);
  const ext = (v.extL ? 'l' : '') + (v.extC ? 'c' : ''); put('ext', ext);
  return { url: PL_FORM + '?' + p.toString(), ext };
}
function plMail(v, url, ext) {
  const mins = ext ? (ext.length > 1 ? 'twenty' : 'fifteen') : 'eight';
  return 'mailto:' + encodeURIComponent(v.email || '') + '?subject=' + encodeURIComponent('Your traveler profile for Chai Travel Advisors') + '&body=' +
    encodeURIComponent(`Hello,\n\nPlease complete your traveler profile here so we have everything we need for your bookings:\n\n${url}\n\nIt takes about ${mins} minutes. Thank you.\n\n${v.name || ''}\nChai Travel Advisors`);
}

async function renderProfileLink(alive = () => true) {
  if (!profileLinksOn()) { app.innerHTML = '<p class="empty">This section isn’t available on your account.</p>'; return; }
  const { data, error } = await sb.rpc('my_agent');
  if (!alive()) return;
  if (error) throw error;
  const mine = data || [], admin = isAdmin();
  const first = String(profile.full_name || '').trim().split(/\s+/)[0] || '';
  if (!mine.length && !admin) {
    app.innerHTML = `<a class="back" href="#/">← All airlines</a><div class="ahead"><h2>Profile link</h2></div>
      <div class="notice" style="margin:32px 0"><h3 style="margin-top:0">Your advisor code isn’t set up yet</h3><p>Links carry your two-character advisor code so the traveler’s profile comes to you. Ask an admin to add your code, then come back to this page.</p></div>`;
    return;
  }
  // What an admin has set for this person is fixed here: advisors don't get the full lists to pick from. Admins always do.
  const lockedFor = code => { const d = defFor(code); return { pcc: !admin && d.default_pcc ? d.default_pcc : '', agy: !admin && d.default_pcc && d.agency_profile ? d.agency_profile : '' }; };
  const defFor = code => mine.find(m => m.advisor_code === String(code || '').toUpperCase()) || {};
  const codeFld = admin
    ? `<input type="text" id="pl-code" maxlength="2" autocomplete="off" value="${esc(mine[0]?.advisor_code || '')}" style="text-transform:uppercase">`
    : mine.length > 1 ? `<select id="pl-code">${mine.map(m => `<option>${esc(m.advisor_code)}</option>`).join('')}</select>`
      : `<input type="text" id="pl-code" value="${esc(mine[0].advisor_code)}" readonly>`;
  app.innerHTML = `<a class="back" href="#/">← All airlines</a>
  <div class="ahead"><h2>Profile link</h2><span class="src">A private link for a new traveler to fill in their profile</span></div>
  <div class="plform">
  <section class="s"><h3>Your details</h3>
    <p class="muted">These ride along in the link, so the traveler never sees them and nothing has to be typed later.</p>
    <div class="plgrid">
      <label class="fld"><span>Your first name <small>shown to the traveler</small></span><input type="text" id="pl-name" value="${esc(first)}"></label>
      <label class="fld"><span>Advisor code <small>${admin ? 'two-character agent ID' : 'from your sign-in'}</small></span>${codeFld}</label>
      <label class="fld"><span>PCC <small id="pl-pcc-hint"></small></span><select id="pl-pcc"><option value="">Choose a PCC</option>${PL_PCCS.map(p => `<option>${p}</option>`).join('')}</select><input type="text" id="pl-pcc-fixed" readonly hidden></label>
      <label class="fld"><span>Agency profile <small id="pl-agy-hint">optional</small></span><select id="pl-agy"></select><input type="text" id="pl-agy-text" hidden></label>
    </div>
  </section>
  <section class="s"><h3>This traveler</h3>
    <div class="plgrid">
      <label class="fld"><span>Corporate or group profile <small>optional, exactly as it reads in Sabre</small></span><input type="text" id="pl-crp"></label>
      <label class="fld"><span>Type</span><select id="pl-crpt"><option value="crp">Corporate (CRP)</option><option value="grp">Group (GRP)</option></select></label>
      <label class="fld"><span>Traveler’s email <small>optional, for the email button</small></span><input type="email" id="pl-email"></label>
    </div>
    <h4>Extended preferences <small>optional · adds five to ten minutes · every question in them is optional</small></h4>
    <label class="fld chk"><input type="checkbox" id="pl-extl"><span>Ask about interests, hotel and dining preferences, travel style and personal touches</span></label>
    <label class="fld chk"><input type="checkbox" id="pl-extc"><span>Ask about business travel preferences</span></label>
    <p class="plgo"><button class="btn2 mini primary" id="pl-make">Make the link</button></p>
  </section>
  <section class="s plout" id="pl-out" hidden><h3>Link for the traveler</h3>
    <p class="muted">Send this to the traveler. It needs no sign-in.</p>
    <label class="fld"><span class="sr">Profile link</span><textarea id="pl-link" readonly rows="3"></textarea></label>
    <div class="modal-actions" style="justify-content:flex-start"><button type="button" class="btn2 mini primary" id="pl-copy">Copy link</button><a class="btn2 clinkbtn" id="pl-mail" href="#">Open an email</a></div>
  </section>
  </div>`;
  const $ = id => document.getElementById(id);
  const pccNow = () => $('pl-pcc-fixed').hidden ? $('pl-pcc').value : $('pl-pcc-fixed').value;
  const agyNow = () => $('pl-agy').hidden ? $('pl-agy-text').value : $('pl-agy').value;
  // agency profile choices follow the PCC; the agent's own profile on file is preselected when it fits
  const syncAgy = () => {
    const pcc = pccNow(), list = PL_AGY[pcc], sel = $('pl-agy'), txt = $('pl-agy-text'), own = defFor($('pl-code').value), lock = lockedFor($('pl-code').value);
    const ownAgy = own.default_pcc === pcc ? (own.agency_profile || '') : '';
    txt.readOnly = false;
    if (lock.agy) { sel.hidden = true; txt.hidden = false; txt.value = lock.agy; txt.readOnly = true; $('pl-agy-hint').textContent = 'set by your admin'; return; }
    if (!pcc) { sel.hidden = false; txt.hidden = true; sel.innerHTML = '<option value="">Choose a PCC first</option>'; sel.disabled = true; $('pl-agy-hint').textContent = 'optional'; return; }
    sel.disabled = false;
    if (!list) { sel.hidden = true; txt.hidden = false; txt.value = ownAgy; $('pl-agy-hint').textContent = 'optional, type the exact profile name in Sabre'; return; }
    const opts = ownAgy && !list.includes(ownAgy) ? [ownAgy, ...list] : list;
    sel.hidden = false; txt.hidden = true; $('pl-agy-hint').textContent = 'optional';
    sel.innerHTML = '<option value="">None</option>' + opts.map(a => `<option>${esc(a)}</option>`).join('');
    sel.value = ownAgy || PL_AGY_DEFAULT[pcc] || (list.length === 1 ? list[0] : '');
  };
  const applyDefaults = () => {
    const d = defFor($('pl-code').value), lock = lockedFor($('pl-code').value);
    $('pl-pcc').hidden = !!lock.pcc; $('pl-pcc-fixed').hidden = !lock.pcc; $('pl-pcc-fixed').value = lock.pcc; $('pl-pcc-hint').textContent = lock.pcc ? 'set by your admin' : '';
    if (!lock.pcc) $('pl-pcc').value = d.default_pcc && PL_PCCS.includes(d.default_pcc) ? d.default_pcc : '';
    syncAgy();
  };
  $('pl-pcc').onchange = syncAgy;
  $('pl-code').onchange = applyDefaults;
  applyDefaults();
  // a link already on screen no longer matches once any answer changes, so take it down
  const form = app.querySelector('.plform');
  ['input', 'change'].forEach(ev => form.addEventListener(ev, e => { if (e.target.id !== 'pl-link') $('pl-out').hidden = true; }));
  $('pl-make').onclick = () => {
    const code = $('pl-code').value.trim().toUpperCase();
    if (!/^[A-Z0-9]{2}$/.test(code)) { toast('Enter the two-character advisor code', true); $('pl-code').focus(); return; }
    if (!pccNow()) { toast('Choose a PCC', true); $('pl-pcc').focus(); return; }
    const v = { name: $('pl-name').value, code, pcc: pccNow(), agy: agyNow(), crp: $('pl-crp').value, crpType: $('pl-crpt').value, email: $('pl-email').value.trim(), extL: $('pl-extl').checked, extC: $('pl-extc').checked };
    const { url, ext } = plBuild(v);
    $('pl-link').value = url; $('pl-mail').href = plMail(v, url, ext); $('pl-out').hidden = false; $('pl-out').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); $('pl-copy').focus();
  };
  $('pl-link').onfocus = () => $('pl-link').select();
  $('pl-copy').onclick = async () => { try { await navigator.clipboard.writeText($('pl-link').value); toast('Link copied'); } catch (_) { $('pl-link').focus(); $('pl-link').select(); toast('Press Ctrl+C or ⌘C to copy', true); } };
}

/* ---------- ChaiQ hand-off ----------
   ChaiQ stays on its own server (it reads Trams). Opening it from here passes this sign-in along, so ChaiQ can sign the
   person in as their agent code without a PIN. Test site only for now, and admins only. The token rides in the part of
   the address after #, which browsers never send to a server; ChaiQ reads it once and removes it. */
const CHAIQ_TEST_URL = 'https://chaiq.chaitravel.com/test/';
const chaiqTestOn = () => toolOn('chaiq');
async function openChaiQTest(ev) {
  if (ev) ev.preventDefault();
  const win = window.open('', '_blank');            // opened before the wait so the browser doesn't block it
  const { data, error } = await sb.auth.refreshSession();
  const token = data?.session?.access_token;
  if (error || !token) { if (win) win.close(); return toast('Couldn’t confirm your sign-in. Sign out and back in, then try again.', true); }
  const url = CHAIQ_TEST_URL + '#portal_token=' + encodeURIComponent(token);
  if (win) win.location.replace(url); else location.href = url;
}
