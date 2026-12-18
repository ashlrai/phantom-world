import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';

if (process.argv.length!==2) throw Error('No arguments expected. Build in a fresh working directory.');
const source=name=>new URL(name,import.meta.url);
const read=name=>readFileSync(source(name),'utf8').replaceAll('\r\n','\n');
const edition=(file,...args)=>execFileSync(process.execPath,[fileURLToPath(source(file)),...args],
  {timeout:30000,maxBuffer:2*1024*1024,windowsHide:true});
const css=read('routes.css');
const digest=createHash('sha256').update(css).digest('base64');
function page(title,file) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'sha256-${digest}'; connect-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>${title} · Phantom World</title>
<style>${css}</style>
</head>
<body>
${read(file)}</body>
</html>
`;
}

// Use only normal offline builders. No release input, observer or public check.
const trips={
  'First-Shift.html':edition('../../first-shift/build.mjs','--stdout'),
  'First-Shift-Queue.html':edition('../../first-shift/queue/build.mjs','--stdout'),
  'Local-Co-op.html':page('Local co-op setup','desks.html'),
  'Twin-Shift.html':edition('../../twin-shift/build.mjs'),
  'Lantern-Hill.html':edition('../lantern-hill/build.mjs'),
  'LICENSE.txt':read('../../../LICENSE')
};
const start=page('Choose a route','start.html');
const folder=resolve('Phantom-World-Offline');
mkdirSync(folder);
const sub=join(folder,'Trips');
mkdirSync(sub);
for (const [name,data] of Object.entries(trips)) writeFileSync(join(sub,name),data,{flag:'wx'});
writeFileSync(join(folder,'START.html'),start,{flag:'wx'});
console.log('Open '+join(folder,'START.html'));
