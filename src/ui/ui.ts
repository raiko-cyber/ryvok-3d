import type { Run } from '../game/run';
import type { PowerKind } from '../game/spawner';
import { MAGNET_TIME, X2_TIME, type Difficulty } from '../game/balance';
import { avatarSVG } from '../player/avatar';
import { charById, CHARS } from '../player/characters';
import { lang, tr, type Lang } from '../i18n';
import type { CalibHint } from '../pose/gestures';
import { ACHIEVEMENTS } from '../save/achievements';
import { DAILY, dailyInfo } from '../save/daily';
import { missionById, needsCamera } from '../save/missions';
import { PartyTable, type Turn } from '../save/party';
import type { SaveData } from '../save/store';
import { fmtTime } from '../util';
import type { Gfx } from '../world/look';
import type { TimeOfDay } from '../world/stage';
import { km, ROUTES, type RouteTracker } from '../world/routes';
import { WORLDS } from '../world/worlds';
import { COIN, heartSVG, LOCK, medalSVG, POWER_ICON, worldSVG } from './icons';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const PANELS = ['pMenu', 'pSet', 'pShop', 'pRew', 'pDaily', 'pLoad', 'pErr', 'pPause', 'pLost', 'pOver', 'pTurn'] as const;
export type Panel = (typeof PANELS)[number];

const CALIB_TEXT: Record<CalibHint, string> = {
  starting: 'Секунду, настраиваюсь…',
  nobody: 'Не вижу тебя — встань перед камерой',
  farther: 'Отойди дальше: нужны голова, плечи и бёдра',
  closer: 'Подойди чуть ближе',
  'center-right': 'Сдвинься правее, к центру кадра',
  'center-left': 'Сдвинься левее, к центру кадра',
  still: 'Стой ровно и замри',
  hold: 'Отлично, замри…',
};

export interface Actions {
  playCamera(): void; playKeys(): void; openShop(): void; openWorlds(): void; openRewards(): void;
  retryCamera(): void; resume(): void; recalibrate(): void; finish(): void; menu(): void; again(): void;
  party(): void; nextTurn(): void; clearParty(): void; switchCamera(): void;
  pause(): void; toggleMute(): void; claim(): void; claimAndMenu(): void; install(): void;
  shopPick(i: number): void; shopStep(d: number): void; shopBuy(): void; shopWorld(id: string): void; shopTab(t: 'chars' | 'worlds'): void;
  language(l: Lang): void;
  settings(change: Partial<Pick<SaveData, 'diff' | 'gfx' | 'tod' | 'vibrate' | 'quiet' | 'free' | 'music' | 'sfx'>>): void;
}

/** Вся работа с DOM. Игровых решений не принимает: нажатия уходят в actions. */
export class UI {
  private cache = new Map<string, string>();
  private bannerQueue: [string, string, string, number][] = [];
  private bannerBusy = false;
  private powerSig = '';

  bind(a: Actions, onTap: () => void) {
    const on = (ids: string, f: () => void) => { for (const id of ids.split(' ')) $(id).addEventListener('click', () => { onTap(); f(); }); };
    on('btnCam', a.playCamera); on('btnKeys btnErrKeys calibSkip btnLoadKeys', a.playKeys);
    on('btnParty', a.party); on('btnNext', a.nextTurn); on('btnPartyEnd', a.menu); on('btnPartyClear', a.clearParty); on('camSwitch', a.switchCamera);
    on('btnShop whoBtn btnOverShop', a.openShop); on('btnRew', a.openRewards);
    on('btnWorlds', a.openWorlds); on('btnSet', () => this.show('pSet')); on('setBack', a.menu);
    on('btnErrRetry', a.retryCamera); on('btnResume', a.resume); on('btnRecal', a.recalibrate);
    on('btnMenu1 btnMenu2', a.finish); on('btnMenu3 shopBack rewBack', a.menu); on('btnAgain', a.again);
    on('pauseBtn', a.pause); on('soundBtn', a.toggleMute); on('btnInstall', a.install);
    on('langBtn', () => a.language(lang() === 'ru' ? 'kk' : 'ru'));
    document.querySelectorAll<HTMLInputElement>('input[name=lang]').forEach((r) => r.addEventListener('change', () => { a.language(r.value as Lang); onTap(); }));
    on('claimBtn', a.claim); on('claimBtn2', a.claimAndMenu);
    on('prevC', () => a.shopStep(-1)); on('nextC', () => a.shopStep(1)); on('cBuy', a.shopBuy);
    on('tabChars', () => a.shopTab('chars')); on('tabWorlds', () => a.shopTab('worlds'));
    const pickFrom = (id: string, sel: string, f: (b: HTMLElement) => void) => $(id).addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>(sel); if (b) { onTap(); f(b); }
    });
    pickFrom('avas', '[data-i]', (b) => a.shopPick(Number(b.dataset.i)));
    pickFrom('worlds', '[data-w]', (b) => a.shopWorld(b.dataset.w!));
    const check = (id: string, key: 'quiet' | 'free' | 'music' | 'sfx' | 'vibrate') => $(id).addEventListener('change', (e) => { a.settings({ [key]: (e.target as HTMLInputElement).checked }); onTap(); });
    check('optQuiet', 'quiet'); check('optFree', 'free'); check('optVibe', 'vibrate');
    check('optMusic', 'music'); check('pauseMusic', 'music'); check('optSfx', 'sfx'); check('pauseSfx', 'sfx');
    document.querySelectorAll<HTMLInputElement>('input[name=diff]').forEach((r) => r.addEventListener('change', () => { a.settings({ diff: r.value as Difficulty }); onTap(); }));
    document.querySelectorAll<HTMLInputElement>('input[name=gfx]').forEach((r) => r.addEventListener('change', () => { a.settings({ gfx: r.value as Gfx }); onTap(); }));
    document.querySelectorAll<HTMLInputElement>('input[name=tod]').forEach((r) => r.addEventListener('change', () => { a.settings({ tod: r.value as TimeOfDay }); onTap(); }));
  }

  // ---------- общие ----------
  toggle(id: string, visible: boolean) { $(id).classList.toggle('hidden', !visible); }

  show(id: Panel | null, pos: 'center' | 'left' = 'center', shade = true) {
    for (const p of PANELS) this.toggle(p, p === id);
    $('ov').className = id ? `${pos === 'left' ? 'left' : ''} ${shade ? 'shade' : ''}` : 'hidden';
    if (id) { $(id).scrollTop = 0; $('toast').classList.remove('on'); }
  }
  /** Насколько сдвинуть сцену, чтобы карточка не закрывала персонажа */
  insetFor(id: Panel): { x: number; y: number } {
    const r = $(id).getBoundingClientRect(), W = innerWidth, H = innerHeight;
    if (id === 'pMenu') return { x: 0, y: -H * 0.13 };
    if (r.width < W * 0.7) return { x: Math.min(r.right / 2, W * 0.3), y: 0 };
    return { x: 0, y: -Math.min(r.height / 2, H * 0.32) };
  }
  /** Язык сменился: надписи, которые не меняются сами, показать заново */
  relabel() { this.cache.clear(); }
  toast(text: string) { const el = $('toast'); el.textContent = tr(text); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }

  banner(icon: string, title: string, text: string, reward = 0) {
    this.bannerQueue.push([icon, tr(title), tr(text), reward]);
    if (!this.bannerBusy) this.nextBanner();
  }
  private nextBanner() {
    const b = this.bannerQueue.shift();
    this.bannerBusy = !!b;
    if (!b) return;
    $('bIcon').innerHTML = b[0]; $('bTitle').textContent = b[1]; $('bText').textContent = b[2]; $('bRew').innerHTML = b[3] ? `+${b[3]} ${COIN}` : '';
    $('banner').classList.add('on');
    setTimeout(() => { $('banner').classList.remove('on'); setTimeout(() => this.nextBanner(), 400); }, 2600);
  }

  meta(s: SaveData) {
    const c = charById(s.char);
    $('wallet').textContent = String(s.coins); $('bestMenu').textContent = String(s.best);
    $('whoAva').innerHTML = $('hudAva').innerHTML = avatarSVG(c); $('whoName').textContent = tr(c.name);
    this.toggle('rewDot', dailyInfo(s).can);
  }
  /** Главный экран: задания сбоку */
  lobby(s: SaveData) {
    $('lobbyMis').innerHTML = s.missions.map((id) => missionById(id)!).map((m) => `<li><span>${tr(m.text)}</span><em>+${m.reward} ${COIN}</em></li>`).join('');
  }
  settings(s: SaveData) {
    document.querySelectorAll<HTMLInputElement>('input[name=lang]').forEach((r) => { r.checked = r.value === s.lang; });
    document.querySelectorAll<HTMLInputElement>('input[name=diff]').forEach((r) => { r.checked = r.value === s.diff; });
    document.querySelectorAll<HTMLInputElement>('input[name=gfx]').forEach((r) => { r.checked = r.value === s.gfx; });
    document.querySelectorAll<HTMLInputElement>('input[name=tod]').forEach((r) => { r.checked = r.value === s.tod; });
    $<HTMLInputElement>('optVibe').checked = s.vibrate;
    const set = (id: string, v: boolean) => { $<HTMLInputElement>(id).checked = v; };
    set('optQuiet', s.quiet); set('optFree', s.free);
    set('optMusic', s.music); set('pauseMusic', s.music); set('optSfx', s.sfx); set('pauseSfx', s.sfx);
    $('soundWave').style.opacity = s.mute ? '.15' : '1';
    $('soundBtn').setAttribute('aria-pressed', String(!s.mute));
  }

  // ---------- забег ----------
  private text(id: string, v: string) { if (this.cache.get(id) !== v) { this.cache.set(id, v); $(id).textContent = v; } }
  hud(r: Run) {
    this.text('score', String(r.score)); this.text('coins', String(r.coins)); this.text('dist', String(Math.floor(r.dist)));
    this.text('sJ', String(r.stats.jumps)); this.text('sS', String(r.stats.squats)); this.text('sT', String(r.stats.steps)); this.text('sTime', fmtTime(r.stats.time));
    const list: [PowerKind, number][] = [];
    if (r.shield) list.push(['shield', 1]);
    if (r.magnet > 0) list.push(['magnet', r.magnet / MAGNET_TIME]);
    if (r.x2 > 0) list.push(['x2', r.x2 / X2_TIME]);
    const sig = list.map((l) => l[0]).join();
    if (sig !== this.powerSig) { this.powerSig = sig; $('pus').innerHTML = list.map(([k]) => `<div class="pu" data-k="${k}">${POWER_ICON[k]}<i></i></div>`).join(''); }
    for (const [k, f] of list) $('pus').querySelector<HTMLElement>(`[data-k=${k}] i`)!.style.width = Math.round(f * 100) + '%';
  }
  /** Табличка маршрута: куда бежим, что впереди и сколько осталось */
  route(t: RouteTracker | null) {
    this.toggle('route', !!t);
    if (!t) return;
    const n = t.next(), r = t.route;
    this.text('rTitle', `${tr(r.title)}${t.lap ? ` · ${tr('круг {n}', { n: t.lap + 1 })}` : ''}`);
    this.text('rNext', tr(n.name));
    this.text('rLeft', n.left >= 1000 ? tr('{n} км', { n: km(n.left) }) : tr('{n} м', { n: Math.max(0, Math.round(n.left / 10) * 10) }));
    $('rBar').style.width = (t.progress * 100).toFixed(1) + '%';
    const sig = r.theme;
    if (this.cache.get('rMarks') !== sig) { this.cache.set('rMarks', sig); $('rMarks').innerHTML = t.marks.map((f) => `<s style="left:${(f * 100).toFixed(1)}%"></s>`).join(''); }
  }
  hearts(r: Run) { this.cache.delete('clock'); $('hearts').innerHTML = r.opts.free ? `<span class="sub">${tr('режим тренировки')}</span>` : [0, 1, 2].map((i) => heartSVG(i < r.lives)).join(''); }
  playing(on: boolean, camera: boolean) { this.toggle('hud', on); this.toggle('stats', on && camera); this.toggle('top', false); }
  /** Обратный отсчёт хода вместо сердечек */
  clock(left: number) { const t = `<span class="clock ${left <= 10 ? 'hurry' : ''}">${fmtTime(Math.ceil(left))}</span>`; if (this.cache.get('clock') !== t) { this.cache.set('clock', t); $('hearts').innerHTML = t; } }
  flash() { const f = $('flash'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 60); }
  count(n: number | null) { this.toggle('count', n !== null); if (n !== null) $('count').textContent = String(n); }

  // ---------- камера ----------
  cam(mode: 'off' | 'big' | 'small') { this.toggle('cam', mode !== 'off'); $('cam').classList.toggle('big', mode === 'big'); }
  calibTitle(t: string) { this.text('calibTitle', t); }
  calibration(on: boolean, canSkip = true) { if (!on) this.toggle('camSwitch', false); this.toggle('calibUI', on); this.toggle('calibSkip', on && canSkip); }
  calibStatus(c: { hint: CalibHint; progress: number }) { this.text('calibHint', tr(CALIB_TEXT[c.hint])); $('calibBar').style.width = Math.round(c.progress * 100) + '%'; }
  poseLabel(text: string, fps: number) { this.text('poseTxt', text); this.text('fps', fps ? tr('{n} к/с', { n: fps }) : ''); }
  loading(text: string) { $('loadTxt').textContent = tr(text); }
  error(text: string) { $('errTxt').textContent = tr(text); this.show('pErr'); }

  // ---------- магазин ----------
  shop(s: SaveData, idx: number, tab: 'chars' | 'worlds') {
    const c = CHARS[idx]!, own = s.owned.includes(c.id);
    $('tabChars').classList.toggle('on', tab === 'chars'); $('tabWorlds').classList.toggle('on', tab === 'worlds');
    this.toggle('shopChars', tab === 'chars'); this.toggle('shopWorlds', tab === 'worlds');
    $('cName').textContent = tr(c.name); $('cDesc').textContent = tr(c.desc);
    const btn = $<HTMLButtonElement>('cBuy');
    if (own) { btn.textContent = tr(s.char === c.id ? 'Выбран' : 'Выбрать'); btn.disabled = s.char === c.id; }
    else { btn.innerHTML = s.coins >= c.price ? tr('Купить за {n}', { n: `${c.price} ${COIN}` }) : tr('{n} — не хватает {m}', { n: `${c.price} ${COIN}`, m: c.price - s.coins }); btn.disabled = s.coins < c.price; }
    $('avas').innerHTML = CHARS.map((x, i) => {
      const o = s.owned.includes(x.id);
      return `<button data-i="${i}" class="${i === idx ? 'on' : ''} ${o ? '' : 'lock'}" aria-label="${o ? tr(x.name) : tr('{name}, {n} монет', { name: tr(x.name), n: x.price })}">${avatarSVG(x)}${o ? '' : `<span class="lk">${LOCK}</span>`}</button>`;
    }).join('');
    $('worlds').innerHTML = WORLDS.map((w) => {
      const o = s.worlds.includes(w.id), sel = s.world === w.id;
      const note = sel ? tr('Выбран') : o ? tr('Нажми, чтобы выбрать') : `${COIN} ${w.price} — ${s.coins < w.price ? tr('не хватает {n}', { n: w.price - s.coins }) : tr('купить')}`;
      const r = w.theme ? ROUTES[w.theme] : null, done = r ? s.routes[r.theme] ?? 0 : 0;
      const street = r ? `<small>${tr(r.title)} · ${tr('{n} км', { n: km(r.length) })}${done ? ` · ${tr('пройден')} ✓` : ''}</small>` : '';
      return `<button class="world ${sel ? 'on' : ''}" data-w="${w.id}">${worldSVG(w)}<div><b>${tr(w.name)}</b>${street}<span>${note}</span></div></button>`;
    }).join('');
  }

  // ---------- награды ----------
  private days(s: SaveData) {
    const d = dailyInfo(s), week = Math.floor((d.day - 1) / 7) * 7;
    return DAILY.map((v, i) => {
      const n = week + i + 1, got = d.can ? n < d.day : n <= d.day;
      return `<div class="day ${got ? 'got' : ''} ${d.can && n === d.day ? 'now' : ''}">${tr('День {n}', { n: i + 1 })}<b>${v}</b></div>`;
    }).join('');
  }
  daily(s: SaveData) { $('days2').innerHTML = this.days(s); $('claimBtn2').innerHTML = tr('Забрать {n}', { n: `${dailyInfo(s).reward} ${COIN}` }); }
  rewards(s: SaveData) {
    const d = dailyInfo(s), t = s.totals;
    $('days').innerHTML = this.days(s);
    $<HTMLButtonElement>('claimBtn').disabled = !d.can;
    $('claimBtn').innerHTML = d.can ? tr('Забрать {n}', { n: `${d.reward} ${COIN}` }) : tr('Уже получено сегодня');
    $('missions').innerHTML = s.missions.map((id) => missionById(id)!).map((m) => `<div class="mis"><div class="t"><span>${tr(m.text)}</span><em>+${m.reward} ${COIN}</em></div><small>${tr(needsCamera(m) ? 'нужна камера' : 'с камерой или без')}</small></div>`).join('');
    $('achCount').textContent = tr('{a} из {b}', { a: ACHIEVEMENTS.filter((a) => s.ach[a.id]).length, b: ACHIEVEMENTS.length });
    $('achs').innerHTML = ACHIEVEMENTS.map((a) => `<div class="ach ${s.ach[a.id] ? '' : 'off'}">${medalSVG(!!s.ach[a.id])}<div><b>${tr(a.name)}</b><span>${tr(a.desc)} · +${a.reward}</span></div></div>`).join('');
    $('totals').innerHTML = tiles([[t.jumps, 'прыжков'], [t.squats, 'приседаний'], [t.steps, 'шагов в сторону'], [tr('{n} км', { n: (t.dist / 1000).toFixed(1).replace('.', ',') }), 'дистанция'], [fmtTime(t.time), 'в движении'], [t.runs, 'забегов']]);
  }

  // ---------- режим «По очереди» ----------
  turn(table: PartyTable, t: Turn, place: number) {
    const all = table.ranking;
    $('tTitle').textContent = place === 1 && all.length > 1 ? tr('Игрок {n} — новый лидер!', { n: t.n }) : tr('Игрок {n}: {p}-е место из {all}', { n: t.n, p: place, all: all.length });
    $('tAva').innerHTML = avatarSVG(charById(t.char)); $('tScore').textContent = String(t.score);
    $('tStats').textContent = tr('прыжки {j} · приседы {s} · шаги {t}', { j: t.jumps, s: t.squats, t: t.steps });
    const rows = all.slice(0, 5).map((x, i) => [x, i + 1] as const);
    if (place > 5) rows[4] = [t, place];
    $('tRank').innerHTML = rows.map(([x, p]) => `<li class="${x === t ? 'me' : ''}"><i>${p}</i><span class="ava">${avatarSVG(charById(x.char))}</span>${tr('Игрок {n}', { n: x.n })}<b>${x.score}</b></li>`).join('');
    this.show('pTurn');
  }
  nextIn(s: number) { this.text('btnNext', `${tr('Следующий игрок')} · ${s}`); }

  // ---------- конец забега ----------
  over(r: Run, s: SaveData, earned: number, record: boolean, route: RouteTracker | null = null) {
    const t = r.stats, cam = r.opts.camera;
    const street: [string, string][] = route ? [[route.lap ? tr(route.lap % 10 >= 2 && route.lap % 10 <= 4 && (route.lap < 12 || route.lap > 14) ? '{n} раза' : '{n} раз', { n: route.lap }) : tr('{a} из {b} км', { a: km(route.pos), b: km(route.route.length) }), route.lap ? tr('{street} целиком', { street: tr(route.route.title) }) : route.route.title]] : [];
    $('overTitle').textContent = tr(record ? 'Новый рекорд!' : 'Забег окончен');
    $('oScore').textContent = String(r.score);
    $('oEarn').innerHTML = `+${earned} ${COIN}`;
    $('oBest').textContent = tr('Рекорд: {best} · сложность «{diff}» · в кошельке {coins}', { best: s.best, diff: tr(r.D.name), coins: s.coins });
    const kcal = Math.round(t.jumps * 0.25 + t.squats * 0.35 + t.steps * 0.12 + (t.time / 60) * 3);
    $('oGrid').style.gridTemplateColumns = cam ? 'repeat(auto-fit,minmax(140px,1fr))' : '';
    $('oGrid').innerHTML = tiles(cam
      ? [[t.jumps, r.opts.quiet ? 'руки вверх' : 'прыжков'], [t.squats, 'приседаний'], [t.steps, 'шагов в сторону'], [fmtTime(t.time), 'в движении'], ['≈ ' + kcal, 'ккал, примерно'], [tr('{n} м', { n: Math.floor(r.dist) }), tr('и {n} монет', { n: r.coins })]]
      : [[tr('{n} м', { n: Math.floor(r.dist) }), 'пробежено'], [r.coins, 'монет'], [t.pu, 'бонусов'], [fmtTime(r.time), 'время']]) + tiles(street, 'tile wide');
    $('oMis').innerHTML = r.done.length ? `<h3>${tr('Выполненные задания')}</h3>` + r.done.map((id) => missionById(id)!).map((m) => `<div class="mis"><div class="t"><span>${tr(m.text)}</span><em>+${m.reward} ${COIN}</em></div></div>`).join('') : '';
    $('oNote').textContent = tr(cam ? 'Калории — грубая оценка по числу движений и времени, не медицинский расчёт.' : 'Без камеры упражнения не засчитываются. Включи камеру, чтобы выполнять задания на прыжки и приседы.');
    this.show('pOver');
  }
}
const tiles = (list: [string | number, string][], cls = 'tile') => list.map(([b, t]) => `<div class="${cls}"><b>${b}</b><span>${tr(t)}</span></div>`).join('');
