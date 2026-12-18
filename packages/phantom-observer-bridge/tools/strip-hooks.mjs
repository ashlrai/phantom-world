// Module hooks for regenerating conformance fixtures from a Phantom checkout.
// Node strips TypeScript types; `.js` specifiers resolve to sibling `.ts`
// sources. Readers that touch a host (coordination ledger, process table,
// metrics root) and the agent-bus framing used only by --frame are replaced by
// small modules, because the generator injects every input and never frames.
// readTail reads only the temporary files the generator passes explicitly.
// Phantom's own projection and CLI code compute every output.
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const STUBS = [
  /\/src\/core\/fleet\/coordination\.js$/,
  /\/src\/core\/fleet\/runs-live-workers\.js$/,
  /\/src\/core\/metrics\/loop-collect\.js$/,
  /\/src\/core\/fleet\/empty-cause\.js$/,
  /\/src\/core\/fleet\/jobs-ledger-dialect\.js$/,
  /\/src\/core\/decide\/fleet-triage\.js$/,
  /\/src\/core\/types\.js$/,
  /\/src\/core\/agents\/bus-identity\.js$/,
  /\/src\/core\/agents\/bus-cli-adapters\.js$/,
];
const STUB_SOURCE =
  'export const readFleetBoard = () => { throw Error("stubbed"); };\n' +
  'export const listLiveWorkers = async () => { throw Error("stubbed"); };\n' +
  'export const readTail = async (path) => { try { const { readFile } = await import("node:fs/promises");' +
  ' return { text: await readFile(path, "utf8"), truncated: false }; } catch { return null; } };\n' +
  'export const runsRoot = () => "/phantom-world-conformance/unused-runs-root";\n' +
  'export const ledgerEventName = () => null;\n' +
  'export const ledgerEventTs = () => null;\n' +
  'export const ledgerJobId = () => null;\n' +
  // --frame is never passed, so the bus vocabulary is empty and framing throws.
  'export const BUS_CLIS = [];\n' +
  'export const frameFleetClaimExecution = () => { throw Error("stubbed"); };\n';

export async function resolve(specifier, context, next) {
  if (context.parentURL?.startsWith('file:') && specifier.startsWith('.') && specifier.endsWith('.js')) {
    const target = new URL(specifier, context.parentURL);
    if (STUBS.some((rule) => rule.test(target.pathname))) {
      return { url: 'data:text/javascript,' + encodeURIComponent(STUB_SOURCE), shortCircuit: true };
    }
    const ts = fileURLToPath(target).replace(/\.js$/, '.ts');
    if (existsSync(ts)) return { url: pathToFileURL(ts).href, shortCircuit: true };
  }
  return next(specifier, context);
}
