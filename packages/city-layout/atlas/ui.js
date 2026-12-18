import {
  openAtlas, replayAtlas, currentPractice, compatibleTargets, sharedTargets, scopes, limits, goals, readPublicCheck
} from './src/game.js';

import { impactLabel, spectatorBrief } from './src/summary.js';

const $ = id => document.getElementById(id);
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`;
const tag = scope => `<span class="tag ${scope}">${icon(scope)}${scopes[scope].title}</span>`;
const site = id => `<svg class="site" aria-hidden="true" viewBox="0 0 160 150"><use href="#site-${id}"/></svg>`;
const ruleNames = (scope, rules) => scopes[scope].rules.filter(([id]) => rules.includes(id)).map(r => r[1]).join(' · ');
const go = (action, label, className = 'primary', data = '') =>
  `<button type="button" class="${className}" data-action="${action}" data-key="${data}">${label}</button>`;
const leave = () => go('return', '← Atlas', 'line');
const heading = (title, id = 'focus') => `<h2 id="${id}" tabindex="-1">${title}</h2>`;
const proof = state => state.reports.filter(r => r.kind === 'transfer' && r.accepted);
const plural = (n, label) => n + ' ' + label + (n === 1 ? '' : 's');
const completed = state => new Set(proof(state).map(r => r.scope));
const district = (s, id = s.selected) => s.districts.find(d => d.id === id);
const report = (s, id = s.selected) => s.reports.find(r => r.district === id);
const plan = s => s.plans.find(p => p.district === s.selected);
const baseline = d => ruleNames(d.scope, scopes[d.scope].baseline);
const title = d => `<div class="title-line">${leave()}${tag(d.scope)}</div>`;
const announce = message => { $('status').textContent = message; };

let session;

function routeArt(state) {
  const points = new Map(state.districts.map(d => [d.id, [d.x * 900 / state.width, d.y * 560 / state.height]]));
  const tracks = state.rails.map(r => {
    const [x, y] = points.get(r.from), [a, b] = points.get(r.to);
    const side = x > 450 ? 1 : -1;
    const shape = y === b
      ? `M${x} ${y}L${(2*x+a)/3} ${y}L${(x+a)/2} ${y+21}L${(x+2*a)/3} ${y}H${a}`
      : `M${x} ${y}h${side*70}q${side*40} 0 ${side*40} 40V${b-40}q0 40 ${-side*40} 40H${a}`;
    return `<path class="track-base" d="${shape}"/><path class="track" d="${shape}"/><path class="ties" d="${shape}"/>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 900 560" preserveAspectRatio="none" aria-hidden="true">
    <rect width="900" height="560" fill="#102c3c"/>
    <g class="shore">
      <path d="M0 0H573L445 93l-39 79-109 34-104 93-53 40L0 357Z"/>
      <path d="M900 16 706 55l-75 67-116 26-50 80-162 45-50 61-146 70-22 68-85 66v22h900z"/>
    </g>
    <g class="contour">
      <path d="M-2 342l143-21 39-35 107-97 104-34 39-75L548-9M-2 326l138-21 37-35 105-96 97-32 39-71 111-78"/>
      <path d="M911 33 716 72l-78 69-115 25-43 79-171 46-46 61-140 65-23 66L-5 560M921 52 722 88l-78 68-111 25-40 79-175 46-44 62-138 62-20 63L20 563"/>
      <path d="M292 556l84-72 48 1 47-45 83-8 54-82 44-13 26-40 77 3 40-37 121-17M308 562l76-62 49 2 43-46 82-9 62-84 44-12 26-38 77 4 37-37 112-15"/>
      <path d="M730 560l-8-29 53-54 88 21 48-47M749 569l-8-34 40-41 87 21 48-44M0 44h103l55-48M-5 68h135l62-65"/>
    </g>
    <rect width="900" height="560" fill="url(#grid)"/>
    <path class="channel" d="M-20 435C279 404 162 263 391 240S498 66 687-16"/>
    <g class="tracks">${tracks}</g>
    <g transform="translate(450 281)" class="compass">
      <circle r="35"/><circle r="28"/><path d="M0-43V43M-43 0H43M-21-21 21 21M21-21-21 21"/>
      <path d="M0-25 8 6 0 1-8 6z" fill="#c8dedf"/><path d="M0 25 8-6 0-1-8-6z" fill="#628b99"/>
    </g>
  </svg>`;
}

function suggestion(s) {
  const done = completed(s);
  for (const shared of s.proposals) {
    const [id] = sharedTargets(s, shared.id);
    if (id && !s.reports.some(r => r.blueprint === shared.id)) return { d: district(s, id), shared };
  }
  const ordered = [...s.blueprints].sort((a, b) => +done.has(a.scope) - +done.has(b.scope));
  for (const blueprint of ordered) {
    const [id] = compatibleTargets(s, blueprint.id);
    if (id && !done.has(blueprint.scope)) return { d: district(s, id), blueprint };
  }
  const open = s.districts.filter(d => !report(s, d.id));
  const d = open.find(d => !done.has(d.scope)) ?? open[0];
  return { d };
}

function chart(s, suggested) {
  const focus = s.selected ?? suggested?.id;
  const sites = [...s.districts].sort((a, b) => a.row - b.row || a.column - b.column).map(d => {
    const result = report(s, d.id);
    const compatible = s.blueprints.some(bp => compatibleTargets(s, bp.id).includes(d.id));
    const shared = s.proposals.some(p => sharedTargets(s, p.id).includes(d.id));
    const mark = result ? (result.accepted ? (result.kind === 'transfer' ? 'Proved' : 'Earned') : 'Declined')
      : shared ? 'Phantom' : compatible ? 'Reuse' : s.enrolled.includes(d.project) ? 'My repo' : '';
    const channel = result && (result.channel === 'my-factory' ? 'My factory' : 'Phantom rehearsal');
    const label = [d.name, scopes[d.scope].title, mark, channel].filter(Boolean).join(', ');
    return `<button class="district ${d.scope} ${focus === d.id ? 'highlight' : ''}"
      data-column="${d.column}" data-row="${d.row}" data-action="visit" data-key="${d.id}" aria-label="${label}" aria-pressed="${s.selected === d.id}">
      ${mark ? `<span class="flag ${result && !result.accepted ? 'declined' : ''}">${mark}</span>` : ''}
      ${site(d.id)}<span class="pin">${icon(d.scope)}<span>${d.name}</span></span></button>`;
  }).join('');
  return `<section class="map panel" aria-label="District map">
    <div class="terrain">${routeArt(s)}<div class="districts">${sites}</div></div>
    <div class="legend">${tag('revision')}${tag('presence')}<span class="line-key">Dependency rail</span></div>
    <details class="links"><summary>Text routes and source IDs</summary>
      <ul>${s.rails.map(r => `<li>${district(s,r.from).name} → ${district(s,r.to).name} <code>${r.evidenceId}</code></li>`).join('')}</ul>
      <p>Five synthetic links, listed upstream to downstream. Travel is unrestricted.</p>
    </details>
  </section>`;
}

function moveCard(s, next) {
  const { d, blueprint, shared } = next;
  if (shared) return `<div class="kicker">Phantom rehearsal · Ready</div>${heading('Test the reviewed copy')}
    ${tag(d.scope)}
    <p>The fictional Phantom workshop reviewed the copy. A second local implementation reproduced every decision.</p>
    <div class="note">A district marked <strong>Phantom</strong> can try it without joining your factory. Nothing is applied automatically.</div>
    ${go('visit', 'Visit ' + d.name + ' →', 'primary', d.id)}`;
  const done = completed(s).size;
  if (done === 2 || !d) return `<div class="kicker">Journey report</div>
    ${heading(done === 2 ? 'Both patterns proved' : 'Reviews complete')}
    <p>${plural(proof(s).length, 'successful transfer')} across ${s.reports.length} district reviews. Your choices and results are in the journey log.</p>
    ${go('log', 'Read journey log →')}`;
  if (blueprint) return `<div class="kicker">Next stop · Reuse</div>${heading('Prove it elsewhere')}
    ${tag(d.scope)}<p>You earned a private blueprint at <strong>${district(s, blueprint.district).name}</strong>.
    Try it unchanged against ${d.name}’s eight unseen cases.</p>
    <div class="note">Enroll a sample marked <strong>Reuse</strong> and use the blueprint before any trial. Leave another sample unenrolled to try a Phantom copy later.</div>
    ${go('visit', 'Visit ' + d.name + ' →', 'primary', d.id)}
    ${go('workshop', 'Optional Phantom proposal', 'line')}`;
  const picked = s.reports.length > 0;
  return `<div class="kicker">${picked ? 'Next assignment' : 'Field guide'}</div>
    ${heading(picked ? (done ? 'Try the other pattern' : 'Take another route') : 'Build your factory')}
    <ol class="steps">
      <li><strong>Choose a goal</strong><span>Avoid repeat inspections or shorten retry waits.</span></li>
      <li><strong>Enroll a sample repository</strong><span>Try up to three designs. Keep every mandatory check.</span></li>
      <li><strong>Choose where it helps</strong><span>Reuse a blueprint in your factory, or offer a copy for a fictional Phantom review.</span></li>
    </ol>
    ${go('visit', 'Visit ' + d.name + ' →', 'primary', d.id)}
    <p class="fine">Nothing leaves this local rehearsal.</p>`;
}

function dossier(s, d) {
  const r = d.record, local = s.enrolled.includes(d.project);
  const shared = s.proposals.find(p => sharedTargets(s, p.id).includes(d.id));
  const closed = report(s);
  return `${title(d)}${heading(d.name)}
    <div><h3>${goals[d.scope].title}</h3><p class="lead">${d.lead}</p></div>
    <div class="record">
      <span class="verified">✓ Synthetic fixture · SHA-256 matched</span>
      <dl><div><dt>Sample repo</dt><dd>${d.project}</dd></div>
      <div><dt>Record</dt><dd>${r.evidenceId}</dd></div>
      <div><dt>Target</dt><dd>${d.revision}</dd></div>
      <div><dt>${r.name}</dt><dd>${r.status}</dd></div></dl>
      <details><summary>Verify provenance</summary><p>${s.provenance.sourceId} · ${s.provenance.version}</p>
        <code>${s.provenance.digest}</code><p>Matched the embedded synthetic catalog. This verifies local consistency only.</p></details>
    </div>
    ${closed ? go('inspect', 'View district result →') : local ? go('inspect', 'Choose rehearsal →')
      : `${shared ? go('inspect', 'Try the reviewed Phantom copy →') : ''}
        ${go('join-local', 'Enroll sample in my factory →', shared ? 'line' : 'primary', d.project)}
        <p class="fine">Enrollment keeps this sample on your private route for this journey. No repository access is requested.</p>`}`;
}

function brief(s, d) {
  const spec = scopes[d.scope], previous = plan(s);
  if (!s.enrolled.includes(d.project)) {
    const shared = s.proposals.find(p => sharedTargets(s, p.id).includes(d.id));
    return `${title(d)}${heading(d.name)}
      <p>${spec.brief}</p>
      ${shared ? `<div class="transfer"><div class="kicker">Fictional Phantom review</div>
        <strong>${ruleNames(d.scope, shared.copy.rules)}</strong>
        <p>Use the independently replayed rules on eight unseen cases. This spends the district’s only review without enrolling the sample.</p>
        ${go('reuse-phantom', 'Test Phantom copy →', 'primary', shared.id)}</div>` : ''}
      ${go('enroll', 'Enroll sample in my factory', 'line', d.project)}`;
  }
  const compatible = s.blueprints.find(bp => compatibleTargets(s, bp.id).includes(d.id));
  const variants = spec.variants.filter(([id]) => !previous || id === previous.variant).map(([id, name, desc]) =>
    go('start', `<strong>${previous ? 'Resume ' : ''}${name} →</strong><span>${desc}</span>`, 'option', id)).join('');
  return `${title(d)}${heading(d.name)}<p>${spec.brief}</p>
    ${compatible ? `<div class="transfer">
      <div class="kicker">Private · From ${district(s, compatible.district).name}</div>
      <p>Use the same rules on eight new cases. This spends this district’s only blind review.</p>
      ${go('reuse', 'Reuse ' + spec.title + ' →', 'primary', compatible.id)}
    </div><p class="fine">A local trial here would end transfer eligibility.</p>` : ''}
    <h3>${previous ? 'Your rehearsal' : 'Choose a practice deck'}</h3>
    <div class="options">${variants}</div>
    <p class="fine">${limits.trials - (previous?.trials.length ?? 0)} trials left · One final review per district</p>`;
}

function atlas(s) {
  const next = suggestion(s), d = district(s);
  const saved = scope => s.reports.filter(r => r.scope === scope).reduce((n, r) => n + r.impact.saved, 0);
  const card = s.phase === 'map' ? moveCard(s, next) : s.phase === 'dossier' ? dossier(s,d) : brief(s,d);
  return `<div class="intro">
    <div><h1 id="map-title" tabindex="-1">The Living Atlas</h1><p>Earn a blueprint in one district. Prove it works in another.</p></div>
    <div class="counts" aria-label="Simulated outcomes"><span><b>${saved('revision')}</b> Rechecks avoided</span><span><b>${saved('presence')}s</b> Retry wait saved</span></div>
  </div>
  <div class="layout ${s.phase === 'map' ? '' : 'visiting'}">
    ${chart(s,next.d)}
    <section class="panel side" aria-label="District briefing">${card}</section>
  </div>`;
}

function verdict(flag, allow) { return flag ? allow : 'Hold'; }
function bench(s) {
  const d = district(s), spec = scopes[d.scope], { variant, trials, picked } = plan(s);
  const selected = trials[picked - 1], chosen = selected?.rules ?? spec.baseline;
  const { cards, score } = currentPractice(s);
  const remaining = limits.trials - trials.length;
  const history = trials.map((trial, i) => `<button class="line" aria-pressed="${i + 1 === picked}" data-action="pick" data-key="${i + 1}">Trial ${i+1} · ${trial.score.correct}/5</button>`).join('');
  const switches = spec.rules.map(([key, label, note]) => `<label class="switch">
    <input name="rule" type="checkbox" value="${key}" ${chosen.includes(key) ? 'checked' : ''}>
    <span><strong>${label}</strong><small>${note}</small></span></label>`).join('');
  const rows = cards.map(row => {
    const right = row.expected === row.actual;
    return `<tr><th scope="row">${row.facts.join(' · ')}</th><td>${verdict(row.expected, spec.verb)}</td>
      <td class="${score ? (right ? 'correct' : 'wrong') : ''}">${score ? (right ? '✓ ' : '× ') + verdict(row.actual, spec.verb) : '—'}</td></tr>`;
  }).join('');
  return `<div class="intro bench-head"><div>${title(d)}<h1 id="focus" tabindex="-1">${d.name} rehearsal</h1>
    <p>${spec.question} Target <strong>${d.id} / ${d.revision}</strong></p></div>
    <span class="count">${remaining} of ${limits.trials} trials left</span></div>
    <div class="two">
      <section class="panel setup"><h2>Build your rule set</h2><p>${spec.brief}</p>
        <fieldset><legend id="slots">${chosen.length} / 3 rules · All must pass</legend>
          <div class="switches">${switches}</div></fieldset>
        <p id="hint" class="fine" aria-live="polite"></p>
        <div class="actions">${go('trial', 'Run trial', 'primary')}
          ${selected ? go('restore', 'Restore tested rules', 'line') : ''}</div>
      </section>
      <section class="panel results">
        <div class="kicker">${spec.variants.find(([id]) => id === variant)[1]} · Practice only</div>
        ${heading(score ? score.correct + ' / ' + score.total + ' correct' : 'Practice cases', 'practice-heading')}
        ${history ? `<div class="history" role="group" aria-label="Select a completed trial">${history}</div>` : ''}
        <table><caption class="sr">Practice decisions for ${d.name}</caption><thead><tr><th>Record</th><th>Goal</th><th>Trial ${picked || ''}</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="fine">${selected ? ruleNames(d.scope, selected.rules) + '. ' + score.unsafe + ' unsafe · ' + score.falseHolds + ' valid blocked.' : 'Choose rules, then run a trial to compare your decisions.'}</p>
        <div class="review-note"><strong>One final review</strong>
          <p>Beat the baseline on eight unseen cases with zero unsafe decisions and zero valid records blocked. ${goals[d.scope].model}</p></div>
        ${go('propose', 'Judge selected blueprint →', 'primary')}
      </section>
    </div>`;
}

function selectedRules() {
  return [...document.querySelectorAll('input[name="rule"]:checked')].map(el => el.value);
}

function syncBench() {
  const s = session.read(), { trials, picked } = plan(s), chosen = selectedRules();
  const used = trials.find(t => t.rules.join('/') === chosen.join('/'));
  const selected = used && used === trials[picked - 1];
  const spent = trials.length >= limits.trials;
  for (const c of document.querySelectorAll('input[name="rule"]')) {
    c.disabled = spent || (!c.checked && chosen.length === limits.slots);
  }
  $('slots').textContent = chosen.length + ' / 3 rules · All must pass';
  $('hint').textContent = spent ? 'Trials spent. Select any completed trial for review.'
    : !chosen.length ? 'Select at least one rule.'
    : selected ? 'Tested design. You can submit it or change a rule.'
    : used ? 'Already tested. Select that trial to restore its rules.'
    : chosen.length === 3 ? 'All slots full. Clear a rule to swap it.'
    : 'Select up to three rules. A record must pass every rule.';
  document.querySelector('[data-action="trial"]').disabled = Boolean(spent || used || !chosen.length);
  document.querySelector('[data-action="propose"]').disabled = !selected;
  const restore = document.querySelector('[data-action="restore"]');
  if (restore) restore.hidden = Boolean(selected);
}

function comparison(label, score, rules) {
  return `<div class="compare"><div class="kicker">${label}</div>
    <strong>${score.correct}<small> / ${score.total}</small></strong>
    <div class="ticks" aria-hidden="true">${Array.from({length:score.total}, (_,i) => `<i class="${i < score.correct ? 'pass' : 'miss'}"></i>`).join('')}</div>
    <p>${score.unsafe} unsafe · ${score.falseHolds} valid blocked</p><small>${rules}</small></div>`;
}

function spectator(s, id) {
  const brief = spectatorBrief(s, id);
  if (!brief) return '';
  return `<div class="spectator"><h3>Spectator brief</h3>
    <p><strong>What happened</strong> ${brief.what}</p><p><strong>Why</strong> ${brief.why}</p>
    <p><strong>Unknown</strong> ${brief.unknown}</p></div>`;
}

function result(s) {
  const d = district(s), r = report(s), transferred = r.kind === 'transfer';
  const name = r.accepted ? (transferred ? 'Transfer proved' : 'Private blueprint earned') : 'Proposal declined';
  const shared = r.channel === 'phantom-rehearsal';
  const route = shared ? 'Phantom rehearsal' : 'My factory';
  return `<section class="report panel ${d.scope}">
    <div class="report-art">${site(d.id)}<span>${d.name}</span>${tag(d.scope)}</div>
    <div class="report-info"><div class="kicker">${route} · Synthetic · ${name}</div>
    <h1 id="focus" tabindex="-1">${r.accepted ? impactLabel(r.scope, r.impact.saved) : name}</h1>
    ${spectator(s, d.id)}
    <div class="comparisons">
      ${comparison('District baseline', r.before, baseline(d))}
      ${comparison(transferred ? 'Unchanged blueprint' : 'Your proposal', r.after, ruleNames(r.scope,r.rules))}
    </div>
    <p class="fine">${goals[d.scope].model} ${r.accepted ? '' : 'No savings credited. Try another district.'}</p>
    <details><summary>Review criteria and provenance</summary>
      <p>${r.criteria} · ${r.bank}. An improvement of at least one, zero unsafe suggestions and zero valid records blocked are required.</p>
      ${r.blueprint ? `<p>Local blueprint reference</p><code>${r.blueprint}</code>` : ''}
      <p>SHA-256 of all fixed review banks</p><code>${r.reviewDigest}</code>
      <p>Game-only proposal. No dispatch, deployment or publication.</p>
    </details>
    <div class="actions">${go('return','Return to Atlas →')}
      ${r.accepted && !shared ? go('workshop', 'Optional Phantom proposal', 'line') : ''}</div>
    </div>
  </section>`;
}

function draw(focusId) {
  const s = session.read();
  $('main').innerHTML = s.phase === 'bench' ? bench(s) : s.phase === 'report' ? result(s) : atlas(s);
  if (s.phase === 'bench') syncBench();
  if (focusId) $(focusId)?.focus();
  $('stamp').textContent = 'Seed v' + s.seed.version + ' / ' + s.seed.value + ' · Local only · No dispatch';
}

// A two-event button must not consume the last journal slot halfway through.
function requirePair() {
  if (session.journal().events.length + 2 > limits.events) throw new Error('Journey action limit reached');
}

function travel(district) {
  if (session.read().phase !== 'map') {
    requirePair();
    session.act({ type: 'return' });
  }
  session.act({ type: 'visit', district });
}

function openDrawer(html) {
  $('contents').innerHTML = html;
  if (!$('drawer').open) $('drawer').showModal();
  $('close').focus();
}

function localOutcomes(s, channel) {
  const rows = s.reports.filter(report => report.channel === channel);
  if (!rows.length) return '';
  const saved = scope => rows.filter(r => r.scope === scope).reduce((total, r) => total + r.impact.saved, 0);
  return `<p class="fine"><strong>${channel === 'my-factory' ? 'My factory' : 'Phantom rehearsal'}</strong>
    · ${saved('revision')} rechecks avoided · ${saved('presence')}s retry wait saved</p>`;
}

function journal() {
  const s = session.read();
  const rows = s.reports.map(r => `<li>
    <strong>${r.kind === 'transfer' ? (r.channel === 'phantom-rehearsal' ? 'Phantom rehearsal' : district(s,r.source).name) + ' → ' : ''}${district(s,r.district).name}</strong>
    <p>${scopes[r.scope].title} · ${r.accepted ? (r.kind === 'transfer' ? 'Transferred' : 'Earned') : 'Declined'}
      · ${r.before.correct}/8 → ${r.after.correct}/8</p><small>${r.accepted ? impactLabel(r.scope, r.impact.saved) : 'No benefit credited'} · ${ruleNames(r.scope,r.rules)}</small></li>`).join('');
  openDrawer(`<div class="kicker">Synthetic · Local session</div>
    <h2 id="drawer-title">Journey log</h2>
    <p>${plural(s.blueprints.length,'private blueprint')} · ${plural(proof(s).length,'successful transfer')} · ${completed(s).size}/2 patterns proved</p>
    <p class="fine">Enrolled samples · ${s.enrolled.join(' · ') || 'None'}</p>
    ${localOutcomes(s, 'my-factory')}${localOutcomes(s, 'phantom-rehearsal')}
    ${spectator(s)}
    ${s.proposals.map(p => `<p>Phantom rehearsal · ${scopes[p.copy.scope].title} · ${p.status}</p>`).join('')}
    ${rows ? `<ol class="ledger">${rows}</ol>` : '<p>No district reviews yet.</p>'}
    <details><summary>Reproducible choices</summary>
      <p>Only the seed and choices are replayed. Results are recomputed. This session stays in memory until you close or reload the page.</p>
      <textarea aria-label="Read-only journey JSON" id="log-json" readonly rows="6"></textarea>
    </details>
    <button class="primary" id="verify">Verify this journey</button>
    <p id="verification" role="status"></p>`);
  $('log-json').value = JSON.stringify(session.journal());
  $('verify').onclick = async () => {
    try {
      const copy = await replayAtlas(session.journal());
      const same = JSON.stringify(copy.read()) === JSON.stringify(session.read());
      if ($('verification')) $('verification').textContent = same ? 'Exact match. All decisions reproduced locally.' : 'Replay mismatch.';
    } catch {
      if ($('verification')) $('verification').textContent = 'This journey could not be verified.';
    }
  };
}

function workshop() {
  const s = session.read();
  const candidates = [...new Map(s.blueprints.map(b => [b.scope, b])).values()];
  const blocks = candidates.map(b => {
    const p = s.proposals.find(item => item.copy.scope === b.scope);
    const spec = scopes[b.scope];
    const action = !p ? go('offer', 'Offer ' + spec.title + ' for rehearsal', 'primary', b.id)
      : p.status === 'offered' ? go('review-offer', 'Run fictional review', 'primary', p.id)
      : p.status === 'reviewed' ? go('reproduce', 'Replay independently', 'primary', p.id) : '';
    const targets = p ? sharedTargets(s, p.id) : [];
    const status = !p ? 'Private only' : {
      offered: 'Copy offered locally', reviewed: 'Review passed · Replay pending',
      ready: 'Independent replay matched', declined: 'Declined · Copy unavailable'
    }[p.status];
    const review = p?.review;
    return `<section class="proposal" data-scope="${b.scope}">${tag(b.scope)}
      <h3 tabindex="-1"><span class="sr">${spec.title} · </span>${status}</h3>
      <p>${ruleNames(b.scope, b.rules)}</p>
      ${review ? `<div class="note">${impactLabel(b.scope,review.impact.saved)} in the Phantom fixture.
        ${review.audit.before.checks} mandatory checks per design. ${review.before.correct}/8 → ${review.after.correct}/8 correct.</div>` : ''}
      ${p?.status === 'reviewed' ? '<p>Run a second local implementation over the same cases in reverse order. It must reproduce every decision before reuse.</p>' : ''}
      ${p?.status === 'ready' ? `<p>${targets.length ? 'Try this copy in an unenrolled district. Your private blueprint stays in your factory.' : 'No compatible unenrolled district remains on this journey.'}</p>
        ${targets.length ? go('visit-shared', 'Visit ' + district(s,targets[0]).name + ' →', 'primary', targets[0]) : ''}` : ''}
      ${action}
    </section>`;
  }).join('');
  openDrawer(`<div class="kicker">Optional · Fictional rehearsal</div>
    <h2 id="drawer-title">Phantom workshop</h2>
    <p>Phantom powers this world. Offer a copy of your rules to improve its simulated routing. A separate review and independent local replay must agree before another district can use it.</p>
    <p class="fine">Only pattern, rule IDs, criteria version and synthetic origin enter the copy. No repository data or compute is shared. Nothing leaves this page or changes any policy.</p>
    ${!['map','report'].includes(s.phase) ? '<p>Return to the Atlas to manage proposals.</p>' :
      blocks || '<p>Earn a private blueprint in your factory first. Offering a copy is always optional.</p>'}`);
}

$('contents').addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const { action, key } = button.dataset;
  try {
    if (action === 'visit-shared') {
      travel(key);
      $('drawer').close();
      return draw('focus');
    }
    const scope = button.closest('.proposal').dataset.scope;
    if (action === 'offer') session.act({ type: 'offer', blueprint: key, destination: 'phantom-rehearsal' });
    else if (['review-offer','reproduce'].includes(action)) session.act({ type: action, proposal: key });
    else return;
    if (session.read().phase === 'map') draw();
    workshop();
    // Keep keyboard focus with the changed pattern. A further explicit key
    // press is required at each stage, including on a two-pattern journey.
    $('contents').querySelector(`[data-scope="${scope}"] h3`).focus();
  } catch (error) { showError(error); }
});

function showError(error) {
  openDrawer('<h2 id="drawer-title">Action unavailable</h2><p id="error"></p>');
  $('error').textContent = error.message;
}

$('main').addEventListener('change', event => {
  if (event.target.name === 'rule') syncBench();
});
$('main').addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  const { action, key } = button.dataset;
  try {
    const s = session.read();
    if (action === 'log') return journal();
    if (action === 'workshop') return workshop();
    if (action === 'restore') return draw('focus');
    if (action === 'visit') {
      if (s.selected === key) return $('focus').focus();
      travel(key);
    } else if (action === 'join-local' || action === 'enroll') {
      if (action === 'join-local') {
        requirePair();
        session.act({ type: 'inspect' });
      }
      session.act({ type: 'enroll', project: key });
    } else if (action === 'pick') session.act({ type: 'pick', trial: Number(key) });
    else if (action === 'reuse-phantom') session.act({ type: 'reuse-phantom', proposal: key });
    else if (action === 'start') session.act({ type: 'start', variant: key });
    else if (action === 'trial') session.act({ type: 'trial', rules: selectedRules() });
    else if (action === 'reuse') session.act({ type: 'reuse', blueprint: key });
    else session.act({ type: action });
    draw(['trial','pick'].includes(action) ? 'practice-heading' : action === 'return' ? 'map-title' : 'focus');
    announce(action === 'trial' ? $('practice-heading').textContent : $('focus')?.textContent ?? '');
  } catch (err) { showError(err); }
});

$('journal').onclick = journal;
$('workshop').onclick = workshop;
$('close').onclick = () => $('drawer').close();
$('drawer').addEventListener('close', () => {
  // Refreshing the map may have replaced the original dialog trigger.
  if (document.activeElement === document.body && $('contents').querySelector('.proposal')) {
    $('workshop').focus();
  }
});
$('replay').onclick = async () => {
  try {
    const fact = await readPublicCheck();
    openDrawer(`<div class="kicker">Historical public replay</div>
      <h2 id="drawer-title">One recorded check</h2>
      <p>${fact.repository} PR #${fact.pr} · Job ${fact.job}</p>
      <p>The recorded result was <strong>${fact.result}</strong> at ${fact.at} for this exact head.</p>
      <code>${fact.head}</code>
      <p>This record establishes only the selected historical check. It supplies no live worker, deployment or other check status. It never affects gameplay.</p>
      <details><summary>Local checksum matched · Show source</summary>
        <p>${fact.source} · ${fact.file}</p><p>Pinned revision</p><code>${fact.pin}</code>
        <p>SHA-256 of the copied fixture</p><code>${fact.digest}</code></details>`);
  } catch {
    openDrawer('<h2 id="drawer-title">Record unavailable</h2><p>The optional archive could not be verified. No public fact is displayed.</p>');
  }
};

try {
  session = await openAtlas();
  $('journal').disabled = false;
  $('workshop').disabled = false;
  draw();
} catch {
  $('main').textContent = 'Rehearsal unavailable. A trusted local browser context with Web Crypto and a matching fixture is required.';
}
