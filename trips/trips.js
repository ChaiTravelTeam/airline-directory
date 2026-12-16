/* Chai Travel Advisors · client trip request form
   No sign-in: the token in the link (?t=…) is the key. The page talks only to the trip-request function. */
const API = 'https://ijidkximugxmbxwbvdcs.supabase.co/functions/v1/trip-request';
const app = document.getElementById('app');
const token = (new URLSearchParams(location.search).get('t') || '').trim();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const call = async body => { const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, ...body }) }); return r.json(); };

/* ---------- the leisure questions ---------- */
const PURPOSE = ['Rest and recharge', 'Celebrate something', 'See and explore', 'Adventure', 'Family time', 'Food and wine', 'Culture and history'];
const PACE = ['Relaxed', 'Moderate', 'Active'];
const STOPS = [['one', 'One base'], ['few', 'Two or three stops'], ['many', 'Keep moving'], ['open', 'Not sure yet']];
const LODGING = ['Classic luxury hotel', 'Boutique or design hotel', 'Resort', 'Villa or private home', 'Cruise or yacht', 'Lodge or camp'];
const FLEX = [['fixed', 'Dates are fixed'], ['days', 'A few days either way'], ['weeks', 'Flexible by a week or more'], ['open', 'Wide open']];
const CABIN = ['Economy', 'Premium economy', 'Business', 'First', 'Not sure yet'];
const YNU = [['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure']];

const PROFILE_GROUPS = { sty: 'Travel style', int: 'Interests', htl: 'Hotels' };
const PROFILE_LABELS = { sty_pace: 'Pace', sty_bucket: 'Bucket list', sty_touring: 'Touring', sty_itinerary: 'Itinerary', sty_adventure: 'Adventure level', sty_exclusive: 'Exclusive experiences', sty_destinations: 'Favourite settings', htl_favorites: 'Favourite hotels', htl_outlook: 'Room outlook', htl_features: 'Room features', htl_bathroom: 'Bathroom', htl_location: 'Hotel location', htl_atmosphere: 'Hotel atmosphere' };
const profLabel = k => PROFILE_LABELS[k] || (k.startsWith('int_') ? 'Interests: ' : '') + k.replace(/^[a-z]+_/, '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
const tidy = v => { const s = String(v).trim(); return s === s.toUpperCase() && s.length > 3 ? s.charAt(0) + s.slice(1).toLowerCase() : s; };

const opts = (name, list, type, picked) => `<div class="opts" role="${type === 'radio' ? 'radiogroup' : 'group'}">${list.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; const on = Array.isArray(picked) ? picked.includes(v) : picked === v; return `<label><input type="${type}" name="${name}" value="${esc(v)}" ${on ? 'checked' : ''}>${esc(l)}</label>`; }).join('')}</div>`;
const from = on => on ? '<span class="from">from your profile</span>' : '';
const matchOpt = (list, v) => { if (!v) return ''; const hit = list.map(o => Array.isArray(o) ? o[0] : o).find(x => x.toLowerCase() === String(v).trim().toLowerCase()); return hit || ''; };

function renderForm(d) {
  const def = d.defaults || {}, prof = d.profile || {};
  const saved = (() => { try { return JSON.parse(sessionStorage.getItem('trip:' + token) || 'null') || {}; } catch (_) { return {}; } })();
  const v = (k, fallback = '') => saved[k] ?? fallback;
  const pace0 = matchOpt(PACE, def.pace || prof.sty_pace), paceFrom = !!pace0;
  const stops0 = matchOpt(STOPS, def.stops), lodging0 = Array.isArray(def.lodging) ? def.lodging : [];
  const cabin0 = matchOpt(CABIN, def.cabin), points0 = matchOpt(YNU, def.points);
  const depart0 = def.departure || d.home_airport || '';
  const known = Object.keys(prof).sort((a, b) => Object.keys(PROFILE_GROUPS).indexOf(a.slice(0, 3)) - Object.keys(PROFILE_GROUPS).indexOf(b.slice(0, 3)));
  const adv = d.advisor_first ? esc(d.advisor_first) : 'your advisor';
  let n = 0; const num = () => `<span>${++n}</span>`;

  app.innerHTML = `
  <div class="intro">
    <p class="kicker">${d.label ? esc(d.label) : 'Your next trip'}</p>
    <h1>${d.first_name ? `${esc(d.first_name)}, tell` : 'Tell'} us about the trip you have in mind</h1>
    <p>This takes about five minutes. Answer what you can and skip what you’re not sure of. ${d.advisor_first ? `${adv} will` : 'Your advisor will'} use it to shape ideas that fit you.</p>
    ${d.note ? `<div class="note"><b>A note from ${adv}</b>${esc(d.note)}</div>` : ''}
  </div>
  <form id="f" novalidate>
  <section class="card"><h2>${num()}The basics</h2>
    <div class="row">
      <div class="q" data-req="adults"><label for="adults">Adults travelling</label><input id="adults" name="adults" type="number" inputmode="numeric" min="1" max="40" value="${esc(v('adults'))}"><div class="err">Please tell us how many adults.</div></div>
      <div class="q"><label for="children">Children <span class="hint" style="display:inline">(under 18)</span></label><input id="children" name="children" type="number" inputmode="numeric" min="0" max="40" value="${esc(v('children'))}"></div>
    </div>
    <div class="q"><label for="ages">Children’s ages, and anyone else we should know is coming<span class="hint">For example: twins aged 9, and my mother joins for the first week.</span></label><input id="ages" name="ages" type="text" maxlength="300" value="${esc(v('ages'))}"></div>
    <div class="q" data-req="when"><label for="when">When would you like to travel?<span class="hint">Exact dates or a rough idea, such as “late June, about ten nights”.</span></label><input id="when" name="when" type="text" maxlength="300" value="${esc(v('when'))}"><div class="err">Please give us at least a rough idea of when.</div></div>
    <div class="q"><div class="lbl">How flexible are those dates?</div>${opts('flex', FLEX, 'radio', v('flex'))}</div>
    <div class="q"><label for="departure">Where will you start from?${depart0 && !saved.departure ? from(true) : ''}<span class="hint">City or airport.</span></label><input id="departure" name="departure" type="text" maxlength="120" value="${esc(v('departure', depart0))}"></div>
    <div class="q" data-req="destination"><label for="destination">Where would you like to go?<span class="hint">A place, a few options, or a kind of place.</span></label><input id="destination" name="destination" type="text" maxlength="300" value="${esc(v('destination'))}">
      <label class="check"><input type="checkbox" name="inspire" ${v('inspire') ? 'checked' : ''}><span>I’m open to ideas. Inspire me.</span></label><div class="err">Tell us where, or tick “open to ideas”.</div></div>
    <div class="q"><label for="budget">What budget do you have in mind?<span class="hint">A range is fine. It helps us suggest the right things from the start.</span></label><input id="budget" name="budget" type="text" maxlength="120" placeholder="e.g. $15,000 to $20,000" value="${esc(v('budget'))}"></div>
    <div class="row">
      <div class="q"><div class="lbl">Is that…</div>${opts('budget_basis', [['total', 'For the whole trip'], ['person', 'Per person']], 'radio', v('budget_basis'))}</div>
      <div class="q"><div class="lbl">Does it include flights?</div>${opts('budget_air', YNU, 'radio', v('budget_air'))}</div>
    </div>
  </section>

  <section class="card"><h2>${num()}The feel of the trip</h2>
    <div class="q"><div class="lbl">What is this trip for?<span class="hint">Choose any that fit.</span></div>${opts('purpose', PURPOSE, 'checkbox', v('purpose', []))}</div>
    <div class="q"><div class="lbl">What pace suits you?${paceFrom && !saved.pace ? from(true) : ''}</div>${opts('pace', PACE, 'radio', v('pace', pace0))}</div>
    <div class="q"><div class="lbl">One base or several stops?${stops0 && !saved.stops ? from(true) : ''}</div>${opts('stops', STOPS, 'radio', v('stops', stops0))}</div>
    <div class="q"><div class="lbl">Where do you like to stay?${lodging0.length && !saved.lodging ? from(true) : ''}<span class="hint">Choose any that fit.</span></div>${opts('lodging', LODGING, 'checkbox', v('lodging', lodging0))}</div>
  </section>

  <section class="card"><h2>${num()}What matters most</h2>
    <div class="q"><label for="must">Anything you must do or see?</label><textarea id="must" name="must" maxlength="1500">${esc(v('must'))}</textarea></div>
    <div class="q"><label for="avoid">Anything you’d rather avoid?<span class="hint">Long drives, crowds, early starts, places you’ve already been…</span></label><textarea id="avoid" name="avoid" maxlength="1500">${esc(v('avoid'))}</textarea></div>
    <div class="q"><label for="occasion">Are you celebrating anything?<span class="hint">A birthday, anniversary, graduation, and the date if it falls during the trip.</span></label><input id="occasion" name="occasion" type="text" maxlength="300" value="${esc(v('occasion'))}"></div>
  </section>

  <section class="card"><h2>${num()}Practical details</h2>
    <div class="q"><div class="lbl">Which cabin do you prefer to fly in?${cabin0 && !saved.cabin ? from(true) : ''}</div>${opts('cabin', CABIN, 'radio', v('cabin', cabin0))}</div>
    <div class="q"><div class="lbl">Would you like to use points or miles?${points0 && !saved.points ? from(true) : ''}</div>${opts('points', YNU, 'radio', v('points', points0))}</div>
    <div class="q"><label for="diet">${d.diet_on_file ? 'We have your dietary needs on file. Anything different for this trip, or for others travelling with you?' : 'Any dietary needs or allergies in your party?'}</label><input id="diet" name="diet" type="text" maxlength="400" value="${esc(v('diet'))}"></div>
    <div class="q"><label for="mobility">Any mobility or accessibility needs we should plan around?</label><input id="mobility" name="mobility" type="text" maxlength="400" value="${esc(v('mobility'))}"></div>
    ${d.passport_on_file ? '' : `<div class="q"><div class="lbl">Will every traveller’s passport be valid for six months after you return?</div>${opts('passport', YNU, 'radio', v('passport'))}</div>`}
  </section>

  ${known.length ? `<section class="card"><h2>${num()}What we already know</h2><p class="sub">From your traveller profile. We’ll plan around these unless you tell us otherwise.</p>
    <ul class="known">${known.map(k => `<li><b>${esc(profLabel(k))}</b><span>${esc(tidy(prof[k]))}</span></li>`).join('')}</ul>
    <div class="q"><label for="changes">Anything here that’s different for this trip?</label><textarea id="changes" name="changes" maxlength="1500">${esc(v('changes'))}</textarea></div>
  </section>` : ''}

  <section class="card"><h2>${num()}Anything else</h2>
    <div class="q"><label for="else">Is there anything else that would help us plan this well?</label><textarea id="else" name="else" maxlength="3000">${esc(v('else'))}</textarea></div>
    <div id="formerr" class="formerr" hidden></div>
    <div class="send"><button class="btn" type="submit">Send to ${adv}</button><p>Your answers go only to ${adv} at Chai Travel Advisors. Please don’t include passport or card numbers here.</p></div>
  </section>
  </form>`;

  const f = document.getElementById('f');
  const collect = () => {
    const fd = new FormData(f), a = {};
    for (const k of ['ages', 'when', 'departure', 'destination', 'budget', 'must', 'avoid', 'occasion', 'diet', 'mobility', 'changes', 'else']) { const s = (fd.get(k) || '').toString().trim(); if (s) a[k] = s; }
    for (const k of ['adults', 'children']) { const s = (fd.get(k) || '').toString().trim(); if (s !== '' && Number.isFinite(+s) && +s >= 0) a[k] = Math.min(40, Math.floor(+s)); }
    for (const k of ['flex', 'budget_basis', 'budget_air', 'pace', 'stops', 'cabin', 'points', 'passport']) { const s = fd.get(k); if (s) a[k] = s; }
    for (const k of ['purpose', 'lodging']) { const l = fd.getAll(k); if (l.length) a[k] = l; }
    if (fd.get('inspire')) a.inspire = true;
    return a;
  };
  f.addEventListener('input', () => { try { sessionStorage.setItem('trip:' + token, JSON.stringify(collect())); } catch (_) {} });
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const a = collect(), bad = [];
    const mark = (key, isBad) => { const q = f.querySelector(`[data-req="${key}"]`); q.classList.toggle('bad', isBad); if (isBad) bad.push(q); };
    mark('adults', !(a.adults >= 1)); mark('when', !a.when); mark('destination', !a.destination && !a.inspire);
    const fe = document.getElementById('formerr'); fe.hidden = true;
    if (bad.length) { bad[0].scrollIntoView({ block: 'center' }); const i = bad[0].querySelector('input'); if (i) i.focus({ preventScroll: true }); return; }
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true; const label = btn.textContent; btn.textContent = 'Sending…';
    let res; try { res = await call({ action: 'submit', answers: a }); } catch (_) { res = { state: 'offline' }; }
    if (res.state === 'ok' || res.state === 'submitted') { try { sessionStorage.removeItem('trip:' + token); } catch (_) {} return renderDone(d, res.state === 'submitted'); }
    btn.disabled = false; btn.textContent = label; fe.hidden = false;
    fe.textContent = res.state === 'expired' ? 'This link has expired. Please ask your advisor for a new one.' : res.state === 'not_found' ? 'This link is no longer active. Please ask your advisor for a new one.' : 'We couldn’t send your answers just now. Nothing is lost: please check your connection and try again.';
  });
}

function renderDone(d, already) {
  const adv = d.advisor_first ? esc(d.advisor_first) : 'Your advisor';
  app.innerHTML = `<div class="done"><p class="kicker">${already ? 'Already received' : 'Received'}</p><h1>Thank you${d.first_name ? `, ${esc(d.first_name)}` : ''}</h1>
    <p>${already ? 'We already have your answers for this trip.' : 'Your answers are on their way.'} ${adv} will be in touch with ideas. If you think of anything else in the meantime, just reply to their email.</p></div>`;
  window.scrollTo(0, 0);
}
const renderMsg = (title, text) => { app.innerHTML = `<div class="done"><h1>${esc(title)}</h1><p>${esc(text)}</p></div>`; };

(async () => {
  if (!/^[0-9a-f]{64}$/.test(token)) return renderMsg('This link isn’t complete', 'Please open the link exactly as your advisor sent it, or ask them to send it again.');
  let d; try { d = await call({ action: 'open' }); } catch (_) { return renderMsg('We couldn’t load your form', 'Please check your connection and reload the page.'); }
  if (d.state === 'open') return renderForm(d);
  if (d.state === 'submitted') return renderDone(d, true);
  if (d.state === 'expired') return renderMsg('This link has expired', 'Please ask your advisor for a new one.');
  if (d.state === 'not_found') return renderMsg('This link is no longer active', 'Please ask your advisor to send you a new one.');
  renderMsg('We couldn’t load your form', 'Please try again in a few minutes.');
})();
