import { GameAudio } from '../audio';
import { Player, type Pose } from '../player/animate';
import { avatarSVG } from '../player/avatar';
import { CHARS } from '../player/characters';
import { Camera, cameraErrorText } from '../pose/camera';
import { PoseDetector } from '../pose/detector';
import { GestureTracker, type GestureEvent, type Landmark } from '../pose/gestures';
import { Preview } from '../pose/preview';
import { install, setupPwa } from '../pwa/register';
import { addTotals, unlockAchievements } from '../save/achievements';
import { claimDaily, dailyInfo } from '../save/daily';
import { completedMissions, refillMissions } from '../save/missions';
import { takeCharacter, takeWorld } from '../save/shop';
import type { SaveStore } from '../save/store';
import { $, UI } from '../ui/ui';
import { medalSVG } from '../ui/icons';
import { dateKey } from '../util';
import { Effects } from '../world/effects';
import { Stage } from '../world/stage';
import { powerColor, TrackView } from '../world/track';
import { worldById } from '../world/worlds';
import { laneX } from './balance';
import { bindInput } from './input';
import { Run, type RunEvent } from './run';

type State = 'boot' | 'menu' | 'shop' | 'rewards' | 'daily' | 'loading' | 'error' | 'calib' | 'count' | 'play' | 'pause' | 'lost' | 'over';
const POWER_NAME = { magnet: 'Магнит!', shield: 'Щит!', x2: 'Монеты ×2!' };
const IDLE: readonly State[] = ['shop', 'calib', 'count', 'loading', 'error', 'boot'];
const SCROLLING: readonly State[] = ['menu', 'over', 'rewards', 'daily'];
const COUNT_MS = 800;
const LOST_MS = 1500;

/** Связывает всё вместе: экраны, забег, камеру, звук и сохранение. */
export class App {
  state: State = 'boot';
  run: Run;
  readonly gestures = new GestureTracker();
  private camera = false; // управление телом или клавишами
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
    this.audio = new GameAudio(s);
    this.stage = new Stage($<HTMLCanvasElement>('game'));
    this.stage.setWorld(s.world);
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
      playCamera: () => void this.startCamera(), retryCamera: () => void this.startCamera(),
      playKeys: () => { this.closeCamera(); this.camera = false; this.beginRun(); },
      openShop: () => this.openShop(), openRewards: () => this.openRewards(),
      resume: () => this.resume(), recalibrate: () => this.calibrate(false),
      finish: () => (this.run.active ? this.gameOver() : this.toMenu()),
      menu: () => this.toMenu(), again: () => this.again(), pause: () => this.pause(),
      toggleMute: () => { this.s.mute = !this.s.mute; this.settingsChanged(); },
      settings: (c) => { Object.assign(this.s, c); this.settingsChanged(); },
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
    setupPwa((can) => ui.toggle('btnInstall', can));
  }
  private settingsChanged() { this.store.commit(); this.ui.settings(this.s); this.audio.apply(); }
  private updateInset() {
    const p = this.state === 'menu' ? 'pMenu' : this.state === 'shop' ? 'pShop' : null;
    const i = p ? this.ui.insetFor(p) : { x: 0, y: 0 };
    this.stage.setInset(i.x, i.y);
  }

  // ==================== экраны ====================
  private toMenu() {
    this.stopCount(); this.finalize(); this.closeCamera();
    this.state = 'menu';
    this.run = this.newRun();
    this.player.setCharacter(this.s.char);
    this.ui.playing(false, false); this.ui.toggle('top', true);
    this.audio.mood(false); this.ui.meta(this.s);
    this.ui.show('pMenu', 'left', false);
    this.updateInset();
  }
  private openShop() {
    this.closeCamera(); this.run = this.newRun();
    this.state = 'shop'; this.shopTab = 'chars'; this.shopIdx = CHARS.findIndex((c) => c.id === this.s.char);
    this.ui.toggle('top', true); this.ui.show('pShop', 'left', false); this.renderShop();
  }
  private renderShop() { this.player.setCharacter(CHARS[this.shopIdx]!.id); this.ui.shop(this.s, this.shopIdx, this.shopTab); this.updateInset(); }
  private buyCharacter() {
    const c = CHARS[this.shopIdx]!, r = takeCharacter(this.s, c);
    if (r.bought) { this.audio.sfx.buy(); this.fx.burst(0, 1.4, 0.4, 16); this.ui.banner(avatarSVG(c), `${c.name} в команде!`, 'Новый персонаж открыт'); }
    this.afterShop();
  }
  private buyWorld(id: string) {
    const w = worldById(id), r = takeWorld(this.s, w);
    if (r.bought) { this.audio.sfx.buy(); this.ui.banner(medalSVG(true), `Мир «${w.name}» открыт`, 'Теперь можно бегать здесь'); }
    if (r.ok && this.stage.worldId !== w.id) this.stage.setWorld(w.id);
    this.afterShop();
  }
  private afterShop() { this.checkAchievements(); this.store.commit(); this.ui.meta(this.s); this.renderShop(); }
  private openRewards() { this.state = 'rewards'; this.updateInset(); this.ui.rewards(this.s); this.ui.show('pRew'); }
  private claim() {
    const d = claimDaily(this.s);
    if (!d) return;
    this.audio.sfx.reward();
    this.ui.banner(medalSVG(true), `Ежедневный бонус: день ${((d.day - 1) % 7) + 1}`, 'Возвращайся завтра за следующим', d.reward);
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
    try { await this.cam.open(); } catch (e) { if (!stale()) this.fail(cameraErrorText(e)); return; }
    if (stale()) { if (!this.camera) this.cam.close(); return; }
    $('camBox').style.aspectRatio = String(this.cam.aspect);
    this.ui.loading('Загружаю распознавание движений (около 20 МБ, только в первый раз)…');
    try { await this.detector.load(); } catch (e) {
      console.error(e);
      if (!stale()) { this.cam.close(); this.fail('Не удалось загрузить модель распознавания. При первом запуске нужен интернет: проверь подключение и попробуй снова.'); }
      return;
    }
    if (stale()) return;
    void this.detector.start(this.cam.video);
    this.calibrate(true);
  }
  private closeCamera() {
    this.camAttempt++; this.detector.stop(); this.cam.close();
    this.gestures.calibrated = this.gestures.calibrating = false;
    this.ui.cam('off'); this.ui.calibration(false);
    void this.wake?.release(); this.wake = null;
  }
  private calibrate(fresh: boolean) {
    this.stopCount();
    if (fresh) { this.finalize(); this.run = this.newRun(); this.player.setCharacter(this.s.char); }
    this.state = 'calib';
    this.gestures.startCalibration();
    this.ui.show(null); this.ui.playing(false, true); this.ui.cam('big'); this.ui.calibration(true, fresh);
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
    this.ui.poseLabel(`${pose} · ${['слева', 'центр', 'справа'][g.zone]}`, this.detector.fps);
  }
  private onGesture(e: GestureEvent) {
    const play = this.state === 'play';
    if (e.type === 'calibrated') { this.audio.sfx.reward(); this.ui.calibration(false); this.run.setLane(1, false); this.countdown(); }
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
  }
  /** Экран телефона не должен гаснуть, пока игрок стоит в двух метрах от него */
  private async keepAwake() {
    if (!this.camera || !this.cam.active || document.hidden || (this.wake && !this.wake.released)) return;
    try { this.wake = await navigator.wakeLock?.request('screen') ?? null; } catch { /* не поддерживается — не страшно */ }
  }

  // ==================== забег ====================
  private newRun() {
    const s = this.s, r = new Run({ diff: s.diff, free: s.free, quiet: s.quiet, camera: this.camera });
    r.onEvent = (e) => this.onRun(e);
    this.walletAtStart = s.coins;
    return r;
  }
  private beginRun() {
    this.finalize(); this.run = this.newRun(); this.player.setCharacter(this.s.char);
    if (this.camera) { this.gestures.relax(performance.now(), 3 * COUNT_MS); this.run.setLane(this.gestures.zone, false); }
    this.countdown();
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
  private stopCount() { clearInterval(this.countTimer); this.ui.count(null); }
  private countdown() {
    this.stopCount(); this.state = 'count';
    this.ui.show(null); this.ui.playing(true, this.camera); this.ui.hud(this.run); this.ui.hearts(this.run);
    if (this.camera) this.ui.cam('small');
    this.audio.mood(true, true); this.updateInset();
    let n = 3;
    this.ui.count(n); this.audio.sfx.tick();
    this.countTimer = window.setInterval(() => {
      if (--n > 0) { this.ui.count(n); this.audio.sfx.tick(); return; }
      this.stopCount(); this.state = 'play';
      const first = !this.run.active;
      this.run.start();
      this.audio.mood(true); this.audio.sfx.go();
      if (first) this.ui.toast('Вперёд!');
    }, COUNT_MS);
  }
  private pause() {
    if (this.state !== 'play' && this.state !== 'count') return;
    this.stopCount(); this.state = 'pause';
    this.audio.mood(true, true); this.ui.settings(this.s); this.ui.show('pPause');
    this.ui.toggle('btnRecal', this.camera);
  }

  private onRun(e: RunEvent) {
    const { audio: { sfx }, ui, fx, run } = this;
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

  private checkGoals() {
    const { run, s } = this;
    for (const m of completedMissions(s, run.stats, this.camera, run.done)) {
      run.done.push(m.id); run.bonus += m.reward; s.coins += m.reward;
      this.audio.sfx.reward(); this.ui.banner(medalSVG(true), 'Задание выполнено', m.text, m.reward); this.store.commit();
    }
    this.checkAchievements();
  }
  private checkAchievements() {
    const { run, s } = this;
    const fresh = unlockAchievements(s, dateKey(new Date()), run.active ? { stats: run.stats, camera: this.camera } : null);
    for (const a of fresh) { if (run.active) run.bonus += a.reward; this.ui.banner(medalSVG(true), 'Достижение: ' + a.name, a.desc, a.reward); }
    if (fresh.length) { this.audio.sfx.reward(); this.store.commit(); }
  }

  /** Записывает забег в сохранение. Повторный вызов ничего не делает. */
  private finalize() {
    const { run, s } = this;
    if (!run.active) return;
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
    this.ui.over(this.run, this.s, this.s.coins - this.walletAtStart, this.run.score > prev);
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
      if (SCROLLING.includes(this.state)) { dz = 7 * dt; if (this.state === 'over') this.run.drift(dz); }
      if (this.state !== 'pause' && this.state !== 'lost') this.run.settle(dt);
    }
    const { run, state, player } = this, shop = state === 'shop', frozen = state === 'pause' || state === 'lost';

    const pose: Pose | null = frozen ? null : IDLE.includes(state) ? 'idle' : run.y > 0.05 ? 'jump' : run.ducking ? 'duck' : 'run';
    player.update(dt, time, pose, dz ? dz / Math.max(dt, 0.001) : 0, run.opts.quiet);
    player.root.position.set(run.x, run.y, 0);
    player.root.rotation.y = shop ? Math.PI + time * 0.7 : (laneX(run.lane) - run.x) * -0.25;
    player.root.visible = !(state === 'play' && run.invulnerable > 0 && Math.floor(run.invulnerable * 12) % 2);

    this.track.sync(run.objects, time);
    this.fx.update(dt, run.shield && run.active, run.x, run.y);
    this.stage.render(real, dz, time, { px: run.x, ducking: run.ducking, shop, boost: state === 'play' ? run.speed - run.D.base : 0 });

    this.hudClock += dt;
    if (this.hudClock > 0.1) { this.hudClock = 0; if (this.state === 'play') { this.ui.hud(run); this.checkGoals(); } }
    this.watchPresence(performance.now());
  };
}
