import {catalog,duration,epoch} from './evidence.mjs'
import {createReader,encode,makePump} from './reader.mjs'

export const cuts = Object.freeze([[0,'Opening'],[12,'Quiet'],[18,'Stale'],[25,'Gap'],
  [29,'Backfill'],[38,'Result'],[55,'Mismatch'],[59,'Retry'],[67,'Expiry']])

// Synthetic cache. Sequence 103 misses its delivery. A historical lookup uses
// the pinned receipt index without lowering the head reader's high-water mark.
export async function prepareChannel() {
  const items=await Promise.all(catalog.map(row=>encode(row.fields)))
  const objects=new Map(items.map(item=>[item.key,item.body]))
  let now=epoch, disrupted=false, reads=0
  const load=key=>{
    reads++
    if(disrupted && key===items[5].key)return items[4].body
    return objects.get(key)
  }
  const head=createReader(()=>now,load)
  const pump=makePump(head)
  const seen=new Map()
  const frames=[]
  function remember(row,second) {
    if(row && !seen.has(row.seq)) seen.set(row.seq,Object.freeze({...row,received:second}))
  }
  // Each cut is a separate, immutable projection. No wall clock in a replay.
  const deliveries=new Map([[0,0],[6,1],[12,1],[25,3],[38,4],[55,5],[59,5]])
  for(let t=0;t<=duration;t++) {
    now=epoch+t*1000
    disrupted=t===55
    if (deliveries.has(t)) {
      pump.push(items[deliveries.get(t)].pointer)
      await pump.idle()
      remember(head.view().last,t)
    }
    const {current,last,reason}=head.view()
    if(t===29 && last?.seq>103 && !seen.has(103)) {
      const history=createReader(()=>now,load)
      const earlier=await history.poll(items[2].pointer)
      if(earlier.last?.seq===103) remember(earlier.last,t)
    }
    const receipts=Object.freeze([...seen.values()].sort((a,b)=>b.seq-a.seq))
    const missed=last ? last.seq-100-receipts.length : 0
    const age=last?(now-last.at)/1000:null
    let state='sample'
    if(reason==='digest')state='mismatch'
    else if(!current)state='stale'
    else if(missed)state='gap'
    else if(t>=29 && t<34 && seen.get(103)?.received===29)state='recovered'
    else if(t>=59 && t<64 && seen.get(106)?.received===59)state='retry'
    else if(age>=5)state='quiet'
    frames.push(Object.freeze({t,now,state,current,last,reason,receipts,missed,age}))
  }
  return Object.freeze({frames:Object.freeze(frames),reads,pressure:pump.stats()})
}
