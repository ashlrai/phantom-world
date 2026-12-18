'use strict';
// The original source and checks live under sample/. Run the bounded preview
// here and independently compare it with the upstream Node checks in the suite.
const Hill=(()=>{
  const examples=Object.freeze([
    ['Phantom','phantom'],
    ['Hello, World!','hello-world'],
    ['  Ship it  ','ship-it']
  ].map(Object.freeze));
  function slug(title,join,trim) {
    let out=title.toLowerCase().replace(/[^a-z0-9]/g,'-');
    if(join) out=out.replace(/-+/g,'-');
    if(trim) {
      let first=0,last=out.length;
      while(first<last && out[first]==='-') first++;
      while(first<last && out[last-1]==='-') last--;
      out=out.slice(first,last);
    }
    return out;
  }
  function inspect({join,trim}) {
    const rows=examples.map(([input,want])=>{
      const actual=slug(input,join,trim);
      return {input,want,actual,pass:actual===want};
    });
    return {rows,passed:rows.filter(r=>r.pass).length};
  }
  const initial=()=>Object.freeze({stage:0,join:false,trim:false,checked:false});
  function receipt(state) {
    if(!state.checked || ![2,3].includes(state.stage)) return null;
    const before=inspect(initial());
    const after=inspect(state);
    if(after.passed!==examples.length) return null;
    const cases=after.rows.map(({input,actual},index)=>({
      input, before:before.rows[index].actual, after:actual
    }));
    const total=cases.length;
    return {cases, score:before.passed+'/'+total+' → '+after.passed+'/'+total+' passed'};
  }
  function step(state,action) {
    const {stage,checked}=state;
    const edit=changes=>Object.freeze({...state,...changes});
    if(stage===0 && action==='source') return edit({stage:1});
    if(stage===1) {
      if(action==='studio') return edit({stage:0,checked:false});
      if(action==='join' || action==='trim') return edit({[action]:!state[action],checked:false});
      if(action==='test') return edit({checked:inspect(state).passed===examples.length});
      if(action==='carry' && checked && inspect(state).passed===examples.length) return edit({stage:2});
    }
    if(stage===2 && action==='forge') return edit({stage:1});
    if(stage===2 && action==='return' && checked && inspect(state).passed===examples.length) return edit({stage:3});
    if(stage===3 && action==='restart') return initial();
    return state;
  }
  return Object.freeze({slug,examples,initial,step,inspect,receipt});
})();
if(typeof module!=='undefined') module.exports=Hill;
