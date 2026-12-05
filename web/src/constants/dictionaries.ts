import type { AftertasteLength, MethodType, ProcessType, RoastLevel } from '../types/domain';

export const PROCESS_LABELS: Record<ProcessType, string> = {
  washed: 'Мытая',
  natural: 'Натуральная',
  honey: 'Хани',
  anaerobic: 'Анаэробная',
  carbonic: 'Карбоническая мацерация',
  other: 'Другая',
};

export const ROAST_LABELS: Record<RoastLevel, string> = {
  light: 'Светлая',
  'medium-light': 'Средне-светлая',
  medium: 'Средняя',
  dark: 'Тёмная',
};

export const METHOD_TYPE_LABELS: Record<MethodType, string> = {
  pourover: 'Пуровер',
  immersion: 'Иммерсия',
  pressure: 'Под давлением',
};

export const AFTERTASTE_LABELS: Record<AftertasteLength, string> = {
  short: 'Короткое',
  medium: 'Среднее',
  long: 'Долгое',
};

export const BODY_LABELS = ['Чайное', 'Лёгкое', 'Среднее', 'Плотное', 'Сиропное'];
export const BALANCE_LABELS = ['Резкий', 'Неровный', 'Ровный', 'Сбалансированный', 'Гармоничный'];

export const COUNTRIES = [
  'Эфиопия',
  'Кения',
  'Колумбия',
  'Бразилия',
  'Гватемала',
  'Коста-Рика',
  'Панама',
  'Перу',
  'Руанда',
  'Бурунди',
  'Индонезия',
  'Гондурас',
  'Сальвадор',
  'Йемен',
];

export const AROMA_SUGGESTIONS = [
  'жасмин',
  'бергамот',
  'чёрный чай',
  'лимон',
  'грейпфрут',
  'апельсин',
  'персик',
  'абрикос',
  'клубника',
  'малина',
  'черника',
  'чёрная смородина',
  'вишня',
  'красное яблоко',
  'груша',
  'виноград',
  'тропические фрукты',
  'манго',
  'карамель',
  'мёд',
  'молочный шоколад',
  'тёмный шоколад',
  'какао',
  'орехи',
  'фундук',
  'миндаль',
  'ваниль',
  'специи',
  'корица',
  'цветы',
  'роза',
  'травы',
];

export const BALANCE_DESCRIPTOR_SUGGESTIONS = [
  'яркая кислотность',
  'сочная кислотность',
  'мягкая кислотность',
  'винная кислотность',
  'цитрусовая кислотность',
  'карамельная сладость',
  'медовая сладость',
  'фруктовая сладость',
  'чистый',
  'прозрачный',
  'сочный',
  'округлый',
  'лёгкая горчинка',
  'терпкий',
  'вяжущий',
  'плоский',
];

export const toOptions = <K extends string>(labels: Record<K, string>) =>
  (Object.keys(labels) as K[]).map((value) => ({ value, label: labels[value] }));
