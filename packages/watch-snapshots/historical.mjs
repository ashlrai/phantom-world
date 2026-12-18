// All times below are archived source timestamps. No wall clock or live TTL
// is constructed from the connector's retrieval time.
const api='https://api.github.com/repos/ashlrai/phantom'
const web='https://github.com/ashlrai/phantom'
const run=50177037388, job=154739757937
const head='41d43461d7242b1d9e868a9ac1b7e9cb8786962d'
const tagSha='a87ee221c8f3daa4617209c5b5d7610525e015b4'
const version='v4.0.10', releaseId=485865804
const shaBase='2be8b31161a9352c9b2b1ca6bdc07cfd8a669279'
const match=(row,expected)=>!!row && Object.keys(expected).every(k=>row[k]===expected[k])

// Field-level pins keep the three historical subjects separate even under
// partial input. The build independently checks the whole sanitized file.
export function archiveRows(capture) {
  const out=[]
  if(capture?.schema!=='watch.public-history.v1'||capture.base!==shaBase)return out
  const {release,confirmation,ci,tag}=capture
  const pub=release?.data
  if(match(release,{url:api+'/releases/latest',capturedAt:'2026-12-18T02:48:27Z'}) &&
    match(confirmation,{url:api+'/releases/'+releaseId,capturedAt:'2026-12-18T02:48:38Z'}) &&
    match(pub,{id:releaseId,tag_name:version,draft:false,prerelease:false,
      created_at:'2026-12-17T04:47:00Z',published_at:'2026-12-17T05:50:36Z',
      url:api+'/releases/'+releaseId,html_url:web+'/releases/tag/'+version})){
    out.push({cut:5,kind:'GitHub release',id:String(releaseId),time:pub.published_at,
      title:version+' published',caption:'GitHub recorded a release. This does not verify a signed rollout, deployment or installation.',
      retrieved:release.capturedAt,urls:[pub.html_url,pub.url,release.url]})
  }
  const item=ci?.data
  if(match(ci,{url:api+'/actions/runs/'+run+'/attempts/1/jobs',capturedAt:'2026-12-18T02:49:07Z'}) &&
    match(item,{id:job,run_id:run,run_attempt:1,head_sha:head,
      url:api+'/actions/jobs/'+job,run_url:api+'/actions/runs/'+run,
      html_url:web+'/actions/runs/'+run+'/job/'+job,check_run_url:api+'/check-runs/'+job,
      created_at:'2026-12-17T22:50:44Z'})){
    const identity={kind:'GitHub Actions',id:String(job),sha:head,retrieved:ci.capturedAt,
      urls:[item.html_url,item.url,ci.url],attempt:'50177037388 / 1'}
    out.push({...identity,cut:16,time:item.created_at,title:'Fast gate created',
      caption:'One selected job for Phantom PR #14518. Its candidate head is independent of the release tag.'})
    if(item.started_at==='2026-12-17T22:51:02Z'){
      out.push({...identity,cut:24,time:item.started_at,title:'Fast gate started',
        caption:'The job has a recorded start. Its result is not yet visible.'})
      if(match(item,{status:'completed',conclusion:'success',completed_at:'2026-12-17T22:53:05Z'})){
        out.push({...identity,cut:43,time:item.completed_at,title:'Fast gate passed',
          caption:'This record covers one check on the pinned head. Other checks, merge and deployment remain unknown.'})
      }
    }
  }
  if(match(tag,{url:api+'/git/ref/tags/'+version,ref:'refs/tags/'+version,capturedAt:'2026-12-18T02:49:06Z'}) &&
    match(tag.object,{type:'commit',sha:tagSha})){
    out.push({cut:57,kind:'GitHub tag lookup',id:version,sha:tagSha,time:tag.capturedAt,
      retrieved:tag.capturedAt,urls:[tag.url,web+'/commit/'+tagSha],title:'Tag target recorded',
      caption:out.some(r=>r.sha===head)?'The tag points to a different commit from the CI head. This lookup verifies no signature or rollout.':
        'This separate lookup records a tag target. It proves neither a signature nor a rollout.'})
  }
  return out
}

export const archiveCuts=[[0,'Opening'],[5,'Release'],[16,'Created'],[24,'Start'],
  [32,'Quiet'],[43,'Result'],[57,'Tag'],[66,'Limits']]

export function historicalFrame(rows,t){
  const visible=rows.filter(row=>row.cut<=t)
  const last=visible.at(-1)??null
  const expected=[5,16,24,43,57].filter(at=>at<=t)
  const missing=expected.length-visible.length
  let title=last?.title??'Two independent records'
  let caption=last?.caption??'Archived public metadata for a GitHub release and one Phantom CI job. No receipt is visible yet.'
  if(missing && last?.cut!==expected.at(-1)){
    title='Receipt unavailable'
    caption='The expected record is absent or inconsistent. No outcome can be inferred.'
  }else if(t>=32 && t<43){
    title='No intervening receipt'
    caption='The archive has no intermediate steps. The last start cannot establish progress or failure.'
  }else if(t>=66){
    title='Historical evidence only'
    caption='Current status is unknown. GitHub metadata does not verify a signed rollout or installation.'
  }
  return {title,caption,visible,last,missing}
}
