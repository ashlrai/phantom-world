export async function request(path, body, token) {
  const res = await fetch('/api/' + path, {
    method: 'POST',
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(6000),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error || 'Room unavailable.'), { status: res.status });
  return data;
}

// Full snapshots make reconnection independent of deltas, browser clocks and
// local storage. No command is queued or retried after an ambiguous failure.
export function subscribe(token, { snapshot, offline, expired }) {
  let ended = false,
    controller,
    retry;
  async function stream() {
    let timer;
    controller = new AbortController();
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => controller.abort(), 6500);
    };
    try {
      arm();
      const res = await fetch('/api/stream', {
        headers: { Authorization: 'Bearer ' + token },
        signal: controller.signal,
      });
      if (res.status === 401) {
        ended = true;
        expired();
        return;
      }
      if (!res.ok) throw Error('Network unavailable.');
      let pending = '';
      for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
        const parts = (pending + chunk).split('\n');
        pending = parts.pop();
        for (const line of parts) {
          if (ended) return;
          snapshot(JSON.parse(line));
          arm();
        }
      }
    } catch (error) {
      if (error instanceof SyntaxError) console.error('Invalid room packet.');
    } finally {
      clearTimeout(timer);
      if (!ended) {
        try {
          offline();
        } catch {
          // A presentation callback must not stop transport recovery.
          console.error('Unable to show the offline room state.');
        }
        if (!ended) retry = setTimeout(start, 750);
      }
    }
  }
  function start() {
    if (ended) return;
    stream().catch(() => {
      // Last-resort protection without logging room or credential details.
      ended = true;
      console.error('Unable to recover the room stream.');
    });
  }
  start();
  return () => {
    ended = true;
    clearTimeout(retry);
    controller?.abort();
  };
}
