/** Presentation only. Each automatic step reuses one program set, scene and
 * input controller. The forced High renderer has its own full-detail mesh. */
export const TIERS = Object.freeze(
  [
    { name: 'motion', cap: 104000 },
    { name: 'economy', cap: 196000 },
    { name: 'balanced', cap: 388000 },
    { name: 'clear', cap: 732000 },
    { name: 'sharp', cap: 1420000 },
  ].map(Object.freeze),
);

const START = 2;
const BLOCK = 12;
export function frameBudget(automatic, touch = false) {
  let target = 1000 / (touch ? 30 : 60);
  const samples = [];
  let level = START,
    changes = 0,
    recovery = 0,
    cooldown = 0;
  function change(next) {
    next = Math.max(0, Math.min(TIERS.length - 1, next));
    if (next === level) return;
    cooldown = next < level ? 6 : 3;
    level = next;
    changes++;
    recovery = 0;
    samples.length = 0;
  }
  function observe(ms) {
    if (!automatic || !Number.isFinite(ms) || ms <= 0 || ms >= 3000) return;
    if (cooldown > 0) {
      cooldown--;
      return;
    }
    samples.push(ms);
    // Severe stalls need a short exit. Ignore an isolated long task.
    if (level > 0 && samples.length >= 4) {
      let severe = 0;
      for (let i = samples.length - 4; i < samples.length; i++) if (samples[i] > target * 2.2) severe++;
      if (severe >= 3) {
        change(level - 2);
        return;
      }
    }
    if (samples.length < BLOCK) return;
    const sorted = samples.splice(0).sort((a, b) => a - b);
    const trimmed = sorted.slice(0, -1).reduce((sum, v) => sum + v, 0) / (BLOCK - 1);
    if (sorted[8] > target * 1.28 || trimmed > target * 1.2) {
      recovery = 0;
      change(level - 1);
      return;
    }
    // Wait six complete good blocks before trying one step up. A 60 Hz
    // desktop cannot report an interval much shorter than 16.67 ms.
    if (sorted[10] <= target * (touch ? 0.8 : 1.08) && trimmed <= target * (touch ? 0.74 : 1.04)) {
      if (++recovery >= 6) change(level + 1);
    } else recovery = 0;
  }
  return {
    observe,
    get limited() {
      return automatic && level < START;
    },
    get cap() {
      return automatic ? TIERS[level].cap : Infinity;
    },
    get tier() {
      return automatic ? TIERS[level].name : null;
    },
    get target() {
      return automatic ? target : null;
    },
    get changes() {
      return changes;
    },
    get stillCap() {
      return Math.max(TIERS[level].cap, touch ? TIERS[2].cap : TIERS[3].cap);
    },
    setTouch(next) {
      if (next === touch) return;
      touch = next;
      target = 1000 / (touch ? 30 : 60);
      recovery = cooldown = samples.length = 0;
    },
    clear() {
      level = START;
      changes = recovery = cooldown = 0;
      samples.length = 0;
    },
  };
}
