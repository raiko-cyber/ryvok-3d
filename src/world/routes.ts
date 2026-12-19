import type { Theme } from './cities';

/**
 * Маршруты по настоящим улицам. Метр трассы — метр улицы: здания стоят в том порядке,
 * в каком их видишь на прогулке, а расстояния взяты по карте примерно (с точностью до сотни метров).
 * Модели — упрощённые формы самих зданий, собранные кодом (см. landmarks.ts).
 */
export interface Stop {
  /** Метров от старта */
  at: number;
  /** Подпись места: появляется на экране, когда пробегаешь мимо. Без подписи — просто декорация */
  name?: string;
  fact?: string;
  /** Модель здания (landmarks.ts или cities.ts) */
  kind?: string;
  /** Смещение вбок, м: минус — слева от дороги, плюс — справа, 0 — над дорогой (арки, ворота) */
  x?: number;
  s?: number;
  ry?: number;
  /** Площадь вокруг здания: [полудлина, сторона]. Тут не ставим обычные дома. Сторона: −1 слева, 1 справа, 0 обе */
  open?: [number, -1 | 0 | 1];
  /** С какого расстояния видно, м */
  far?: number;
  /** Стоит посреди бульвара: издалека видно прямо по курсу, а ближе этого расстояния дорога обходит его сбоку */
  axis?: number;
}

export interface Route {
  theme: Theme;
  title: string;
  /** Откуда и куда бежим */
  from: string;
  to: string;
  /** Что сказать на финише */
  finishFact: string;
  /** Длина в метрах */
  length: number;
  stops: Stop[];
}

const L = -1, R = 1, PI = Math.PI;

export const ROUTES: Record<Theme, Route> = {
  nyc: {
    theme: 'nyc', title: 'Пятая авеню', from: 'Мэдисон-сквер', to: 'Центральный парк', length: 2900,
    finishFact: 'Парк больше 320 гектаров',
    stops: [
      { at: 30, name: 'Флэтайрон-билдинг', fact: 'Дом-«утюг» 1902 года на углу с Бродвеем', kind: 'flatiron', x: -17, open: [24, L], far: 600 },
      { at: 890, name: 'Эмпайр-стейт-билдинг', fact: '381 метр до крыши, построен в 1931 году', kind: 'empire', x: -26, open: [30, L], far: 1400 },
      { at: 1450, name: 'Публичная библиотека', fact: 'Главное здание городской библиотеки, у входа — два каменных льва', kind: 'library', x: -25, ry: -0.25, open: [36, L] },
      { at: 2120, name: 'Рокфеллер-центр', fact: 'Зимой тут каток и самая известная ёлка города', kind: 'rockefeller', x: -20, open: [24, L], far: 900 },
      { at: 2170, name: 'Собор Святого Патрика', fact: 'Самый известный католический собор США', kind: 'stpatrick', x: 27, ry: PI + 0.3, open: [26, R], far: 700 },
      { at: 2960, kind: 'park', x: -16, open: [70, L], far: 500 },
    ],
  },
  paris: {
    theme: 'paris', title: 'Елисейские Поля', from: 'площадь Согласия', to: 'Триумфальная арка', length: 1910,
    finishFact: 'Арку построили в честь побед Наполеона, высота — 50 метров',
    stops: [
      { at: 45, name: 'Площадь Согласия', fact: 'Луксорский обелиск — подарок Египта Франции', kind: 'concorde', x: -16, open: [40, 0], far: 500 },
      // Нижняя часть проспекта идёт через сады: вместо домов — каштаны
      { at: 380, open: [330, 0] },
      { at: 190, kind: 'grove', x: -14 }, { at: 230, kind: 'grove', x: 14, ry: PI },
      { at: 420, name: 'Пти-Пале', fact: 'Дворец 1900 года, теперь Музей изящных искусств Парижа', kind: 'petitpalais', x: -26, far: 600 },
      { at: 530, name: 'Гран-Пале', fact: 'Огромная стеклянная крыша, построен к Всемирной выставке 1900 года', kind: 'grandpalais', x: -30, far: 800 },
      { at: 640, kind: 'grove', x: 14, ry: PI },
      { at: 760, name: 'Круглая площадь', fact: 'Сады закончились — дальше магазины и кафе', kind: 'fountain', x: -11, open: [24, 0] },
      { at: 760, kind: 'fountain', x: 11 },
      { at: 1903, kind: 'arc', x: 0, s: 1.45, open: [30, 0], far: 1900 },
    ],
  },
  tokyo: {
    theme: 'tokyo', title: 'Сибуя — Харадзюку', from: 'Сибуя', to: 'Ворота Мэйдзи-дзингу', length: 1550,
    finishFact: 'За воротами — лесной храм Мэйдзи-дзингу',
    stops: [
      { at: 40, name: 'Статуя Хатико', fact: 'Памятник верному псу — главное место встреч в Сибуе', kind: 'hachiko', x: -7.4, s: 2, ry: -0.5, open: [14, L], far: 200 },
      { at: 75, name: 'Перекрёсток Сибуя', fact: 'За один зелёный свет его переходят до 3000 человек', kind: 'screens', x: -16, ry: -0.6, open: [38, 0], far: 500 },
      { at: 82, kind: 'screens', x: 16, ry: PI + 0.6 },
      { at: 150, kind: 'sqtower', x: 28, ry: PI, open: [20, R], far: 1500 },
      { at: 380, name: 'Парк Мияшита', fact: 'Парк на крыше: скейт-площадка и скалодром', kind: 'miyashita', x: -14, open: [58, L] },
      { at: 760, name: 'Кэт-стрит', fact: 'Тихая улочка с маленькими магазинами' },
      { at: 1060, name: 'Омотэсандо', fact: 'Аллея дзельков, её сравнивают с Елисейскими Полями', kind: 'zelkova', x: -12, open: [20, 0] },
      { at: 1065, kind: 'zelkova', x: 12, ry: PI },
      { at: 1270, name: 'Улица Такэсита', fact: 'Улица моды и сладостей в стиле «каваии»', kind: 'takeshita', x: -11, ry: -0.45, open: [10, L] },
      { at: 1532, kind: 'torii', x: 0, open: [30, 0], far: 700 },
    ],
  },
  astana: {
    theme: 'astana', title: 'Бульвар Нуржол', from: 'Ак Орда', to: 'Хан Шатыр', length: 2950,
    finishFact: 'Шатёр высотой 150 метров, а внутри — пляж',
    stops: [
      { at: 160, name: 'Золотые башни', fact: 'Местные называют их «пивными банками»', kind: 'goldtower', x: -22, open: [26, L], far: 1100 },
      { at: 160, kind: 'goldtower', x: 22, ry: PI, open: [26, R], far: 1100 },
      { at: 620, name: 'Площадь поющих фонтанов', fact: 'Летними вечерами здесь шоу музыки и воды', kind: 'fountain', x: -12, s: 1.3, open: [30, L] },
      { at: 660, name: 'Транспортная башня', fact: 'В шутку её зовут «Зажигалкой»', kind: 'lighter', x: 24, ry: PI, open: [26, R], far: 1200 },
      { at: 1100, name: 'Байтерек', fact: 'Монумент высотой 97 метров — символ Астаны', kind: 'baiterek', x: -18, s: 1.6, open: [40, L], far: 2000, axis: 380 },
      { at: 1300, name: 'Национальный архив', fact: 'Здание в форме яйца рядом с Байтереком', kind: 'archive', x: 26, ry: PI, open: [28, R], far: 900 },
      { at: 1750, name: 'Северное сияние', fact: 'Три волнистые башни, самая высокая — 40 этажей', kind: 'nlights', x: -28, open: [42, L], far: 1400 },
      { at: 2450, name: 'Арка КазМунайГаза', fact: 'Арка между двумя 18-этажными зданиями — ворота бульвара', kind: 'kmgarch', x: 0, open: [20, 0], far: 1300 },
      { at: 3030, kind: 'khan', x: 0, s: 2.4, far: 3200 },
    ],
  },
  shymkent: {
    theme: 'shymkent', title: 'Ордабасы — парк Независимости', from: 'площадь Ордабасы', to: 'Флагшток', length: 1100,
    finishFact: 'Флаг Казахстана на мачте высотой 50 метров',
    stops: [
      { at: 35, name: 'Площадь Ордабасы', fact: 'Здесь сходятся улицы Казыбек би, Толе би и Айтеке би', kind: 'stele', x: -15, open: [34, 0], far: 600 },
      { at: 40, kind: 'fountain', x: 13 },
      { at: 230, name: 'Пешеходный мост', fact: 'Железный мост ведёт с площади в парк', kind: 'bridge', x: 0, open: [12, 0], far: 500 },
      { at: 400, name: 'Парк Независимости', fact: 'Открыт в 2011 году к 20-летию Независимости', kind: 'parkgate', x: 0, far: 600 },
      // Дальше — парк: вместо домов деревья
      { at: 760, open: [350, 0] },
      { at: 470, kind: 'grove', x: -14 }, { at: 500, kind: 'grove', x: 15, ry: PI },
      { at: 600, name: 'Поющий фонтан', fact: 'Вечером фонтан танцует под музыку и светится', kind: 'fountain', x: -13, s: 1.4 },
      { at: 690, kind: 'grove', x: 15, ry: PI },
      { at: 800, name: 'Алтын Шанырак', fact: '137 элементов — по числу народов Казахстана', kind: 'shanyrak', x: 16, ry: PI, far: 600 },
      { at: 900, kind: 'grove', x: -14 },
      { at: 1085, kind: 'flagpole', x: -13, s: 0.6, far: 1100 },
    ],
  },
};

export type RouteEvent = { type: 'stop'; stop: Stop } | { type: 'finish'; lap: number };

/** Где мы на маршруте: считает метры, отмечает пройденные места и финиши. Без Three.js — проверяется тестами. */
export class RouteTracker {
  pos = 0;
  lap = 0;
  private queue: RouteEvent[] = [];
  private named: Stop[];

  constructor(readonly route: Route) {
    this.named = route.stops.filter((s) => s.name && s.at <= route.length).sort((a, b) => a.at - b.at);
  }

  reset() { this.pos = 0; this.lap = 0; this.queue.length = 0; }

  advance(d: number) {
    if (!(d > 0)) return;
    const len = this.route.length;
    let from = this.pos, to = from + d;
    for (;;) {
      const end = Math.min(to, len);
      for (const s of this.named) if (s.at > from && s.at <= end) this.queue.push({ type: 'stop', stop: s });
      if (to < len) break;
      this.lap++;
      this.queue.push({ type: 'finish', lap: this.lap });
      from = 0; to -= len;
    }
    this.pos = to;
  }

  /** Забирает накопившиеся события */
  drain(): RouteEvent[] { return this.queue.splice(0); }

  /** Следующее место по пути и сколько до него метров */
  next(): { name: string; left: number } {
    const s = this.named.find((x) => x.at > this.pos);
    return s ? { name: s.name!, left: s.at - this.pos } : { name: this.route.to, left: this.route.length - this.pos };
  }

  get progress() { return this.pos / this.route.length; }

  /** Доли маршрута, где стоят подписанные места: для точек на полоске прогресса */
  get marks() { return this.named.map((s) => s.at / this.route.length); }

  /** Попадает ли отрезок маршрута [p0, p1] на площадь с этой стороны (с учётом следующего круга) */
  isOpen(p0: number, p1: number, side: -1 | 1): boolean {
    const len = this.route.length;
    for (const s of this.route.stops) {
      if (!s.open) continue;
      const [half, sd] = s.open;
      if (sd !== 0 && sd !== side) continue;
      for (const shift of [-len, 0, len]) {
        const a = s.at + shift - half, b = s.at + shift + half;
        if (p1 > a && p0 < b) return true;
      }
    }
    return false;
  }
}

/** «2,9» — километры с одной цифрой после запятой */
export const km = (m: number) => (Math.round(m / 100) / 10).toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
