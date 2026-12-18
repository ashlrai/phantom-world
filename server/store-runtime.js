// Keep SQLite out of the default startup path, even on early Node 22.
// Only an explicitly requested saved room (or its test) loads the adapter.
export const requirement =
  'Saved rooms require built-in node:sqlite. Use Node 22.13.0 or newer with SQLite enabled.';

export async function loadStore() {
  try {
    await import('node:sqlite');
  } catch (error) {
    if (error.code === 'ERR_UNKNOWN_BUILTIN_MODULE') return null;
    throw error;
  }
  return import('./store.js');
}

export function busy(error) {
  // SQLite primary result codes SQLITE_BUSY and SQLITE_LOCKED. Extended
  // result codes have the same low byte on supported Node runtimes.
  return error?.code === 'ERR_SQLITE_ERROR' && [5, 6].includes(error.errcode & 255);
}
