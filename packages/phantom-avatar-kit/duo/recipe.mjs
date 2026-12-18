// SPDX-License-Identifier: MIT
// Five finite cosmetic choices and a 16-bit seed. Codes have no identity fields.
export const partKeys=Object.freeze(['shape','headwear','finish','glow','gear'])
const counts=[3,3,4,4,3]
const choices={
  human:[['Workshop','Storm cape','Expedition'],['Pencil','Hard hat','Earmuffs']],
  chief:[['Bell','Wings','Heavy lift'],['Semaphore','Twin vanes','Sun visor']],
}
const sharedChoices=[['Foundry','Lagoon','Mulberry','Saffron'],['Sea glass','Amber','Orchid','Ice'],['Diamond','Twin bars','Compass']]
export function optionsFor(role,key) {
  const index=partKeys.indexOf(key)
  if(typeof role!=='string' || !Object.hasOwn(choices,role) || index<0) throw RangeError('Unknown part')
  return [...(index<2 ? choices[role][index] : sharedChoices[index-2])]
}

function uint(value,limit) {
  return Number.isInteger(value) && value>=0 && value<limit && !Object.is(value,-0)
}
function validRole(role) { return role==='human' || role==='chief' }

function validParts(parts) {
  if(!Array.isArray(parts) || Object.getPrototypeOf(parts)!==Array.prototype ||
    parts.length!==5 || Reflect.ownKeys(parts).length!==6) return false
  return counts.every((count,i)=>uint(Object.getOwnPropertyDescriptor(parts,i)?.value,count))
}

export function recipe(role,seed,values) {
  if(!validRole(role) || !uint(seed,65536) || !validParts(values))
    throw RangeError('Invalid wardrobe recipe')
  return Object.freeze({v:1,role,seed,parts:Object.freeze([...values])})
}

export function validateLook(look) {
  if(look && typeof look==='object' && [null,Object.prototype].includes(Object.getPrototypeOf(look))
    && Reflect.ownKeys(look).length===4) {
    const f=Object.getOwnPropertyDescriptors(look)
    if(f.v?.value===1 && validRole(f.role?.value) && uint(f.seed?.value,65536) && validParts(f.parts?.value))
      return look
  }
  throw RangeError('Invalid recipe version or fields')
}

// Visible, predictable typo check only. It is neither a signature nor a credential.
function checkDigits(body) {
  let v=37
  for(const c of body) v=(v*31+c.charCodeAt(0))%97
  return String(v).padStart(2,'0')
}
export function shareCode(look) {
  const {role,seed,parts}=validateLook(look)
  const body='AW1-'+(role==='human'?'H':'C')+'-'+seed.toString(16).toUpperCase().padStart(4,'0')+'-'+parts.join('')
  return body+'-'+checkDigits(body)
}
export function parseCode(text,role) {
  if(typeof text!=='string' || text.length!==19) return null
  const match=/^AW1-([HC])-([0-9A-F]{4})-([0-2][0-2][0-3][0-3][0-2])-([0-9]{2})$/.exec(text)
  if(!match || checkDigits(text.slice(0,-3))!==match[4]) return null
  if(role!==(match[1]==='H'?'human':'chief')) return null
  return recipe(role,parseInt(match[2],16),[...match[3]].map(Number))
}

export function setPart(look,key,value) {
  validateLook(look)
  const index=partKeys.indexOf(key)
  if(index<0) throw RangeError('Unknown part')
  const fields=look.parts.slice()
  fields[index]=value
  return recipe(look.role,look.seed,fields)
}

// Integer-only generator. No timestamps, random sources or device identifiers.
export function forgeSeed(look,seed,locks=0) {
  validateLook(look)
  if(!uint(seed,65536) || !uint(locks,32)) throw RangeError('Invalid seed or lock set')
  let x=seed^(look.role==='human'?0x68bc21eb:0x02e5be93)
  const values=counts.map((count,i)=>{
    x=(x+0x9e3779b9)>>>0
    let z=x
    z=Math.imul(z^(z>>>16),0x21f0aaad)
    z=Math.imul(z^(z>>>15),0x735a2d97)
    z=(z^(z>>>15))>>>0
    return locks&(1<<i)?look.parts[i]:z%count
  })
  return recipe(look.role,seed,values)
}

export function forgeNext(look,locks=0) {
  validateLook(look)
  if(!uint(locks,32)) throw RangeError('Invalid lock set')
  if(locks===31) return look
  // Skip a seed that repeats an unlocked part, so even a single free slot changes.
  for(let offset=1;offset<=128;offset++) {
    const next=forgeSeed(look,(look.seed+offset)&65535,locks)
    if(next.parts.every((v,i)=>(locks&(1<<i)) || v!==look.parts[i])) return next
  }
  // Exhaustive v1 check covers all seeds and outfits. Worst gap is 95.
  throw Error('Forge sequence out of bounds')
}

export const firstLooks=Object.freeze([
  recipe('human',345,[0,0,0,0,0]),
  recipe('chief',730,[0,0,0,0,0]),
  recipe('chief',990,[1,1,1,1,1]),
  recipe('human',60,[1,1,1,1,1]),
])
