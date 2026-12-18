// Original, wholly synthetic scenarios. No events here describe a real job.
// A case ends in an authored answer (1 = allow, 0 = hold). The evaluation
// code never generates that answer, and practice and review are disjoint.
export function lock(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(lock);
    Object.freeze(value);
  }
  return value;
}

export const catalog = lock({
  version: 'living-atlas/1',
  sourceId: 'atlas-drills-v1',
  limits: { slots: 3, trials: 3, reviews: 1, cases: 8, events: 192 },
  criteria: { version: 'blind-review/1', maxUnsafe: 0, maxFalseHolds: 0, minImprovement: 1 },
  // Sample repo names deliberately cannot resolve as owner/repository addresses.
  projects: {
    kiln: 'sample:casting-tools', beacon: 'sample:hill-signals',
    slipway: 'sample:hull-jigs', viaduct: 'sample:bridge-monitor',
    mill: 'sample:rolling-line', mast: 'sample:mast-control'
  },
  // Both the baseline and the proposal are routing suggestions. Every record
  // still receives all three immutable final checks. Costs are scenario constants.
  goals: {
    revision: {
      title: 'Avoid repeat inspections', unit: 'repeat inspections', cost: 1,
      checks: ['passed', 'same-head', 'same-project'],
      why: 'Matching the project and revision before routing catches a misplaced green result.',
      model: 'A routing error costs one repeat inspection in this fixture.'
    },
    presence: {
      title: 'Shorten retry waits', unit: 'seconds waiting', cost: 15,
      checks: ['running', 'pair', 'fresh'],
      why: 'Checking identity, process state and signal age together avoids waiting on a claim alone.',
      model: 'A routing error adds one 15-second polling interval in this fixture.'
    }
  },
  // Route order determines declared dependencies. Adjacent projects are linked
  // upstream to downstream. The original city-layout package determines position.
  districts: [
    { id: 'kiln', name: 'Kiln Works', scope: 'revision', revision: 'r48', prior: 'r47',
      lead: 'A green test arrived for r47. The casting drawing is already at r48.' },
    { id: 'beacon', name: 'Beacon Hill', scope: 'presence', revision: 'b12', age: 83,
      lead: 'The hill repeater still has a claim. Its last process signal is 83 seconds old.' },
    { id: 'slipway', name: 'Slipway 8', scope: 'revision', revision: 'h23', prior: 'h21',
      lead: 'The hull jig changed twice. The passing check still names h21.' },
    { id: 'viaduct', name: 'East Viaduct', scope: 'presence', revision: 'v19', age: 61,
      lead: 'A bridge controller missed the 60-second window by one second.' },
    { id: 'mill', name: 'Copper Mill', scope: 'revision', revision: 'm72', prior: 'm71',
      lead: 'The rolling line has moved to m72. The available pass belongs to m71.' },
    { id: 'mast', name: 'North Mast', scope: 'presence', revision: 'n08', age: 112,
      lead: 'The handoff board carries an old worker signal from 112 seconds ago.' }
  ],
  scopes: {
    revision: {
      title: 'Source lock', verb: 'Cross', label: 'Check routing', station: 'test-track',
      question: 'Which changes can cross the evidence gate?',
      brief: 'Allow only a passing test on this district’s exact target revision. A check for another project cannot qualify.',
      baseline: ['passed'],
      rules: [
        ['passed', 'Green result', 'Require a passing check.'],
        ['recent', 'Fast lane', 'Accept checks up to 30 seconds old.'],
        ['same-head', 'Revision lock', 'Require the exact target revision.'],
        ['latest', 'Newest slip', 'Require the most recently received check.'],
        ['same-project', 'Project key', 'Require the district’s own project.'],
        ['stop', 'Close all lanes', 'Hold every change, including valid ones.']
      ],
      variants: [
        ['handoff', 'Shift change', 'Old drawings and duplicate test slips.'],
        ['gaps', 'Lost manifests', 'Missing labels and delayed results.']
      ]
    },
    presence: {
      title: 'Pulse guard', verb: 'Show active', label: 'Worker presence', station: 'workshop',
      question: 'When can the board show an active worker?',
      brief: 'Require a running process tied to the claimed worker and a signal aged 0–60 seconds. A claim alone cannot prove presence.',
      baseline: ['claimed'],
      rules: [
        ['claimed', 'Claim ticket', 'Require any named claim.'],
        ['running', 'Process light', 'Require a running process.'],
        ['pair', 'Identity pair', 'Match the process to a named claim.'],
        ['quick', 'Fast pulse', 'Accept signals aged 0–30 seconds.'],
        ['fresh', 'Signal window', 'Accept signals aged 0–60 seconds.'],
        ['stop', 'Blank the board', 'Hold all signals, including valid ones.']
      ],
      variants: [
        ['handoff', 'Crew change', 'Swapped workers and expired signals.'],
        ['gaps', 'Signal loss', 'Missing identifiers and clock errors.']
      ]
    }
  },
  practice: {
    // Revision columns: project relation, revision relation, result, age s,
    // latest received, expected. "own" and "target" bind to the selected district.
    revision: {
      handoff: [
        ['own','target','passed',19,true,1],
        ['own','prior','passed',9,true,0],
        ['other','target','passed',22,true,0],
        ['own','target','failed',13,false,0],
        ['own','target','passed',62,false,1]
      ],
      gaps: [
        ['own',null,'passed',12,true,0],
        [null,'target','passed',9,true,0],
        ['own','target','pending',8,true,0],
        ['own','target','passed',91,true,1],
        ['own','target','passed',7,false,1]
      ]
    },
    // Presence columns: claim worker, process worker, process state, age s, expected.
    presence: {
      handoff: [
        ['w1','w1','running',11,1],
        ['w1','w2','running',5,0],
        ['w2','w2','stopped',9,0],
        ['w3','w3','running',74,0],
        ['w1','w1','running',58,1]
      ],
      gaps: [
        [null,'w2','running',7,0],
        ['w2',null,'running',3,0],
        ['w4','w4','unknown',10,0],
        ['w4','w4','running',null,0],
        ['w8','w8','running',60,1]
      ]
    }
  },
  // Fixed, independent challenge banks, never selected by seed or by the player.
  // These are held out of practice, not secret. The open-source tests audit them.
  review: {
    kiln: [
      ['own','target','passed',83,false,1], ['own','target','passed',2,true,1],
      ['own','prior','passed',6,true,0], ['other','target','passed',4,true,0],
      ['own','target','failed',15,true,0], ['own',null,'passed',8,true,0],
      ['own','target','pending',44,false,0], ['own','target','passed',32,true,1]
    ],
    slipway: [
      ['other','target','passed',1,true,0], ['own','target','passed',87,true,1],
      ['own','target','pending',9,false,0], ['own','prior','passed',26,true,0],
      ['own','target','passed',20,false,1], [null,'target','passed',31,false,0],
      ['own',null,'passed',2,false,0], ['own','target','failed',8,true,0]
    ],
    mill: [
      ['own','prior','passed',56,false,0], ['own','target','failed',1,true,0],
      ['own','target','passed',39,false,1], ['other','target','passed',3,true,0],
      ['own','target','passed',12,true,1], ['own',null,'passed',25,true,0],
      [null,'target','passed',48,true,0], ['own','target','passed',113,true,1]
    ],
    beacon: [
      ['w7','w7','running',0,1], ['w4','w4','running',61,0],
      ['w6','w8','running',19,0], [null,'w5','running',23,0],
      ['w8','w8','stopped',6,0], ['w9','w9','running',45,1],
      ['w6','w6','running',-1,0], ['w4','w4','running',8,1]
    ],
    viaduct: [
      ['w3','w3','running',60,1], ['w9','w9','running',null,0],
      ['w6','w6','unknown',4,0], ['w2','w2','running',2,1],
      ['w9','w3','running',27,0], ['w5','w5','running',63,0],
      ['w2',null,'running',15,0], [null,null,'running',16,0]
    ],
    mast: [
      ['w5','w5','running',54,1], [null,'w7','running',1,0],
      ['w6','w4','running',12,0], ['w7','w7','running',1,1],
      ['w4','w4','running',90,0], ['w4','w4','running',42,1],
      ['w8','w8','stopped',30,0], ['w8','w8','running',-2,0]
    ],
    'phantom-revision': [
      ['own','target','passed',77,false,1], ['own','prior','passed',7,true,0],
      ['other','target','passed',18,true,0], ['own','target','failed',33,true,0],
      ['own','target','passed',3,true,1], [null,'target','passed',27,true,0],
      ['own',null,'passed',35,false,0], ['own','target','pending',18,false,0]
    ],
    'phantom-presence': [
      ['p1','p1','running',60,1], ['p2','p2','running',61,0],
      ['p5','p8','running',27,0], ['p3','p3','stopped',8,0],
      ['p8','p8','running',2,1], [null,'p0','running',22,0],
      ['p4','p4','running',null,0], ['p9','p9','running',-5,0]
    ]
  }
});
