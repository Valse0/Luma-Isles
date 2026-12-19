export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  html = '',
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

export function on(target: EventTarget, type: string, fn: (e: Event) => void): void {
  target.addEventListener(type, fn);
}

/** Compact profile text: a single number when constant, otherwise one number per night step. */
export function profileText(p: number | readonly number[] | undefined): string {
  if (p === undefined) return '0';
  if (typeof p === 'number') return String(p);
  return p.every((v) => v === p[0]) ? String(p[0]) : p.join('·');
}
