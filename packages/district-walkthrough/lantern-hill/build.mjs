import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {scene} from './scene.mjs';

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n');
const hash=value=>createHash('sha256').update(value).digest('base64');
const pin='5c973981c0df08d6810dcd3c05c44021d3623cf9';
const base='814c41c4a7fc022df31cc2c8fc55f42890698a3f';
function official(name,blob) {
  const data=Buffer.from(read('marks/'+name+'.svg'));
  const check=createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex');
  if(check!==blob) throw Error('Unexpected project mark');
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
  phantom:official('phantom','c68cf235e4929390ec9a2e88c401724d6a52f911'),
  world:official('world','3b8b4cbd74b9dd2da598b3d67a69e564aea25bd1')
};
const output=read('page.html').replaceAll(/\{\{([a-zA-Z]+)\}\}/g,(_,key)=>{
  if(!Object.hasOwn(parts,key)) throw Error('Missing template value');
  return parts[key];
});
process.stdout.write(output);
