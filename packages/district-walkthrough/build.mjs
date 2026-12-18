import { writeFileSync } from 'node:fs';
import { buildVisitor } from './visitor.mjs';
import { shared, withdrawn } from './capsule.mjs';

writeFileSync(new URL('index.html', import.meta.url), buildVisitor(shared, withdrawn));
writeFileSync(new URL('refreshed.html', import.meta.url), buildVisitor(withdrawn, withdrawn));
