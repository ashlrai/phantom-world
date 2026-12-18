// Offline walkthrough. The default run makes no Phantom offer. --phantom
// deliberately exercises both optional review branches in a new simulation.
import { createHash } from 'node:crypto';
import { openAtlas, replayAtlas } from '../src/game.js';
import { spectatorBrief } from '../src/summary.js';

async function demonstrate(optIn) {
  const session = await openAtlas();
  const act = event => session.act(event);
  const visit = (district, enroll) => {
    act({ type: 'visit', district });
    const s = act({ type: 'inspect' });
    if (enroll) act({ type: 'enroll', project: s.districts.find(d => d.id === district).project });
  };
  for (const [source, target, shared, variant, rules] of [
    ['kiln', 'slipway', 'mill', 'handoff', ['passed', 'same-head', 'same-project']],
    ['beacon', 'viaduct', 'mast', 'gaps', ['running', 'pair', 'fresh']]
  ]) {
    visit(source, true);
    act({ type: 'start', variant });
    act({ type: 'trial', rules });
    const bp = act({ type: 'propose' }).blueprints.at(-1);
    act({ type: 'return' });
    visit(target, true);
    act({ type: 'reuse', blueprint: bp.id });
    act({ type: 'return' });
    if (!optIn) continue;
    const proposal = 'phantom-' + bp.scope;
    act({ type: 'offer', blueprint: bp.id, destination: 'phantom-rehearsal' });
    act({ type: 'review-offer', proposal });
    act({ type: 'reproduce', proposal });
    visit(shared, false);
    act({ type: 'reuse-phantom', proposal });
    act({ type: 'return' });
  }
  return session;
}

async function readChoices() {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 65536) throw new Error('Input too long');
    chunks.push(chunk);
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
}

function summarize(session) {
  const state = session.read();
  const sha256 = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  return {
    version: state.version, origin: state.provenance.kind, authority: 'game-only', seed: state.seed,
    choicesSHA256: sha256(session.journal()), stateSHA256: sha256(state),
    enrolled: state.enrolled,
    districts: state.reports.map(r => ({
      district: r.district, channel: r.channel, kind: r.kind, accepted: r.accepted,
      correct: [r.before.correct, r.after.correct], checks: [r.audit.before.checks, r.audit.after.checks],
      impact: r.impact, spectator: spectatorBrief(state, r.district)
    })),
    fictionalPhantomReview: state.proposals.map(p => ({
      id: p.id, status: p.status, independentMatch: p.independentMatch,
      bank: p.review?.bank ?? null, impact: p.review?.impact ?? null
    }))
  };
}

const flags = process.argv.slice(2);
if (flags.length === 1 && flags[0] === '--verify') {
  try {
    const session = await replayAtlas(await readChoices());
    console.log(JSON.stringify(summarize(session), null, 2));
  } catch {
    console.error('No result. Expected a bounded synthetic journey containing choices only.');
    process.exitCode = 1;
  }
} else if (flags.every(s => ['--phantom', '--journal'].includes(s)) && new Set(flags).size === flags.length) {
  const session = await demonstrate(flags.includes('--phantom'));
  const replay = await replayAtlas(session.journal());
  if (JSON.stringify(session.read()) !== JSON.stringify(replay.read())) throw new Error('Replay mismatch');
  console.log(flags.includes('--journal') ? JSON.stringify(session.journal()) : JSON.stringify(summarize(replay), null, 2));
} else {
  console.error('Usage: node atlas/tools/demo.mjs [--phantom] [--journal] | --verify < choices.json');
  process.exitCode = 2;
}
