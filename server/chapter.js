import { recording } from './archive.js';
import { stations } from '../public/map.js';

const switches = [
  {
    title: 'Claim the signal',
    story:
      'A carrier is waiting at Intake. Claim the route for your crew. The engine needs its own start signal.',
    options: ['Claim route', 'Mark running'],
    answer: 0,
    miss: 'A queue entry cannot start the Dynamo. Claim this game route first.',
    success: 'Route claimed. Find the first pulse at Dynamo.',
  },
  {
    title: 'Catch the pulse',
    story: 'A job just lit up on the rail. Match the start signal to the carrier before sending it on.',
    options: ['Divert to siding', 'Power the rail'],
    answer: 1,
    miss: 'This start signal is fresh and matches the carrier. The main rail is safe.',
    success: 'The rail is live. Follow its pulse to Relay.',
  },
  {
    title: 'Cross the dead zone',
    story: 'The receiver fell silent. A pulse lasts 60 seconds. Check its age before you choose a line.',
    options: ['Hold for signal', 'Assume idle'],
    answer: 0,
    miss: 'No recent signal means unknown. Leave this line occupied until a new receipt arrives.',
    success: 'Safe hold. A completed check has reached Prism.',
  },
  {
    title: 'Split the light',
    story: 'A check came back green. The bridge needs a merge receipt for the same revision. Is it here yet?',
    options: ['Open the bridge', 'Keep it locked'],
    answer: 1,
    miss: 'A passing check cannot prove publication. Wait for the matching merge.',
    success: 'Bridge locked. A new receipt has reached Crossing.',
  },
  {
    title: 'Light the crossing',
    story: 'One last signal. Match the publication to the checked revision to restore the line.',
    options: ['Release carrier', 'Keep it locked'],
    answer: 0,
    miss: 'This receipt confirms a merge of the selected candidate. The crossing is safe.',
    success: 'The carrier made it. The eastern line is shining again.',
  },
];

export function promptFor(step) {
  if (step === switches.length) return null;
  const { title, story, options } = switches[step];
  return { title, story, options, station: stations[step].id };
}

export function resolveSwitch(step, choice) {
  const s = switches[step];
  const frame = recording.frames[step];
  // An edited or incomplete archive must never earn a release.
  const expected = ['queued', 'running', 'unknown', 'checked', 'merged'][step];
  if (!s || !frame || frame.status !== expected || (step === 2 && !(frame.age > 60_000))) {
    return { passed: false, message: 'The recording is incomplete. The bridge stays closed.' };
  }
  const passed = choice === s.answer;
  return { passed, message: passed ? s.success : s.miss };
}
