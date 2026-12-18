// A loop repeats the same chapter IDs. No event history accumulates.
function schedule(archive) {
  const job = archive.check
  const pub = archive.publication
  const head = archive.head.slice(0,10)
  const times = [archive.opened,job.created_at,job.started_at,job.completed_at,pub.merged_at]
  const rows = [
    ['Intake','A pull request opens','Candidate head ' + head],
    ['Queue','Fast gate enters the queue','Job ' + job.id + '  ·  Attempt ' + job.run_attempt],
    ['Start','Fast gate starts','Job ' + job.id + '  ·  Head ' + head],
    ['Result','One check passed','Fast gate on ' + head + '  ·  Merge unconfirmed'],
    ['Merge','The recorded change merged','Head ' + head + '  →  master ' + pub.commit.slice(0,10)]
  ]
  const recorded = rows.map(([name,caption,detail], i) => ({
    at:(Date.parse(times[i])-Date.parse(times[0]))/1000,
    stamp:times[i].slice(11,19)+' UTC', name,caption,detail
  }))
  const synthetic = [
    [0,'Night watch','Welcome to North Relay','Opening slate'],
    [23,'Quiet hour','A quiet watch above the clouds','Scenery hold'],
    [83,'Interlude','Moonlight over the switchyard','Intermission slate'],
    [105,'Sign-off','The rehearsal will repeat','Closing slate']
  ].map(([at,name,caption,detail])=>({at,name,caption,detail,stamp:'T+'+clock(at)}))
  return {
    S1:{label:'Rehearsal',source:'Synthetic cues',duration:120,rows:synthetic},
    R1:{label:'Recorded',source:'GitHub · Phantom #14518 · 17 Dec 2026',duration:380,rows:recorded}
  }
}
const pad = n => String(n).padStart(2,'0')
const clock = s => pad(Math.floor(s/60))+':'+pad(Math.floor(s%60))
function project(programs, id, ms) {
  const p = programs[id]
  const second = Math.floor(ms/1000)
  const i = p.rows.findLastIndex(row => row.at<=second)
  const cue = p.rows[i]
  const chapter = pad(i+1)
  const code = id+'.'+chapter+'.'+clock(second)
  const quiet = second-cue.at >= 12
  let caption = cue.caption
  let detail = cue.detail
  if (quiet && id==='S1') {
    caption = 'Quiet interval · no new cue'
    detail = 'Last cue · '+cue.detail
  } else if (quiet && i===p.rows.length-1) {
    caption = 'Archive ends here · replay follows'
    detail = 'Merge recorded · Deployment and installation unknown'
  } else if (quiet && id==='R1') {
    caption = 'No new receipt in this interval'
    detail = i===2 ? 'Last record · Job started · Later state unknown'
                   : 'Last record · Fast gate passed · Merge unconfirmed'
  }
  return {id,second,chapter,code,quiet,caption,detail,cue,label:p.label,source:p.source}
}
function locate(programs, text) {
  const m = /^([SR]1)\.(\d{2})\.(\d{2}):([0-5]\d)$/.exec(text.trim())
  if (!m) return null
  const id = m[1]
  const ms = (Number(m[3])*60 + Number(m[4]))*1000
  if (ms>=programs[id].duration*1000 || project(programs,id,ms).chapter!==m[2]) return null
  return {id,ms}
}
// One monotonic local playout clock. Loss freezes the playhead and source.
// Recovery rebases the clock, with no catch-up, synthetic receipts or timers.
function transport(programs) {
  let id='S1', ms=0, anchor=null, paused=false, lost=false, hidden=false
  const running = () => !paused && !lost && !hidden
  function tick(now) {
    if (anchor!==null && running()) ms=(ms+Math.max(0,now-anchor))%(programs[id].duration*1000)
    anchor=now
    return ms
  }
  function send(action, now, value) {
    // Losing the feed holds the last displayed frame, even at a boundary.
    if(action==='disconnect') anchor=now
    else tick(now)
    if(action==='visibility') hidden=value
    if(action==='pause') paused=!paused
    if(action==='disconnect') lost=true
    if(action==='reconnect') lost=false
    if(!lost && action==='go') {
      id=value.id
      ms=value.ms
      paused=true
    }
    if(!lost && action==='source') {id=value;ms=0}
  }
  return {tick,send,running,get id(){return id},get ms(){return ms},
    get lost(){return lost},get paused(){return paused}}
}
