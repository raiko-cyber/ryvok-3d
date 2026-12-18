export interface InputTarget {
  /** Идёт забег или отсчёт */
  controllable(): boolean;
  move(dir: -1 | 1): void; jump(): void; duck(on: boolean): void; togglePause(): void;
}
const SWIPE = 28;

/** Запасное управление: стрелки, WASD и свайпы. Коды клавиш не зависят от раскладки. */
export function bindInput(canvas: HTMLElement, g: InputTarget) {
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') return g.togglePause();
    if (!g.controllable()) return;
    switch (e.code) {
      case 'ArrowLeft': case 'KeyA': g.move(-1); break;
      case 'ArrowRight': case 'KeyD': g.move(1); break;
      case 'ArrowUp': case 'KeyW': case 'Space': g.jump(); break;
      case 'ArrowDown': case 'KeyS': g.duck(true); break;
      default: return;
    }
    e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'ArrowDown' || e.code === 'KeyS') g.duck(false); });

  // Свайп срабатывает сразу, как только палец прошёл порог, не дожидаясь отпускания
  let start: { x: number; y: number; id: number } | null = null, ducking = 0;
  canvas.addEventListener('pointerdown', (e) => { start = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
  canvas.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id || !g.controllable()) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    start = null;
    if (Math.abs(dx) > Math.abs(dy)) g.move(dx > 0 ? 1 : -1);
    else if (dy < 0) g.jump();
    else { ducking = performance.now(); g.duck(true); }
  });
  const end = () => {
    start = null;
    if (!ducking) return;
    const rest = Math.max(0, 450 - (performance.now() - ducking));
    ducking = 0;
    setTimeout(() => g.duck(false), rest);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}
