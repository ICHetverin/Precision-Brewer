import type { Bean, BrewMethod, Pour, Recipe, Review, TasteProfile } from '../types/domain';

export interface DbState {
  methods: BrewMethod[];
  beans: Bean[];
  recipes: Recipe[];
  reviews: Review[];
}

const photo = (id: string) => `https://images.unsplash.com/photo-${id}?w=800&q=70&auto=format&fit=crop`;

export const PHOTOS = [
  '1495474472287-4d71bcdd2085',
  '1509042239860-f550ce710b93',
  '1447933601403-0c6688de566e',
  '1511920170033-f8396924c348',
  '1497935586351-b67a49e012bf',
  '1514432324607-a09d9b4aefdd',
  '1442512595331-e89e73853f31',
  '1461023058943-07fcbe16d735',
  '1501339847302-ac426a4a7cbb',
  '1453614512568-c4024d13c247',
  '1498804103079-a6351b050096',
  '1507133750040-4a8f57021571',
  '1559056199-641a0ac8b55e',
  '1520031441872-265e4ff70366',
  '1517701550927-30cf4ba1dba5',
  '1545665225-b23b99e4d45e',
  '1512568400610-62da28bc8a13',
  '1521302080334-4bebac2763a6',
  '1497515114629-f71d768fd07c',
  '1504630083234-14187a9df0f5',
  '1525088553748-01d6e210e00b',
  '1610632380989-680fe40816c6',
  '1611854779393-1b2da9d400fe',
  '1442550528053-c431ecb55509',
  '1494314671902-399b18174975',
  '1506372023823-741c83b836fe',
].map(photo);

const day = 24 * 60 * 60 * 1000;
const BASE = Date.UTC(2026, 10, 10, 12, 0, 0);
const daysAgo = (n: number) => new Date(BASE - n * day).toISOString();

const methods: BrewMethod[] = [
  { id: 'm-v60', name: 'Hario V60', type: 'pourover' },
  { id: 'm-kalita', name: 'Kalita Wave', type: 'pourover' },
  { id: 'm-origami', name: 'Origami Dripper', type: 'pourover' },
  { id: 'm-chemex', name: 'Chemex', type: 'pourover' },
  { id: 'm-april', name: 'April Brewer', type: 'pourover' },
  { id: 'm-aeropress', name: 'AeroPress', type: 'pressure' },
  { id: 'm-clever', name: 'Clever Dripper', type: 'immersion' },
  { id: 'm-french', name: 'Френч-пресс', type: 'immersion' },
];

type BeanSeed = Omit<Bean, 'createdAt' | 'updatedAt' | 'image'>;
const beanSeeds: BeanSeed[] = [
  { id: 'b-1', name: 'Yirgacheffe Konga', roaster: 'Tasty Coffee', country: 'Эфиопия', region: 'Йиргачефф', variety: 'Heirloom', process: 'washed', roastLevel: 'light', altitude: 2000, roasterNotes: ['жасмин', 'бергамот', 'лимон'] },
  { id: 'b-2', name: 'Guji Hambela', roaster: 'Rockets Roasters', country: 'Эфиопия', region: 'Гуджи', variety: 'Heirloom', process: 'natural', roastLevel: 'light', altitude: 2150, roasterNotes: ['клубника', 'черника', 'молочный шоколад'] },
  { id: 'b-3', name: 'Kiambu AA', roaster: 'Double B', country: 'Кения', region: 'Киамбу', variety: 'SL28, SL34', process: 'washed', roastLevel: 'light', altitude: 1800, roasterNotes: ['чёрная смородина', 'грейпфрут', 'томат'] },
  { id: 'b-4', name: 'Huila Pink Bourbon', roaster: 'Torrefacto', country: 'Колумбия', region: 'Уила', variety: 'Pink Bourbon', process: 'washed', roastLevel: 'medium-light', altitude: 1750, roasterNotes: ['персик', 'карамель', 'роза'] },
  { id: 'b-5', name: 'Cerrado Mineiro', roaster: 'Tasty Coffee', country: 'Бразилия', region: 'Серрадо', variety: 'Yellow Catuai', process: 'natural', roastLevel: 'medium', altitude: 1100, roasterNotes: ['орехи', 'какао', 'карамель'] },
  { id: 'b-6', name: 'Finca El Injerto', roaster: 'Coffee Roasters Lab', country: 'Гватемала', region: 'Уэуэтенанго', variety: 'Bourbon', process: 'washed', roastLevel: 'medium-light', altitude: 1600, roasterNotes: ['красное яблоко', 'мёд', 'фундук'] },
  { id: 'b-7', name: 'Las Lajas Black Honey', roaster: 'Rockets Roasters', country: 'Коста-Рика', region: 'Сентраль Валли', variety: 'Caturra', process: 'honey', roastLevel: 'light', altitude: 1450, roasterNotes: ['вишня', 'мёд', 'ваниль'] },
  { id: 'b-8', name: 'Geisha Janson', roaster: 'Double B', country: 'Панама', region: 'Бокете', variety: 'Geisha', process: 'washed', roastLevel: 'light', altitude: 1650, roasterNotes: ['жасмин', 'персик', 'бергамот'] },
  { id: 'b-9', name: 'Nyamasheke Anaerobic', roaster: 'Torrefacto', country: 'Руанда', region: 'Ньямашеке', variety: 'Red Bourbon', process: 'anaerobic', roastLevel: 'light', altitude: 1900, roasterNotes: ['тропические фрукты', 'виноград', 'корица'] },
  { id: 'b-10', name: 'Cajamarca Organic', roaster: 'Coffee Roasters Lab', country: 'Перу', region: 'Кахамарка', variety: 'Typica, Bourbon', process: 'washed', roastLevel: 'medium', altitude: 1700, roasterNotes: ['молочный шоколад', 'груша', 'миндаль'] },
  { id: 'b-11', name: 'Kayanza Carbonic', roaster: 'Rockets Roasters', country: 'Бурунди', region: 'Каянза', variety: 'Red Bourbon', process: 'carbonic', roastLevel: 'light', altitude: 1850, roasterNotes: ['малина', 'роза', 'чёрный чай'] },
  { id: 'b-12', name: 'Sumatra Gayo', roaster: 'Tasty Coffee', country: 'Индонезия', region: 'Ачех', variety: 'Ateng, Tim Tim', process: 'other', roastLevel: 'dark', altitude: 1500, roasterNotes: ['специи', 'тёмный шоколад', 'травы'] },
];

const beans: Bean[] = beanSeeds.map((b, i) => ({
  ...b,
  image: PHOTOS[(i * 2 + 2) % PHOTOS.length],
  createdAt: daysAgo(60 - i * 3),
  updatedAt: daysAgo(60 - i * 3),
}));

let pourSeq = 0;
const pours = (...list: [number, number, string?][]): Pour[] =>
  list.map(([startSec, waterGrams, comment = '']) => ({ id: `p-${++pourSeq}`, startSec, waterGrams, comment }));

const taste = (
  aroma: string[],
  body: number,
  balance: number,
  balanceDescriptors: string[],
  aftertasteLength: TasteProfile['aftertasteLength'],
  aftertaste: string,
): TasteProfile => ({ aroma, body, balance, balanceDescriptors, aftertasteLength, aftertaste });

type RecipeSeed = Omit<Recipe, 'createdAt' | 'updatedAt' | 'image'> & { ago: number };
const recipeSeeds: RecipeSeed[] = [
  {
    id: 'r-1', ago: 1, title: 'Чайная Эфиопия в 4 пролива', beanId: 'b-1', methodId: 'm-v60',
    coffeeGrams: 15, waterGrams: 250, waterTemp: 94, grind: 'Comandante, 24 клика', totalTimeSec: 180,
    pours: pours([0, 50, 'Блум, аккуратно смочить всё'], [45, 70, 'Спираль от центра'], [75, 70], [105, 60, 'Покрутить воронку']),
    instructions: 'Промыть фильтр горячей водой, слить. Засыпать кофе, сделать лунку. После последнего пролива слегка покачать воронку, чтобы выровнять слой.',
    taste: taste(['жасмин', 'бергамот', 'лимон'], 2, 4, ['яркая кислотность', 'чистый', 'прозрачный'], 'medium', 'Чёрный чай и цедра'),
    author: 'Иван', isFavorite: true, note: '',
  },
  {
    id: 'r-2', ago: 2, title: 'Ягодная натуралка на Origami', beanId: 'b-2', methodId: 'm-origami',
    coffeeGrams: 16, waterGrams: 240, waterTemp: 92, grind: 'Средне-мелкий, 22 клика', totalTimeSec: 165,
    pours: pours([0, 45, 'Блум 40 сек'], [40, 95], [80, 100]),
    instructions: 'Использовать волновой фильтр. Пролив быстрым тонким потоком, без пауз внутри пролива.',
    taste: taste(['клубника', 'черника', 'молочный шоколад'], 4, 4, ['фруктовая сладость', 'сочный', 'округлый'], 'long', 'Джемовое, долго держится'),
    author: 'Иван', isFavorite: true, note: '',
  },
  {
    id: 'r-3', ago: 3, title: 'Кения: контраст и сок', beanId: 'b-3', methodId: 'm-kalita',
    coffeeGrams: 18, waterGrams: 300, waterTemp: 96, grind: 'Средний, 26 кликов', totalTimeSec: 210,
    pours: pours([0, 60, 'Блум'], [40, 60], [70, 60], [100, 60], [130, 60]),
    instructions: 'Kalita любит пульсовые проливы: держите уровень воды стабильным.',
    taste: taste(['чёрная смородина', 'грейпфрут'], 3, 3, ['винная кислотность', 'терпкий'], 'medium', 'Смородиновый лист'),
    author: 'Аня', isFavorite: false, note: 'Слишком кисло — попробовать на 2 клика мельче и 97°C',
  },
  {
    id: 'r-4', ago: 4, title: 'Pink Bourbon — персиковый', beanId: 'b-4', methodId: 'm-v60',
    coffeeGrams: 15, waterGrams: 240, waterTemp: 93, grind: 'Comandante, 23 клика', totalTimeSec: 170,
    pours: pours([0, 45, 'Блум'], [45, 95], [85, 100]),
    instructions: 'Классический 3-проливный рецепт. Время после последнего пролива ~1:00.',
    taste: taste(['персик', 'карамель', 'роза'], 3, 5, ['сочная кислотность', 'карамельная сладость', 'округлый'], 'long', 'Карамель и косточковые'),
    author: 'Иван', isFavorite: true, note: '',
  },
  {
    id: 'r-5', ago: 5, title: 'Бразилия на каждый день', beanId: 'b-5', methodId: 'm-clever',
    coffeeGrams: 20, waterGrams: 300, waterTemp: 92, grind: 'Средне-крупный', totalTimeSec: 240,
    pours: [],
    instructions: 'Залить всю воду, перемешать 3 раза. Накрыть крышкой. На 2:00 перемешать ещё раз, на 2:30 поставить на кружку и дать стечь.',
    taste: taste(['орехи', 'какао', 'карамель'], 4, 4, ['мягкая кислотность', 'карамельная сладость'], 'medium', 'Какао-порошок'),
    author: 'Миша', isFavorite: false, note: '',
  },
  {
    id: 'r-6', ago: 6, title: 'Гватемала, Chemex на двоих', beanId: 'b-6', methodId: 'm-chemex',
    coffeeGrams: 30, waterGrams: 500, waterTemp: 95, grind: 'Средне-крупный, 30 кликов', totalTimeSec: 270,
    pours: pours([0, 80, 'Блум 45 сек'], [45, 140], [100, 140], [160, 140]),
    instructions: 'Фильтр Chemex толстый — промывайте особенно тщательно. Носик фильтра — к желобку.',
    taste: taste(['красное яблоко', 'мёд', 'фундук'], 3, 4, ['медовая сладость', 'чистый'], 'medium', 'Ореховое'),
    author: 'Аня', isFavorite: false, note: '',
  },
  {
    id: 'r-7', ago: 7, title: 'Black Honey на April', beanId: 'b-7', methodId: 'm-april',
    coffeeGrams: 13, waterGrams: 200, waterTemp: 93, grind: 'Средний, 25 кликов', totalTimeSec: 150,
    pours: pours([0, 50, 'Блум 30 сек'], [30, 50], [60, 50], [90, 50]),
    instructions: 'Наливать в центр, плоское дно не любит спираль.',
    taste: taste(['вишня', 'мёд', 'ваниль'], 4, 4, ['фруктовая сладость', 'округлый'], 'long', 'Вишнёвый ликёр'),
    author: 'Миша', isFavorite: false, note: '',
  },
  {
    id: 'r-8', ago: 8, title: 'Гейша: максимум аромата', beanId: 'b-8', methodId: 'm-v60',
    coffeeGrams: 14, waterGrams: 230, waterTemp: 95, grind: 'Comandante, 25 кликов', totalTimeSec: 165,
    pours: pours([0, 40, 'Блум 40 сек'], [40, 60], [70, 65], [100, 65]),
    instructions: 'Воду лучше мягкую (40–60 ppm). Дать остыть до 60°C перед пробой.',
    taste: taste(['жасмин', 'персик', 'бергамот'], 2, 5, ['цитрусовая кислотность', 'прозрачный', 'чистый'], 'long', 'Цветочное, медовое'),
    author: 'Иван', isFavorite: true, note: '',
  },
  {
    id: 'r-9', ago: 9, title: 'Анаэробная Руанда — эксперимент', beanId: 'b-9', methodId: 'm-v60',
    coffeeGrams: 15, waterGrams: 250, waterTemp: 90, grind: 'Comandante, 26 кликов', totalTimeSec: 175,
    pours: pours([0, 50], [40, 100], [90, 100]),
    instructions: 'Пониженная температура, чтобы приглушить ферментацию.',
    taste: taste(['тропические фрукты', 'виноград', 'корица'], 3, 2, ['винная кислотность', 'терпкий'], 'short', 'Ферментированное'),
    author: 'Аня', isFavorite: false, note: 'Ферментация перебивает. Попробовать 88°C и крупнее помол',
  },
  {
    id: 'r-10', ago: 10, title: 'Перу в AeroPress (инверт)', beanId: 'b-10', methodId: 'm-aeropress',
    coffeeGrams: 17, waterGrams: 220, waterTemp: 90, grind: 'Средне-мелкий', totalTimeSec: 120,
    pours: [],
    instructions: 'Инвертированный метод. Залить всю воду, перемешать 10 раз. На 1:30 закрыть крышкой с промытым фильтром, перевернуть и выдавить за 30 секунд.',
    taste: taste(['молочный шоколад', 'груша', 'миндаль'], 4, 4, ['мягкая кислотность', 'округлый'], 'medium', 'Шоколадное'),
    author: 'Миша', isFavorite: false, note: '',
  },
  {
    id: 'r-11', ago: 11, title: 'Карбоник Бурунди', beanId: 'b-11', methodId: 'm-kalita',
    coffeeGrams: 16, waterGrams: 260, waterTemp: 94, grind: 'Средний', totalTimeSec: 195,
    pours: pours([0, 50, 'Блум'], [45, 70], [80, 70], [115, 70]),
    instructions: 'Ровные проливы, держать уровень воды на середине.',
    taste: taste(['малина', 'роза', 'чёрный чай'], 3, 4, ['сочная кислотность', 'фруктовая сладость'], 'medium', 'Малиновое варенье'),
    author: 'Иван', isFavorite: false, note: '',
  },
  {
    id: 'r-12', ago: 12, title: 'Суматра во френче', beanId: 'b-12', methodId: 'm-french',
    coffeeGrams: 30, waterGrams: 500, waterTemp: 94, grind: 'Крупный', totalTimeSec: 480,
    pours: [],
    instructions: 'Метод Хоффмана: 4 минуты настаивания, разбить корку, убрать пену, подождать ещё 4 минуты, медленно опустить поршень до поверхности.',
    taste: taste(['специи', 'тёмный шоколад', 'травы'], 5, 3, ['лёгкая горчинка', 'плоский'], 'long', 'Землистое, табачное'),
    author: 'Миша', isFavorite: false, note: 'Мутновато — фильтровать через бумагу',
  },
  {
    id: 'r-13', ago: 14, title: 'Эфиопия одним проливом', beanId: 'b-1', methodId: 'm-origami',
    coffeeGrams: 12, waterGrams: 200, waterTemp: 96, grind: 'Средне-мелкий', totalTimeSec: 140,
    pours: pours([0, 40, 'Блум 30 сек'], [30, 160, 'Один непрерывный пролив']),
    instructions: 'Быстрый рецепт на утро: один длинный пролив после блума.',
    taste: taste(['лимон', 'чёрный чай'], 2, 3, ['цитрусовая кислотность'], 'short', 'Лимонная цедра'),
    author: 'Аня', isFavorite: false, note: '',
  },
  {
    id: 'r-14', ago: 16, title: 'Колумбия, 1:15 на Kalita', beanId: 'b-4', methodId: 'm-kalita',
    coffeeGrams: 20, waterGrams: 300, waterTemp: 93, grind: 'Средний, 27 кликов', totalTimeSec: 220,
    pours: pours([0, 60, 'Блум'], [45, 80], [90, 80], [135, 80]),
    instructions: 'Чуть более плотная заварка — хорошо под молоко.',
    taste: taste(['персик', 'карамель'], 4, 4, ['карамельная сладость', 'сочный'], 'medium', 'Карамельное'),
    author: 'Иван', isFavorite: false, note: '',
  },
];

const recipes: Recipe[] = recipeSeeds.map(({ ago, ...r }, i) => ({
  ...r,
  image: PHOTOS[i % PHOTOS.length],
  createdAt: daysAgo(ago),
  updatedAt: daysAgo(ago),
}));

type ReviewSeed = [recipeId: string, author: string, rating: number, comment: string, t: TasteProfile, ago: number];
const reviewSeeds: ReviewSeed[] = [
  ['r-1', 'Аня', 5, 'Очень чисто, бергамот прямо читается. Повторю!', taste(['бергамот', 'жасмин'], 2, 5, ['чистый', 'яркая кислотность'], 'medium', 'Чайное'), 0],
  ['r-1', 'Миша', 4, 'Мне чуть кисловато, сделал на 1 клик мельче — стало лучше.', taste(['лимон'], 2, 4, ['яркая кислотность'], 'short', 'Цитрус'), 1],
  ['r-2', 'Аня', 5, 'Клубничное варенье!', taste(['клубника', 'черника'], 4, 5, ['фруктовая сладость', 'сочный'], 'long', 'Ягодное'), 1],
  ['r-3', 'Иван', 3, 'Смородина есть, но кислотность резкая.', taste(['чёрная смородина'], 3, 2, ['винная кислотность', 'терпкий'], 'medium', 'Терпкое'), 2],
  ['r-4', 'Миша', 5, 'Лучший рецепт под этот лот.', taste(['персик', 'карамель'], 3, 5, ['карамельная сладость', 'округлый'], 'long', 'Косточковые'), 2],
  ['r-4', 'Аня', 4, 'Сладко и ровно.', taste(['персик'], 3, 4, ['карамельная сладость'], 'medium', 'Сладкое'), 3],
  ['r-5', 'Иван', 4, 'Отличный дейли, без сюрпризов.', taste(['орехи', 'какао'], 4, 4, ['мягкая кислотность'], 'medium', 'Какао'), 3],
  ['r-6', 'Миша', 4, 'На двоих — то, что нужно.', taste(['красное яблоко', 'мёд'], 3, 4, ['медовая сладость'], 'medium', 'Ореховое'), 4],
  ['r-8', 'Аня', 5, 'Гейша как надо — жасмин на весь дом.', taste(['жасмин', 'бергамот'], 2, 5, ['прозрачный', 'чистый'], 'long', 'Цветочное'), 5],
  ['r-8', 'Миша', 5, 'Без комментариев, шедевр.', taste(['персик', 'жасмин'], 2, 5, ['цитрусовая кислотность'], 'long', 'Мёд'), 6],
  ['r-9', 'Иван', 2, 'Слишком ферментировано, винно.', taste(['виноград'], 3, 2, ['винная кислотность', 'вяжущий'], 'short', 'Уксусное'), 6],
  ['r-10', 'Аня', 4, 'Шоколадно, плотно, хорошо с молоком.', taste(['молочный шоколад'], 4, 4, ['округлый'], 'medium', 'Шоколад'), 7],
  ['r-11', 'Миша', 4, 'Малина и роза, необычно.', taste(['малина', 'роза'], 3, 4, ['сочная кислотность'], 'medium', 'Ягодное'), 8],
  ['r-12', 'Иван', 3, 'Тяжеловато, но для зимы ок.', taste(['специи', 'тёмный шоколад'], 5, 3, ['лёгкая горчинка'], 'long', 'Землистое'), 9],
];

const reviews: Review[] = reviewSeeds.map(([recipeId, author, rating, comment, t, ago], i) => ({
  id: `rv-${i + 1}`,
  recipeId,
  author,
  rating,
  comment,
  taste: t,
  createdAt: daysAgo(ago),
  updatedAt: daysAgo(ago),
}));

export const createSeed = (): DbState => structuredClone({ methods, beans, recipes, reviews });
