import { KK } from './kk';

export type Lang = 'ru' | 'kk';
let current: Lang = 'ru';
export const lang = () => current;

/** Переводит русскую строку на выбранный язык и подставляет значения вместо {имён}. Нет перевода — останется русский текст. */
export function tr(ru: string, vars?: Record<string, string | number>): string {
  const s = current === 'kk' ? KK[ru] ?? ru : ru;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

const CYR = /[А-Яа-яЁё]/;
/** Тексты и подписи из index.html: запоминаем русский оригинал, чтобы переключать язык туда и обратно */
let page: ((to: (ru: string) => string) => void)[] | null = null;
function collect() {
  page = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const node = n, raw = node.nodeValue ?? '', ru = raw.trim();
    if (CYR.test(ru)) page.push((to) => { node.nodeValue = raw.replace(ru, () => to(ru)); });
  }
  document.querySelectorAll('[aria-label]').forEach((el) => {
    const ru = el.getAttribute('aria-label')!;
    if (CYR.test(ru)) page!.push((to) => el.setAttribute('aria-label', to(ru)));
  });
}

/** Включает язык и переводит неизменную часть страницы. Первый вызов — до того, как интерфейс начал менять тексты. */
export function setLang(l: Lang) {
  if (!page) collect();
  current = l;
  document.documentElement.lang = l;
  for (const apply of page!) apply((ru) => tr(ru));
}
