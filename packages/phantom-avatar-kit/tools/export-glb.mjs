// SPDX-License-Identifier: MIT
import {mkdir,writeFile} from 'node:fs/promises';
import {createAvatar,roles,presets} from '../avatars.mjs';
import {makeGLB} from './glb.mjs';
const preset=process.argv[2]??'foundry';
if(!presets.includes(preset)) throw RangeError('Choose '+presets.join(', '));
const output=new URL('../models/',import.meta.url);
await mkdir(output,{recursive:true});
for(const role of roles) {
  const buffer=makeGLB(createAvatar({role,preset}));
  const file=role+'-'+preset+'.glb';
  await writeFile(new URL(file,output),buffer);
  console.log(file,buffer.length,'bytes');
}
