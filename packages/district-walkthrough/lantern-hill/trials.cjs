'use strict';
// One deterministic local workbench. No timers, storage, agent calls or random rerolls.
const Trials=(()=>{
  const press=typeof module==='undefined'?Hill:require('./route.cjs');
  const freeze=value=>{
    if(value && typeof value==='object' && !Object.isFrozen(value)) {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  };
  // Curated expected outputs, independent of the printing algorithm.
  const charts=freeze({
    public:{name:'Phantom · Public examples',limit:null,orders:press.examples},
    day:{name:'Sunset · Synthetic',limit:12,orders:[
      ['  Ship it  ','ship-it'],['Jetty','jetty'],['Bay / Fog','bay-fog'],
      ['Port  12','port-12'],['Reef','reef'],['Tide!','tide']
    ]},
    night:{name:'Fog bank · Held-out synthetic',limit:12,orders:[
      ['  Beacon  ','beacon'],['Lantern Pier East','lantern-pier-east'],
      ['Gull Rock','gull-rock'],['West / Bay','west-bay'],
      ['Lantern Pier West','lantern-pier-west'],['Ash Wharf','ash-wharf']
    ]},
    boats:{name:'Lifeboats · Synthetic drill',limit:8,orders:[
      ['Moon Quay','moon-quay'],['  Gale / Bay!  ','gale-bay'],['Harbor Signal','harbor-signal'],
      ['Buoy 3','buoy-3'],['  Bright    Cove  ','bright-cove'],['Midnight Ferry','midnight-ferry']
    ]},
    bells:{name:'Bell tower · Synthetic drill',limit:9,orders:[
      ['Fogbound Gate','fogbound-gate'],['Twelve Bells','twelve-bells'],['The Lighthouse','the-lighthouse'],
      ['Harbor / Coach','harbor-coach'],['Bell... 5','bell-5'],['  Night    Watch  ','night-watch']
    ]},
    rescue:{name:'Mail train · Synthetic drill',limit:7,orders:[
      ['South   Pier','south-pier'],['   Anchor Bay   ','anchor-bay'],['The  Bell','the-bell'],
      ['Long Boat 08','long-boat-08'],['First / Light','first-light'],['Railway Platform','railway-platform']
    ]},
    dawn:{name:'First light · Synthetic audit',limit:8,orders:[
      ['Frost','frost'],['The Signal Box','the-signal-box'],['  OPEN   SEA!!','open-sea'],
      ['Coastguard Post','coastguard-post'],['     Ice  Floe','ice-floe'],['Tide Clock','tide-clock']
    ]}
  });
  const names=freeze({old:'Incumbent',quick:'Swift',wide:'Atlas',raw:'Title gauge',fit:'Print gauge',manual:'Your plan'});
  const drills=freeze(['boats','bells','rescue']);
  const rules=freeze(['quick','wide','raw','fit']);
  function die(mode,input,prepared) {
    if(mode==='fit') return prepared.length>12?'wide':'quick';
    if(mode==='raw') return input.length>12?'wide':'quick';
    return mode;
  }
  function run(key,mode,plan) {
    if(!Object.hasOwn(charts,key) || !Object.hasOwn(names,mode)) throw RangeError('Unknown chart or press');
    const chart=charts[key];
    if(mode==='manual' && (!Array.isArray(plan) || plan.length!==chart.orders.length ||
       chart.orders.some((_,i)=>!['quick','wide'].includes(plan[i])))) throw RangeError('Incomplete routing plan');
    const rows=chart.orders.map(([input,want],index)=>{
      const prepared=press.slug(input,true,true);
      const plate=mode==='manual'?plan[index]:die(mode,input,prepared);
      let actual=prepared;
      if(plate==='old') actual=press.slug(input,false,false);
      if(plate==='quick') actual=prepared.slice(0,12);
      const ticks=plate==='quick'?1:2;
      const pass=actual===want;
      return {input,want,plate,prepared,actual,ticks,pass};
    });
    const passed=rows.filter(row=>row.pass).length;
    const printing=rows.reduce((sum,row)=>sum+row.ticks,0);
    const rework=(rows.length-passed)*4;
    const cost=printing+rework;
    const ok=passed===rows.length && (!chart.limit || cost<=chart.limit);
    return freeze({key,mode,rows,passed,printing,rework,cost,ok});
  }
  function proof(mode) {
    if(!rules.includes(mode)) return null;
    const races=['public','day','night','dawn'].map(key=>({before:run(key,'old'),after:run(key,mode)}));
    const won=races.every(({after})=>after.ok) && races.slice(1).every(({before,after})=>after.cost<before.cost);
    return freeze({races,won});
  }
  function collides(pair) {
    const [a,b]=pair;
    const rows=run('night','quick').rows;
    return pair.length===2 && a!==b && Boolean(rows[a] && rows[b] &&
      rows[a].actual===rows[b].actual && rows[a].want!==rows[b].want);
  }
  // Bounded movable type. Only locally defined pieces can reach the ferry sign.
  const typecase=freeze([
    ['Red','Moon','Lantern'],
    ['-',' / ',' ... '],
    ['Bay','Pier','Harbor']
  ]);
  function specimen(pieces) {
    if(!Array.isArray(pieces) || pieces.length!==3 ||
       typecase.some((drawer,i)=>!Number.isInteger(pieces[i]) || !drawer[pieces[i]])) return null;
    const title=typecase.map((drawer,i)=>drawer[pieces[i]]).join('');
    const print=press.slug(title,true,true);
    return freeze({title,print,raw:die('raw',title,print),fit:die('fit',title,print),
      different:die('raw',title,print)!==die('fit',title,print)});
  }
  const places=freeze({studio:0,ledger:0,forge:1,predict:1,day:1,night:2,sort:1,rule:1,audit:2,craft:0,tower:2,home:0});
  const initial=()=>freeze({phase:'studio',hill:press.initial(),pick:null,pair:[],wave:0,
    plan:[],logs:[],rule:null,attempts:0,pieces:[0,0,0]});
  function change(state,action,arg) {
    const {phase,hill,plan,wave,logs}=state;
    const set=updates=>freeze({...state,...updates});
    if(phase==='studio' && action==='source') return set({phase:'ledger'});
    if(phase==='ledger' && action==='reprints') return set({phase:'forge',hill:press.step(hill,'source')});
    if(phase==='forge') {
      if(['join','trim','test'].includes(action)) return set({hill:press.step(hill,action)});
      if(action==='studio') return set({phase:'studio',hill:press.initial()});
      if(action==='carry' && hill.checked) return set({phase:'predict'});
    }
    if(phase==='predict') {
      if(['quick','wide'].includes(action)) return set({phase:'day',pick:action});
      if(action==='forge') return set({phase:'forge'});
    }
    if(phase==='day' && action==='seal') return set({phase:'night',hill:press.step(hill,'carry')});
    if(phase==='night') {
      if(action==='pin' && Number.isInteger(arg) && arg>=0 && arg<charts.night.orders.length) {
        const pair=state.pair.includes(arg)?state.pair.filter(i=>i!==arg):[...state.pair.slice(-1),arg];
        return set({pair});
      }
      if(action==='trace' && collides(state.pair)) {
        return set({phase:'sort',plan:Array(charts.boats.orders.length).fill(state.pick)});
      }
    }
    if(phase==='sort') {
      const key=drills[wave];
      const size=charts[key].orders.length;
      if(action==='load' && ['quick','wide'].includes(arg)) return set({plan:Array(size).fill(arg)});
      if(action==='switch' && Number.isInteger(arg) && arg>=0 && arg<size && plan.length===size) {
        return set({plan:plan.map((value,i)=>arg!==i?value:(value==='quick'?'wide':'quick'))});
      }
      if(action==='cross' && plan.length===size) {
        const runLog=run(key,'manual',plan);
        if(runLog.ok) return set({logs:[...logs,runLog],wave:wave+1,plan:[],
          phase:wave+1===drills.length?'rule':'sort'});
      }
    }
    if(phase==='rule' && action==='choose' && rules.includes(arg)) {
      return set({phase:'audit',rule:arg,attempts:Math.min(state.attempts+1,2)});
    }
    if(phase==='audit') {
      if(action==='revise') return set({phase:'rule',rule:null});
      if(action==='inspect' && proof(state.rule).won) return set({phase:'craft'});
    }
    if(phase==='craft') {
      if(action==='piece' && Number.isInteger(arg) && arg>=0 && arg<3) {
        const pieces=state.pieces.map((item,i)=>i===arg?(item+1)%typecase[i].length:item);
        return set({pieces});
      }
      if(action==='stamp' && specimen(state.pieces).different) return set({phase:'tower'});
    }
    if(phase==='tower' && action==='return' && specimen(state.pieces).different && proof(state.rule)?.won && logs.length===drills.length) {
      return set({phase:'home',hill:press.step(hill,'return')});
    }
    if(phase==='home' && action==='restart') return initial();
    return state;
  }
  return freeze({charts,names,drills,rules,typecase,specimen,run,proof,collides,places,initial,change});
})();
if(typeof module!=='undefined') module.exports=Trials;
