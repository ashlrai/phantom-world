'use strict';

(() => {
  const fixture = ReceiptFixtures;
  let now = fixture.start;
  const clock = document.getElementById('clock');
  const utc = stamp => new Date(stamp).toISOString().replace('T', ' ').replace('.000Z', ' UTC');
  const amount = count => count === null ? 'Unknown' : String(count);

  function pool(id, name, unit, scenario) {
    const article = document.querySelector('template').content.firstElementChild.cloneNode(true);
    const get = selector => article.querySelector(selector);
    get('h2').textContent = name + ' · Pool 0' + id;
    article.setAttribute('aria-label', get('h2').textContent);
    const scenarioSelect = get('.scenario');
    scenarioSelect.value = scenario;
    const destination = get('.destination');
    const slider = get('[type=range]');
    const receipt = ContributionReceipt.create({
      kind: 'exercise', source: 7, project: 9, mission: 4, provider: id, pool: id,
    });
    get('.name').textContent = id === 1 ? 'build capability' : 'review capability';
    let revision = 40;
    let expires = null;
    function draw(message) {
      const { card, publicOffer } = receipt.read(now);
      const expired = expires !== null && now >= expires;
      expires = publicOffer?.expiresAt ?? null;
      const mission = destination.value === 'mission';
      const revoked = card.sourceState === 'disconnected';
      const eligible = mission && card.cap > 0 && card.status === 'available';
      slider.value = card.percent;
      slider.disabled = !card.remaining || card.status !== 'available';
      get('.amount').textContent = card.percent + '%';
      get('.kicker').textContent = publicOffer ? 'Offer preview' : 'Private only';
      get('.facts').textContent = 'Advertised · ' + (card.advertised?.join(', ') ?? 'unknown') +
        '  /  Local compute · ' + card.status + '  /  Free slots · ' + amount(card.free);
      get('.time').textContent = 'Weekly reset · ' + (card.resetAt ? utc(card.resetAt) : 'Unknown');
      get('.cap').textContent = amount(card.cap);
      get('.reserved').textContent = amount(card.reserved);
      get('.units').textContent = amount(card.remaining) + ' ' + unit + ' remaining · ' + card.windowState;
      get('.primary').disabled = !eligible || !!publicOffer;
      get('.pause').disabled = !publicOffer;
      get('.revoke').disabled = revoked;
      get('.message').textContent = publicOffer ? 'Mission 04 · ' + publicOffer.cap + ' ' + unit +
        ' maximum. Expires ' + utc(publicOffer.expiresAt) + '.' :
        revoked ? 'Revoked. A new snapshot and decision are required.' :
        card.sourceState !== 'fresh' ? 'Evidence expired. Supply a new synthetic snapshot.' :
        card.windowState === 'reset' ? 'Weekly window ended. Supply a new snapshot and choose a new cap.' :
        card.windowState === 'stale' ? 'Allowance reading expired. No offer.' :
        card.windowState === 'ineligible' ? 'This pool is ineligible. No offer.' :
        card.windowState === 'unknown' ? 'Allowance or reset unknown. No offer.' :
        card.status === 'unknown' ? 'Local capacity unknown. No offer.' :
        card.status === 'unavailable' ? 'Local compute unavailable. No offer.' :
        expired ? 'Offer expired. Confirm again to preview a new offer.' :
        message || (!mission ? 'Factory 09 stays private. No public offer.' :
          card.cap === 0 ? 'No eligible whole units selected.' : 'Awaiting confirmation for Mission 04.');
      get('pre').textContent = JSON.stringify(publicOffer, null, 2);
    }
    function refresh() {
      const sample = fixture.snapshot(scenarioSelect.value, ++revision, now, id, id);
      receipt.connect().receive(JSON.stringify(sample), now);
      destination.value = 'private';
      get('.slots').checked = get('.capability').checked = false;
      draw();
    }
    slider.oninput = () => { receipt.setPercent(Number(slider.value)); draw(); };
    destination.onchange = get('.slots').onchange = get('.capability').onchange = () => {
      receipt.pause();
      draw();
    };
    get('.primary').onclick = () => {
      if (destination.value !== 'mission') return;
      receipt.offer(fixture.request(receipt.read(now).card, now,
        get('.capability').checked, get('.slots').checked), now);
      draw();
    };
    get('.pause').onclick = () => { receipt.pause(); draw('Paused. Confirm again to preview an offer.'); };
    get('.revoke').onclick = () => { receipt.withdraw(); destination.value = 'private'; draw(); };
    get('.refresh').onclick = scenarioSelect.onchange = refresh;
    document.querySelector('main').append(article);
    refresh();
    return () => draw();
  }
  const redraw = [pool(1, 'Provider A', 'build units', 'ready'), pool(2, 'Provider B', 'review units', 'no-reset')];
  function advance(seconds) {
    now += seconds * 1000;
    clock.textContent = 'Exercise · ' + utc(now);
    redraw.forEach(draw => draw());
  }
  document.getElementById('advance').onclick = () => advance(15);
  document.getElementById('advance60').onclick = () => advance(60);
  advance(0);
})();
