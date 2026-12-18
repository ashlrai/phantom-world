// Repackage the local review as a single offline file with pinned scripts.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const read = (path,encoding='utf8')=>readFile(new URL(path,import.meta.url),encoding);
const hash=text=>"'sha256-"+createHash('sha256').update(text).digest('base64')+"'";
let html=await read('index.html');
const hashes=[];
for(const file of ['district.js','bench.js','review.js']){
  const js=await read(file);
  hashes.push(hash(js));
  html=html.replace('<script src="'+file+'"></script>',()=>'<script>'+js+'</script>');
}
const css=await read('review.css')+'\n'+await read('district.css');
html=html.replace('<link rel="stylesheet" href="review.css">\n<link rel="stylesheet" href="district.css">','<style>'+css+'</style>')
  .replace("style-src 'self'",'style-src '+hash(css)).replace("script-src 'self'",'script-src '+hashes.join(' '));
for(const [,file] of html.matchAll(/(?:src|srcset)="([^"]+)"/g)){
  const type=file.endsWith('svg')?'svg+xml':'webp';
  html=html.replace('"'+file+'"','"data:image/'+type+';base64,'+await read(file,'base64')+'"');
}
process.stdout.write(html);
