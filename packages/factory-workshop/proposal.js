// A closed set of synthetic briefs, never a queue row, operator identity or execution API.
const WorkshopReview = (() => {
  'use strict';
  const repo = 'ashlrai/phantom-world';
  const revision = '2aa49635f5398f70ebbd753d0a96acf06e7adeb4';
  const tasks = [
    {
      worker: 'proofreader', file: 'README.md', goal: 'Review the charter instructions',
      acceptance: 'Report whether the guide distinguishes fictional enrollment from real repository access. Cite the paragraph.',
    },
    {
      worker: 'accessibility-reader', file: 'index.html', goal: 'Review form accessibility',
      acceptance: 'List missing labels for repository or budget controls, or cite the matching labels if none are missing.',
    },
    {
      worker: 'scope-reader', file: 'example.v1.json', goal: 'Review the example charter',
      acceptance: 'Report the sample repository labels and confirm whether the compute mode is local-simulation.',
    },
  ].map(Object.freeze);
  const minutes = Object.freeze([5, 10]);

  function brief(task, time) {
    if (!Number.isInteger(task) || !tasks[task] || !minutes.includes(time)) throw new TypeError('Choose a listed review');
    return { leader: 'Kit', worker: tasks[task].worker, task, minutes: time, repo, revision };
  }

  function preview(input) {
    // Accept only own data fields from a typed in-memory brief. No raw JSON, prompts or paths.
    const invalid = new TypeError('Review brief is outside this workshop');
    if (!input || Object.getPrototypeOf(input) !== Object.prototype) throw invalid;
    const data = Object.getOwnPropertyDescriptors(input);
    const task = data.task?.value;
    const time = data.minutes?.value;
    const expected = brief(task, time);
    const keys = Object.keys(expected);
    if (Reflect.ownKeys(data).length !== keys.length ||
        keys.some(k => !data[k]?.enumerable || data[k].value !== expected[k])) throw invalid;
    const spec = tasks[task];
    const id = 'FW-' + (task + 1) + '-' + time + '-' + revision.slice(0, 10);
    return {
      kind: 'world.workshop.review-preview.v1', id, synthetic: true,
      leader: expected.leader, worker: spec.worker, repository: repo, revision,
      goal: spec.goal, scope: ['packages/factory-workshop/' + spec.file],
      limits: { maxMinutes: time, maxFiles: 1, maxHumanReviews: 1, providerCalls: 0, spend: 0, writes: 0 },
      acceptance: spec.acceptance, reviewOwner: 'Phantom owner (Mason)',
      ownerQuestion: {
        question: 'Review ' + id + ' for ' + repo + '? ' + spec.goal + '. One file, ' + time + ' min, read only.',
        options: ['review', 'decline'], askedBy: 'Workshop',
      },
      submitted: false, execution: 'unconfirmed', receipt: null,
    };
  }
  return Object.freeze({ tasks: Object.freeze(tasks), minutes, brief, preview });
})();
if (typeof module !== 'undefined') module.exports = WorkshopReview;
