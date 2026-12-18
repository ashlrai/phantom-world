const signals = ['SIGINT', 'SIGTERM'];

export function stopOnSignals({ stop, timer, runtime = process, report = console.error }) {
  let stopping = false;
  async function shutdown() {
    if (stopping) return;
    stopping = true;
    clearInterval(timer);
    try {
      await stop();
    } catch {
      runtime.exitCode = 1;
      report('Unable to stop the room service cleanly.');
    } finally {
      for (const signal of signals) runtime.off(signal, shutdown);
    }
  }
  for (const signal of signals) runtime.on(signal, shutdown);
}
