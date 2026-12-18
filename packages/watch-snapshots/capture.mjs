// Offline reproduction. Supply only already-public JSON metadata, on stdin.
// A fresh response differing from the archived cut requires a separate review.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {archiveRows} from './historical.mjs'

const expected='1b5d394ac5b8b7b03611da4b2083e2633dfdc4b666e9d4f79ac769cd5dcd0047'
const pick=(row,keys)=>Object.fromEntries(keys.split(' ').map(key=>[key,row?.[key]]))
const releaseFields='id url html_url tag_name draft prerelease created_at published_at'
export function verifyCapture(bytes) {
  const normalized=bytes.replaceAll('\r\n','\n')
  if(createHash('sha256').update(normalized).digest('hex')!==expected)throw Error('Unexpected archive digest')
  const parsed=JSON.parse(normalized)
  if(archiveRows(parsed).length!==5)throw Error('Incomplete archive')
  return parsed
}
export function sanitize({jobs,latest,byId,ref}) {
  const matches=jobs.filter(j=>j.id===154739757937)
  const input=verifyCapture(readFileSync(new URL('history.json',import.meta.url),'utf8'))
  if(matches.length!==1)throw Error('Expected exactly one selected job')
  // Copy only the provenance envelope from the original read. Never substitute
  // the original job, release or ref if fields are absent from a reproduction.
  input.ci.data=pick(matches[0],'id run_id run_attempt head_sha url html_url check_run_url run_url status conclusion created_at started_at completed_at')
  input.release.data=pick(latest,releaseFields)
  if(JSON.stringify(input.release.data)!==JSON.stringify(pick(byId,releaseFields)))throw Error('Release records disagree')
  input.tag.ref=ref?.ref
  input.tag.object=pick(ref?.object,'sha type')
  const text=JSON.stringify(input,null,2)+'\n'
  verifyCapture(text)
  return text
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  try { process.stdout.write(sanitize(JSON.parse(readFileSync(0,'utf8')))) }
  catch {console.error('Unrecognized or changed public metadata. No capture emitted.');process.exitCode=1}
}
