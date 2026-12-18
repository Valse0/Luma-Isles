/**
 * Deterministic equal split with overflow ("water filling") on whole energy units.
 *
 * Every draw gets an equal share, but never more than its cap. Whatever a capped
 * draw cannot take overflows to the others. When fewer units remain than draws,
 * the leftover units go one by one to the earliest draws in the given order.
 * No randomness: the same inputs always give the same split.
 */
export function waterFill(total: number, caps: readonly number[]): number[] {
  const out: number[] = new Array<number>(caps.length).fill(0);
  let remaining = Math.max(0, Math.floor(total));
  let active: number[] = [];
  for (let i = 0; i < caps.length; i++) if (caps[i] > 0) active.push(i);

  while (remaining > 0 && active.length > 0) {
    const share = Math.floor(remaining / active.length);
    if (share === 0) {
      // Fewer units than draws: hand them out in order, one each.
      for (const i of active) {
        if (remaining === 0) break;
        out[i] += 1;
        remaining -= 1;
      }
      break;
    }
    const next: number[] = [];
    for (const i of active) {
      const give = Math.min(share, caps[i] - out[i]);
      out[i] += give;
      remaining -= give;
      if (out[i] < caps[i]) next.push(i);
    }
    active = next;
  }
  return out;
}
