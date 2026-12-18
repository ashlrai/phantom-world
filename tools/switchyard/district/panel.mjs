// Build-time panel for a sibling's offline document. No review entry or fixtures.
import { readFile } from 'node:fs/promises';
const read = (name, encoding='utf8') => readFile(new URL(name, import.meta.url), encoding);

export async function foundryPanel() {
  const page = await read('index.html');
  const start = page.indexOf('<section id="district"');
  const end = page.indexOf('</section>', start);
  if (start < 0 || end < start) throw Error('Missing Foundry panel');
  let markup = page.slice(start, end + '</section>'.length);
  for (let camera=0; camera<3; camera++) {
    for (let stage=0; stage<4; stage++) {
      for (const size of ['', '-small']) {
        const file = 'plates/' + camera + '-' + stage + size + '.webp';
        const bytes = await read(file, 'base64');
        markup = markup.replace('"'+file+'"', '"data:image/webp;base64,'+bytes+'"');
      }
    }
  }
  if (markup.includes('plates/')) throw Error('Unexpected art reference');
  return { markup, css: await read('district.css'), script: await read('district.js') };
}
