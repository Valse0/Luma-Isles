import { en } from './en';
import { tr } from './tr';

export type Lang = 'tr' | 'en';
export type StrKey = keyof typeof en;

export const LANGS: readonly Lang[] = ['tr', 'en'];
const dicts: Record<Lang, Record<string, string>> = { en, tr };

let current: Lang = 'en';

export function setLang(l: Lang): void {
  current = l;
}

export function getLang(): Lang {
  return current;
}

/** Picks a supported language from a browser locale like "tr-TR"; English otherwise. */
export function detectLang(locale?: string): Lang {
  const base = (locale ?? '').toLowerCase().split('-')[0];
  return (LANGS as readonly string[]).includes(base) ? (base as Lang) : 'en';
}

export type Params = Record<string, string | number>;

export function format(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}

export function t(key: StrKey, params?: Params): string {
  return format(dicts[current][key] ?? dicts.en[key] ?? key, params);
}

/** Lookup for keys built at run time (level names). Falls back to English, then to the fallback. */
export function tDyn(key: string, fallback: string, params?: Params): string {
  return format(dicts[current][key] ?? dicts.en[key] ?? fallback, params);
}

export const levelName = (id: number): string => tDyn(`level.${id}.name`, `#${id}`);
export const levelHint = (id: number): string => tDyn(`level.${id}.hint`, '');
