const dateFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const dateTimeFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export const formatDate = (iso: string) => dateFormatter.format(new Date(iso));
export const formatDateTime = (iso: string) => dateTimeFormatter.format(new Date(iso));

export const formatDuration = (totalSec: number) => {
  const sec = Math.max(0, Math.round(totalSec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
};

export const parseDuration = (value: string): number | null => {
  const trimmed = value.trim();
  const match = /^(\d{1,3}):([0-5]\d)$/.exec(trimmed);
  if (match) {
    const seconds = Number(match[1]) * 60 + Number(match[2]);
    return seconds <= 9999 ? seconds : null;
  }
  if (/^\d{1,4}$/.test(trimmed)) return Number(trimmed);
  return null;
};

export const formatRatio = (coffee: number, water: number) => {
  if (!(coffee > 0) || !(water > 0)) return '—';
  const ratio = water / coffee;
  return `1:${Number.isInteger(ratio) ? ratio : ratio.toFixed(1)}`;
};

export const pluralize = (n: number, forms: [string, string, string]) => {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return forms[1];
  return forms[2];
};
