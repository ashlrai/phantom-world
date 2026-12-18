import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {scene} from './scene.mjs';

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n');
const hash=(value,format='base64')=>createHash('sha256').update(value).digest(format);
const pin='5c973981c0df08d6810dcd3c05c44021d3623cf9';
const base='814c41c4a7fc022df31cc2c8fc55f42890698a3f';
function official(name,expected) {
  const data=Buffer.from(read('marks/'+name+'.svg'));
  if(hash(data,'hex')!==expected) throw Error('Unexpected project mark');
  return 'data:image/svg+xml;base64,'+data.toString('base64');
}
const style=read('style.css');
const script=['route.cjs','trials.cjs','play.js'].map(read).join('\n;\n');
const art=scene();
const license=read('LICENSE')+'\n'+read('sample/LICENSE');
if(script.toLowerCase().includes('</script') || style.toLowerCase().includes('</style') ||
    license.includes('-->') || art.toLowerCase().includes('<script')) throw Error('Invalid source');
const parts={
  style,script,art,license,pin,base,JS:hash(script),CSS:hash(style),
  root:'https://github.com/ashlrai/phantom/blob/'+pin+'/',
  phantom:official('phantom','1917d65cc411186522e1ccacea4a461b7b04707ce0ab444a33abbc1a1d880bba'),
  world:official('world','90233aa370b1e1a8465e55e758c5397aeb5288f7f34cb7e1fc948e9bc58ceb91')
};
const output=read('page.html').replaceAll(/\{\{([a-zA-Z]+)\}\}/g,(_,key)=>{
  if(!Object.hasOwn(parts,key)) throw Error('Missing template value');
  return parts[key];
});
if(process.argv.length===2) {
  process.stdout.write(output);
} else if(process.argv.length===3 && process.argv[2]==='--write') {
  const target=new URL('../Lantern-Hill.html',import.meta.url);
  writeFileSync(target,output,{flag:'wx'});
  console.log('Open '+target.href);
} else {
  throw Error('Expected no arguments for stdout or --write for Lantern-Hill.html');
}
