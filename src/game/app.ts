import { GameAudio } from '../audio';
import { Player, type Pose } from '../player/animate';
import { avatarSVG } from '../player/avatar';
import { CHARS } from '../player/characters';
import { Camera, cameraErrorText } from '../pose/camera';
import { PoseDetector } from '../pose/detector';
import { GestureTracker, type GestureEvent, type Landmark } from '../pose/gestures';
import { Preview } from '../pose/preview';
import { setLang, tr, type Lang } from '../i18n';
import { install, setupPwa } from '../pwa/register';
import { addTotals, unlockAchievements } from '../save/achievements';
import { claimDaily, dailyInfo } from '../save/daily';
import { completedMissions, refillMissions } from '../save/missions';
import { PARTY_SECONDS, PartyTable } from '../save/party';
import { takeCharacter, takeWorld } from '../save/shop';
import type { SaveStore } from '../save/store';
import { $, UI } from '../ui/ui';
import { medalSVG, PIN } from '../ui/icons';
import { dateKey } from '../util';
import { Effects } from '../world/effects';
import { km, type RouteEvent } from '../world/routes';
import { Stage } from '../world/stage';
import { powerColor, TrackView } from '../world/track';
import { worldById } from '../world/worlds';
import { laneX } from './balance';
import { bindInput } from './input';
import { Run, type RunEvent } from './run';

type State = 'boot' | 'menu' | 'shop' | 'rewards' | 'daily' | 'loading' | 'error' | 'calib' | 'count' | 'play' | 'pause' | 'lost' | 'over';
const POWER_NAME = { magnet: 'Магнит!', shield: 'Щит!', x2: 'Монеты ×2!' };
const IDLE: readonly State[] = ['shop', 'calib', 'count', 'loading', 'error', 'boot', 'menu', 'rewards', 'daily'];
/** Персонаж стоит лицом к игроку на фоне улицы */
const LOBBY: readonly State[] = ['menu', 'rewards', 'daily'];
const COUNT_MS = 800;
const LOST_MS = 1500;
/** «По очереди»: пауза между игроками и сколько ждать того, кто ушёл посреди хода */
const NEXT_SECONDS = 12;
const GONE_MS = 10_000;
/** Монеты за маршрут, пробежанный до конца */
const ROUTE_REWARD = 150;

/** Связывает всё вместе: экраны, забег, камеру, звук и сохранение. */
export class App {
  state: State = 'boot';
  run: Run;
  readonly gestures = new GestureTracker();
  private camera = false; // управление телом или клавишами
  /** Режим «По очереди» для доски и мероприятий */
  private party = false;
  private table: PartyTable;
  turnSeconds = PARTY_SECONDS;
  private nextTimer = 0;
  private stage: Stage;
  private player: Player;
  private track: TrackView;
  private fx: Effects;
  private audio: GameAudio;
  private ui = new UI();
  private cam = new Camera($<HTMLVideoElement>('video'));
  private detector = new PoseDetector();
  private preview = new Preview($<HTMLCanvasElement>('ovl'));
  private camAttempt = 0;
  private countTimer = 0;
  private walletAtStart = 0;
  private shopIdx = 0;
  private shopTab: 'chars' | 'worlds' = 'chars';
  private last = 0; private hudClock = 0;
  private wake: WakeLockSentinel | null = null;

  constructor(private store: SaveStore) {
    const s = store.data;
    refillMissions(s); store.commit();
    this.table = new PartyTable(store.storage, dateKey(new Date()));
    this.audio = new GameAudio(s);
    this.stage = new Stage($<HTMLCanvasElement>('game'));
    this.stage.setTimeOfDay(s.tod);
    this.stage.setWorld(s.world);
    this.stage.setGfx(s.gfx); this.gfxShown = s.gfx;
    this.player = new Player(this.stage.scene);
    this.track = new TrackView(this.stage.scene);
    this.fx = new Effects(this.stage.scene);
    this.run = this.newRun();
    this.bind();
    this.ui.settings(s); this.ui.meta(s);
  }
  private get s() { return this.store.data; }

  start() {
    this.ui.toggle('boot', false);
    if (dailyInfo(this.s).can) { this.state = 'daily'; this.ui.daily(this.s); this.ui.toggle('top', true); this.ui.show('pDaily'); }
    else this.toMenu();
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  // ==================== привязка ====================
  private bind() {
    const { ui } = this;
    ui.bind({
      playCamera: () => { this.party = false; void this.startCamera(); },
      party: () => this.startParty(), nextTurn: () => this.nextTurn(), switchCamera: () => void this.switchCamera(),
      clearParty: () => { this.table.clear(); this.toMenu(); },
      retryCamera: () => void this.startCamera(),
      playKeys: () => { this.closeCamera(); this.camera = false; this.beginRun(); },
      openShop: () => this.openShop(), openWorlds: () => { this.openShop(); this.shopTab = 'worlds'; this.renderShop(); }, openRewards: () => this.openRewards(),
      resume: () => this.resume(), recalibrate: () => this.calibrate(false),
      finish: () => (!this.run.active ? this.toMenu() : this.party ? this.endTurn() : this.gameOver()),
      menu: () => this.toMenu(), again: () => this.again(), pause: () => this.pause(),
      toggleMute: () => { this.s.mute = !this.s.mute; this.settingsChanged(); },
      settings: (c) => { Object.assign(this.s, c); this.settingsChanged(); },
      language: (l) => this.setLanguage(l),
      claim: () => { this.claim(); ui.rewards(this.s); }, claimAndMenu: () => { this.claim(); this.toMenu(); },
      install: () => void install(),
      shopPick: (i) => { this.shopIdx = i; this.renderShop(); },
      shopStep: (d) => { this.shopIdx = (this.shopIdx + d + CHARS.length) % CHARS.length; this.renderShop(); },
      shopTab: (t) => { this.shopTab = t; this.renderShop(); },
      shopBuy: () => this.buyCharacter(), shopWorld: (id) => this.buyWorld(id),
    }, () => { this.audio.unlock(); this.audio.sfx.click(); });
    window.addEventListener('pointerdown', () => this.audio.unlock(), { capture: true });

    const live = () => this.state === 'play';
    bindInput($('game'), {
      controllable: () => live() || this.state === 'count',
      move: (d) => this.run.setLane(this.run.lane + d, live()),
      jump: () => { if (live()) this.run.jump(); },
      duck: (on) => this.run.duck(on, live()),
      togglePause: () => (this.state === 'pause' ? this.resume() : this.pause()),
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); else void this.keepAwake(); });
    window.addEventListener('resize', () => this.updateInset());
    this.detector.onPose = (lm) => this.onPose(lm);
    this.cam.onLost = () => {
      this.detector.stop();
      if (!['play', 'count', 'calib', 'lost', 'pause'].includes(this.state) || !this.camera) return;
      this.finalize();
      this.fail('Камера отключилась. Проверь провод и попробуй снова. Монеты за забег сохранены.');
    };
    // Новая версия: в меню перезагружаемся сразу, а посреди забега — когда игрок вернётся в меню
    setupPwa((can) => ui.toggle('btnInstall', can), () => {
      if (['boot', 'menu', 'daily', 'shop', 'rewards'].includes(this.state)) location.reload();
      else this.updateReady = true;
    });
  }
  private settingsChanged() {
    this.store.commit(); this.ui.settings(this.s); this.audio.apply();
    if (this.gfxShown !== this.s.gfx) { this.gfxShown = this.s.gfx; this.stage.setGfx(this.s.gfx); }
    this.stage.setTimeOfDay(this.s.tod);
  }
  /** Язык переключают из меню и настроек, поэтому обновляем только их */
  private setLanguage(l: Lang) {
    this.s.lang = l; this.store.commit(); setLang(l);
    this.ui.relabel(); this.ui.settings(this.s); this.ui.meta(this.s); this.ui.lobby(this.s);
  }
  private gfxShown = '';
  private updateInset() {
    const p = this.state === 'menu' ? 'pMenu' : this.state === 'shop' ? 'pShop' : null;
    const i = p ? this.ui.insetFor(p) : { x: 0, y: 0 };
    this.stage.setInset(i.x, i.y);
  }

  // ==================== экраны ====================
  /** Вышла новая версия игры, ждём возвращения в меню */
  private updateReady = false;
  private toMenu() {
    this.stopCount(); this.finalize(); this.closeCamera(); this.party = false;
    if (this.updateReady) { location.reload(); return; } // забег уже сохранён
    this.state = 'menu';
    this.run = this.newRun();
    this.player.setCharacter(this.s.char);
    this.ui.playing(false, false); this.ui.toggle('top', true);
    this.audio.mood(false); this.ui.meta(this.s);
    this.ui.lobby(this.s); this.ui.show('pMenu', 'center', false);
    this.updateInset();
  }
  private openShop() {
    this.closeCamera(); this.party = false; this.run = this.newRun();
    this.state = 'shop'; this.shopTab = 'chars'; this.shopIdx = CHARS.findIndex((c) => c.id === this.s.char);
    this.ui.toggle('top', true); this.ui.show('pShop', 'left', false); this.renderShop();
  }
  private renderShop() { this.player.setCharacter(CHARS[this.shopIdx]!.id); this.ui.shop(this.s, this.shopIdx, this.shopTab); this.updateInset(); }
  private buyCharacter() {
    const c = CHARS[this.shopIdx]!, r = takeCharacter(this.s, c);
    if (r.bought) { this.audio.sfx.buy(); this.fx.burst(0, 1.4, 0.4, 16); this.ui.banner(avatarSVG(c), tr('{name} в команде!', { name: tr(c.name) }), 'Новый персонаж открыт'); }
    this.afterShop();
  }
  private buyWorld(id: string) {
    const w = worldById(id), r = takeWorld(this.s, w);
    if (r.bought) { this.audio.sfx.buy(); this.ui.banner(medalSVG(true), tr('Мир «{name}» открыт', { name: tr(w.name) }), 'Теперь можно бегать здесь'); }
    if (r.ok && this.stage.worldId !== w.id) this.stage.setWorld(w.id);
    this.afterShop();
  }
  private afterShop() { this.checkAchievements(); this.store.commit(); this.ui.meta(this.s); this.renderShop(); }
  private openRewards() { this.state = 'rewards'; this.updateInset(); this.ui.rewards(this.s); this.ui.show('pRew'); }
  private claim() {
    const d = claimDaily(this.s);
    if (!d) return;
    this.audio.sfx.reward();
    this.ui.banner(medalSVG(true), tr('Ежедневный бонус: день {n}', { n: ((d.day - 1) % 7) + 1 }), 'Возвращайся завтра за следующим', d.reward);
    this.checkAchievements(); this.store.commit(); this.ui.meta(this.s);
  }
  private fail(text: string) {
    this.stopCount(); this.state = 'error';
    this.ui.playing(false, false); this.ui.calibration(false); this.ui.cam('off'); this.ui.error(text); this.audio.mood(false);
  }

  // ==================== камера и поза ====================
  private async startCamera() {
    const id = ++this.camAttempt, stale = () => id !== this.camAttempt;
    this.camera = true; this.state = 'loading';
    this.updateInset(); this.ui.toggle('top', false); this.ui.show('pLoad');
    this.ui.loading('Разреши доступ к камере во всплывающем окне браузера.');
    try { await this.cam.open(this.s.camera); } catch (e) { if (!stale()) this.fail(cameraErrorText(e)); return; }
    if (stale()) { if (!this.camera) this.cam.close(); return; }
    $('camBox').style.aspectRatio = String(this.cam.aspect);
    this.ui.loading('Загружаю распознавание движений (около 20 МБ, только в первый раз)…');
    try { await this.detector.load(); } catch (e) {
      console.error(e);
      if (!stale()) { this.cam.close(); this.fail('Не удалось загрузить модель распознавания. При первом запуске нужен интернет: проверь подключение и попробуй снова.'); }
      return;
    }
    if (stale()) return;
    this.detector.focus.crowd = this.party;
    void this.detector.start(this.cam.video);
    this.calibrate(true);
  }
  /** Перебирает подключённые камеры: у доски их часто несколько. Выбор запоминается. */
  private async switchCamera() {
    const list = await this.cam.list(), i = list.findIndex((d) => d.deviceId === this.cam.deviceId);
    if (list.length < 2) return;
    this.s.camera = list[(i + 1) % list.length]!.deviceId; this.store.commit();
    this.detector.stop(); this.cam.close();
    await this.startCamera();
  }
  private closeCamera() {
    this.camAttempt++; this.detector.stop(); this.cam.close();
    this.gestures.calibrated = this.gestures.calibrating = false;
    this.ui.cam('off'); this.ui.calibration(false);
    void this.wake?.release(); this.wake = null;
  }
  private calibrate(fresh: boolean) {
    this.stopCount();
    if (fresh) { this.finalize(); this.run = this.newRun(); this.player.setCharacter(this.hero); }
    this.detector.focus.reset();
    this.ui.calibTitle(this.party && fresh ? tr('Игрок {n}: встань по центру и замри', { n: this.table.nextNumber }) : tr('Встань по центру и замри'));
    this.state = 'calib';
    this.gestures.startCalibration();
    this.ui.show(null); this.ui.playing(false, true); this.ui.cam('big'); this.ui.calibration(true, fresh);
    void this.cam.list().then((l) => { if (this.state === 'calib') this.ui.toggle('camSwitch', l.length > 1); });
    this.ui.calibStatus(this.gestures.calib);
    this.audio.mood(false, true); this.updateInset(); void this.keepAwake();
  }

  /** Точки тела от распознавателя (или синтетические — в отладке) */
  onPose(lm: Landmark[] | null) {
    if (!this.camera) return;
    const g = this.gestures, now = performance.now();
    g.quiet = this.run.opts.quiet;
    for (const e of g.process(lm, now, this.cam.aspect)) this.onGesture(e);
    this.preview.draw(lm, g);
    if (g.calibrating) this.ui.calibStatus(g.calib);
    const pose = !g.seenSince ? 'не вижу тебя' : g.squatting ? 'присед' : g.jumping ? (g.quiet ? 'руки вверх' : 'прыжок') : 'стоишь';
    this.ui.poseLabel(`${tr(pose)} · ${tr(['слева', 'центр', 'справа'][g.zone]!)}`, this.detector.fps);
  }
  private onGesture(e: GestureEvent) {
    const play = this.state === 'play';
    if (e.type === 'calibrated') { this.detector.focus.locked = true; this.audio.sfx.reward(); this.ui.calibration(false); this.run.setLane(1, false); this.countdown(); }
    else if (e.type === 'lane') { if (play || this.state === 'count') this.run.setLane(e.lane, play); }
    else if (e.type === 'duck') this.run.duck(e.on, play);
    else if (!play) return;
    else if (e.type === 'jump') this.run.jump();
    else this.run.countSquat();
  }
  private watchPresence(now: number) {
    const g = this.gestures;
    if (!this.camera || !g.calibrated) return;
    if (this.state === 'play' && now - g.lastSeen > LOST_MS) {
      this.state = 'lost'; this.run.duck(false, false); this.audio.mood(true, true); this.ui.show('pLost');
    } else if (this.state === 'lost' && g.seenSince && now - g.lastSeen < 400 && now - g.seenSince > 900) this.resume();
    else if (this.state === 'lost' && this.party && now - g.lastSeen > GONE_MS) this.endTurn();
  }
  /** Экран телефона не должен гаснуть, пока игрок стоит в двух метрах от него */
  private async keepAwake() {
    if (!this.camera || !this.cam.active || document.hidden || (this.wake && !this.wake.released)) return;
    try { this.wake = await navigator.wakeLock?.request('screen') ?? null; } catch { /* не поддерживается — не страшно */ }
  }

  // ==================== забег ====================
  /** В режиме «По очереди» каждый следующий играет новым персонажем */
  private get hero() { return this.party ? CHARS[(this.table.nextNumber - 1) % CHARS.length]!.id : this.s.char; }
  private newRun() {
    const s = this.s, r = new Run({ diff: this.party ? 'easy' : s.diff, free: this.party || s.free, quiet: s.quiet, camera: this.camera });
    r.onEvent = (e) => this.onRun(e);
    this.walletAtStart = s.coins;
    this.stage.route?.reset(); // каждый забег начинается с начала улицы
    return r;
  }
  private beginRun() {
    this.finalize(); this.run = this.newRun(); this.player.setCharacter(this.hero);
    if (this.camera) { this.gestures.relax(performance.now(), 3 * COUNT_MS); this.run.setLane(this.gestures.zone, false); }
    this.countdown();
  }
  // ---------- режим «По очереди» ----------
  private startParty() {
    this.party = true;
    void document.documentElement.requestFullscreen?.().catch(() => {});
    void this.startCamera();
  }
  private endTurn() {
    const { run } = this, { jumps, squats, steps } = run.stats;
    const turn = { n: this.table.nextNumber, char: this.player.id, score: run.score, jumps, squats, steps };
    this.stopCount(); this.state = 'over'; run.active = false; run.duck(false, false);
    const place = this.table.add(turn);
    this.audio.mood(false); if (place === 1) this.audio.sfx.reward(); else this.audio.sfx.over();
    this.ui.playing(false, this.camera); this.ui.cam('off'); this.ui.turn(this.table, turn, place);
    let left = NEXT_SECONDS;
    this.ui.nextIn(left);
    this.nextTimer = window.setInterval(() => { if (--left > 0) this.ui.nextIn(left); else this.nextTurn(); }, 1000);
  }
  /** Камера не выключается между игроками: следующему достаточно встать в кадр */
  private nextTurn() {
    clearInterval(this.nextTimer);
    if (!this.camera) this.beginRun();
    else if (this.cam.active) this.calibrate(true);
    else void this.startCamera();
  }

  private again() {
    if (!this.camera) this.beginRun();
    else if (this.cam.active && this.gestures.calibrated) this.beginRun();
    else void this.startCamera();
  }
  private resume() {
    if (this.camera) {
      if (!this.gestures.calibrated) return this.calibrate(false);
      this.run.duck(false, false);
      this.gestures.relax(performance.now(), 3 * COUNT_MS);
    }
    this.countdown();
  }
  private stopCount() { clearInterval(this.countTimer); clearInterval(this.nextTimer); this.ui.count(null); }
  private countdown() {
    this.stopCount(); this.state = 'count';
    this.ui.show(null); this.ui.playing(true, this.camera); this.ui.hud(this.run); this.ui.hearts(this.run); this.ui.route(this.stage.route);
    if (this.camera) this.ui.cam('small');
    this.audio.mood(true, true); this.updateInset();
    let n = 3;
    this.ui.count(n); this.audio.sfx.tick();
    this.countTimer = window.setInterval(() => {
      if (--n > 0) { this.ui.count(n); this.audio.sfx.tick(); return; }
      this.stopCount(); this.state = 'play';
      const first = !this.run.active, route = this.stage.route?.route;
      this.run.start();
      this.audio.mood(true); this.audio.sfx.go();
      if (first) this.ui.toast('Вперёд!');
      if (first && route) this.ui.banner(PIN, route.title, `${tr(route.from)} → ${tr(route.to)} · ${tr('{n} км', { n: km(route.length) })}`);
    }, COUNT_MS);
  }
  private pause() {
    if (this.state !== 'play' && this.state !== 'count') return;
    this.stopCount(); this.state = 'pause';
    this.audio.mood(true, true); this.ui.settings(this.s); this.ui.show('pPause');
    this.ui.toggle('btnRecal', this.camera);
  }

  /** Вибрация телефона, как кресло в 4D-кино. Браузеры без поддержки (iPhone) просто молчат. */
  private buzz(p: number | number[]) { if (this.s.vibrate && 'vibrate' in navigator) try { navigator.vibrate(p); } catch { /* не поддерживается */ } }

  private onRun(e: RunEvent) {
    const { audio: { sfx }, ui, fx, run } = this;
    const HAPTIC: Partial<Record<RunEvent['type'], number | number[]>> = { coin: 6, power: [25, 40, 25], shield: [60, 30, 60], hit: [90, 40, 160], jump: 14, duck: 14, step: 8 };
    const h = HAPTIC[e.type]; if (h) this.buzz(h);
    switch (e.type) {
      case 'coin': sfx.coin(); fx.burst(e.x, e.y, e.z, 5); break;
      case 'power': sfx.power(); fx.burst(e.x, 1, 0, 10, powerColor(e.kind)); ui.toast(POWER_NAME[e.kind]); break;
      case 'shield': sfx.shield(); this.stage.shake(); ui.toast('Щит спас!'); break;
      case 'hit':
        sfx.hit(); this.stage.shake(); ui.flash(); ui.hearts(run);
        if (!run.over) ui.toast(['Ой!', 'Бах!', 'Почти!'][run.stats.hits % 3]!);
        break;
      case 'over': this.gameOver(); break;
      case 'hint': ui.toast(e.text); break;
      default: sfx[e.type]();
    }
  }

  /** Пробежали мимо знаменитого места или добежали до конца улицы */
  private onRoute(e: RouteEvent) {
    const tracker = this.stage.route;
    if (!tracker) return;
    if (e.type === 'stop') { this.ui.banner(PIN, e.stop.name!, e.stop.fact ?? ''); this.buzz(20); return; }
    const r = tracker.route;
    let reward = 0;
    if (!this.party) {
      reward = ROUTE_REWARD;
      this.s.routes[r.theme] = (this.s.routes[r.theme] ?? 0) + 1;
      this.s.coins += reward; this.run.bonus += reward;
      this.store.commit();
    }
    this.audio.sfx.reward(); this.buzz([40, 40, 40, 40, 140]);
    this.fx.burst(0, 1.6, -1.5, 26); this.ui.toast('Финиш!');
    this.ui.banner(medalSVG(true), tr('Финиш — {place}!', { place: tr(r.to) }), `${tr(r.title)}: ${tr('{n} км', { n: km(r.length) })}. ${tr(r.finishFact)}`, reward);
    if (!this.party) this.checkAchievements();
  }

  private checkGoals() {
    const { run, s } = this;
    if (this.party) return; // чужие ходы не меняют личный прогресс
    for (const m of completedMissions(s, run.stats, this.camera, run.done)) {
      run.done.push(m.id); run.bonus += m.reward; s.coins += m.reward;
      this.audio.sfx.reward(); this.ui.banner(medalSVG(true), 'Задание выполнено', m.text, m.reward); this.store.commit();
    }
    this.checkAchievements();
  }
  private checkAchievements() {
    const { run, s } = this;
    const fresh = unlockAchievements(s, dateKey(new Date()), run.active ? { stats: run.stats, camera: this.camera } : null);
    for (const a of fresh) { if (run.active) run.bonus += a.reward; this.ui.banner(medalSVG(true), tr('Достижение: {name}', { name: tr(a.name) }), a.desc, a.reward); }
    if (fresh.length) { this.audio.sfx.reward(); this.store.commit(); }
  }

  /** Записывает забег в сохранение. Повторный вызов ничего не делает. */
  private finalize() {
    const { run, s } = this;
    if (!run.active) return;
    if (this.party) { run.active = false; return; }
    this.checkGoals();
    s.totals = { ...addTotals(s.totals, run.stats, this.camera), runs: s.totals.runs + 1 };
    run.active = false;
    s.coins += run.coins; s.best = Math.max(s.best, run.score);
    s.missions = s.missions.filter((id) => !run.done.includes(id));
    refillMissions(s, run.done);
    this.checkAchievements(); this.store.commit(); this.ui.meta(s);
  }
  private gameOver() {
    const prev = this.s.best;
    this.state = 'over'; this.audio.mood(false); this.audio.sfx.over();
    this.finalize();
    this.ui.playing(false, this.camera); this.ui.toggle('top', true);
    this.ui.over(this.run, this.s, this.s.coins - this.walletAtStart, this.run.score > prev, this.stage.route);
  }

  // ==================== кадр ====================
  private frame = (t: number) => {
    requestAnimationFrame(this.frame);
    const real = Math.min(0.25, Math.max(0, (t - this.last) / 1000)), dt = Math.min(0.05, real), time = t / 1000;
    this.last = t;
    const before = this.run.dist;
    let dz = 0;
    if (this.state === 'play') { this.run.update(dt); dz = this.run.dist - before; }
    else {
      if (this.state === 'over') { dz = 7 * dt; this.run.drift(dz); }
      if (this.state !== 'pause' && this.state !== 'lost') this.run.settle(dt);
    }
    const { run, state, player } = this, shop = state === 'shop', lobby = LOBBY.includes(state), frozen = state === 'pause' || state === 'lost';

    const pose: Pose | null = frozen ? null : IDLE.includes(state) ? 'idle' : run.y > 0.05 ? 'jump' : run.ducking ? 'duck' : 'run';
    player.update(dt, time, pose, dz ? dz / Math.max(dt, 0.001) : 0, run.opts.quiet);
    player.root.position.set(run.x, run.y, 0);
    player.root.rotation.y = shop ? Math.PI + time * 0.7 : lobby ? Math.PI + Math.sin(time * 0.8) * 0.25 : (laneX(run.lane) - run.x) * -0.25;
    player.root.visible = !(state === 'play' && run.invulnerable > 0 && Math.floor(run.invulnerable * 12) % 2);

    this.track.trams = this.stage.rails;
    this.track.sync(run.objects, time);
    this.fx.update(dt, run.shield && run.active, run.x, run.y);
    this.stage.render(real, dz, time, { px: run.x, ducking: run.ducking, shop, lobby, boost: state === 'play' ? run.speed - run.D.base : 0 });
    // события маршрута считаются только во время забега (после финиша трасса ещё катится)
    for (const e of this.stage.route?.drain() ?? []) if (this.state === 'play') this.onRoute(e);

    this.hudClock += dt;
    if (this.hudClock > 0.1) { this.hudClock = 0; if (this.state === 'play') { this.ui.hud(run); this.ui.route(this.stage.route); this.checkGoals(); if (this.party) this.ui.clock(this.turnSeconds - run.time); } }
    if (this.party && this.state === 'play' && run.time >= this.turnSeconds) this.endTurn();
    this.watchPresence(performance.now());
  };
}
