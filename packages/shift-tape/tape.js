// The trusted transcription lives in the program, independently of the data
// block. This module accepts one recording, never a similar SHA or new run.
const PIN = Object.freeze({
  schema:'world.public-tape.v1', repo:'ashlrai/phantom', pr:14518,
  head:'41d43461d7242b1d9e868a9ac1b7e9cb8786962d',
  run:50177037388, job:154739757937, attempt:1,
  commit:'90d71f5cd4aba3c1d2cd7fef645094e900983418',
  clocks:Object.freeze(['2026-12-17T22:50:40Z','2026-12-17T22:50:44Z',
    '2026-12-17T22:51:02Z','2026-12-17T22:53:05Z','2026-12-17T22:56:30Z'])
})
const LENGTH = 75000
// Film positions are editorial. Never interpolate an observation clock.
const chapters = [
  [0, 'Intake', 'A change arrives', 'One Phantom change waits at the bridge. Can we trace its exact revision all the way to master?'],
  [9000, 'Queue', 'A ticket for one', 'GitHub created one Fast gate job for this head. A queue entry alone cannot show a start.'],
  [18000, 'Start', 'First signal', 'The start belongs to this job and attempt. It says nothing about a Phantom worker.'],
  [30000, 'Gap', 'Radio silence', 'The story skips intermediate steps. The job’s condition in this gap is unknown.'],
  [42000, 'Check', 'One check returns', 'Fast gate passed on the candidate. Other checks and the merge still need their own evidence.'],
  [56000, 'Crossing', 'Two hashes, one crossing', 'The merge record names the same PR and head. Its commit on master is a different SHA.']
]
const beats = [
  [0,0], [4500,0,'Watch the short head ID. Every receipt must trace back to the full revision.'],
  [9000,1], [14000,1,'Run, job and attempt identify this particular check. The rail stays closed.'],
  [18000,2], [24000,2,'A recorded start cannot tell us how the check ended.'],
  [30000,3], [35500,3,'The 61-second pause is a fictional exercise. Silence proves neither failure nor progress.'],
  [42000,4], [48000,4,'A check answers one question about a revision. What reached master?'],
  [52500,4,'Look for a second receipt. It must bind the candidate to a merge commit.'],
  [56000,5], [61000,5,'The bridge connects the two receipts. Only this merge into master is established.'],
  [67500,5,'Deployment, installation and live agent activity remain unknown.'],
  [72000,5,'End of the public record. Shift opens the receipts behind this frame.']
]
const limitations = 'Other checks, agent activity, ownership, deployment and installation remain unknown.'
function frame(record, position) {
  const ms = Number.isFinite(position) ? Math.min(LENGTH, Math.max(0, Math.floor(position))) : 0
  const cue = beats.findLastIndex(([time]) => time <= ms)
  const [,chapter,line] = beats[cue]
  const r = record ?? {}, j = r.check ?? {}, m = r.publication ?? {}
  // Validate only the prefix available to this cut, including all identity
  // links. A missing, malformed or conflicting clock never gets repaired.
  const rows = []
  let valid = true
  function receipt(label, clock, matches, detail) {
    valid = valid && matches && clock === PIN.clocks[rows.length]
    rows.push({ label, clock:valid ? clock : null, detail:valid ? detail : 'Unknown · missing or conflicting record' })
  }
  receipt('PR opened',r.opened, r.schema===PIN.schema && r.repo===PIN.repo &&
    r.pr===PIN.pr && r.head===PIN.head, 'ashlrai/phantom #14518 · head '+PIN.head)
  if (chapter>=1) receipt('Fast gate created',j.created_at, r.run===PIN.run &&
    j.id===PIN.job && j.run_attempt===PIN.attempt && j.head_sha===PIN.head,
    'Run '+PIN.run+' · job '+PIN.job+' · attempt 1 · head '+PIN.head)
  if (chapter>=2) receipt('Job started',j.started_at,true,'GitHub Actions · job '+PIN.job)
  if (chapter>=4) receipt('Job completed',j.completed_at,j.conclusion==='success',
    'Fast gate passed · job '+PIN.job+' · head '+PIN.head)
  if (chapter>=5) receipt('PR merged',m.merged_at,m.pr===PIN.pr && m.head===PIN.head &&
    m.base==='master' && m.merged===true && m.commit===PIN.commit,
    '#14518 · head '+PIN.head+' → master · commit '+PIN.commit)
  const supported = valid && rows.length === 5
  const summaries = [
    'PR #14518 opened · Head 41d43461d7',
    'Fast gate queued · Head 41d43461d7',
    'Fast gate started · Head 41d43461d7',
    'Last receipt · Job started on 41d43461d7 · Later state unknown',
    'Fast gate passed · Head 41d43461d7 · Merge unknown',
    'Fast gate passed on 41d43461d7 · Same head merged into master as 90d71f5cd4'
  ]
  return {
    ms, chapter, cue, rows, valid, supported,
    summary:valid ? summaries[chapter] : 'Unknown · Receipt chain incomplete',
    title:valid ? chapters[chapter][2] : 'Signal unavailable',
    caption:valid ? line ?? chapters[chapter][3] : 'A record is missing or conflicts with the pin. The rail stays closed.',
    // An invalid last row has no fallback to an earlier, plausible clock.
    clock:rows.at(-1).clock?.slice(11,19) ?? 'Unknown'
  }
}
