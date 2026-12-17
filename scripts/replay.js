import { recording } from '../server/archive.js';
if (process.argv.includes('--json')) console.log(JSON.stringify(recording, null, 2));
else {
  console.log(recording.label + '  •  public replay  •  game authority: none');
  for (const f of recording.frames) {
    console.log(new Date(f.at).toISOString(), f.status.padEnd(8), f.reason);
  }
  console.log('Phantom worker claim: unknown. Local crew custody is game-only.');
}
