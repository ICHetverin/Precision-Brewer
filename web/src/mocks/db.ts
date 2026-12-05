import { createSeed, type DbState } from './seed';

const STORAGE_KEY = 'brew-notes:db:v1';
const ERRORS_KEY = 'brew-notes:simulate-errors';

const load = (): DbState => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as DbState;
  } catch {}
  return createSeed();
};

export const db: DbState = load();

export const persist = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {}
};

export const resetDb = () => {
  Object.assign(db, createSeed());
  persist();
};

export const simulateErrors = {
  get: () => {
    try {
      return localStorage.getItem(ERRORS_KEY) === '1';
    } catch {
      return false;
    }
  },
  set: (value: boolean) => {
    try {
      localStorage.setItem(ERRORS_KEY, value ? '1' : '0');
    } catch {}
  },
};
