import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const initialSchema = readFileSync(new URL('./001-initial.sql', import.meta.url), 'utf8');

export function inTransaction(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function openDatabase(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  try {
    db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
    if (db.prepare('PRAGMA user_version').get().user_version === 1) return db;

    inTransaction(db, () => {
      const { user_version: version } = db.prepare('PRAGMA user_version').get();
      if (version === 1) return;
      if (version !== 0) throw new Error(`Unsupported database schema version ${version}`);
      db.exec(initialSchema);
      addDemoData(db);
      db.exec('PRAGMA user_version = 1');
    });
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export const emptyTaste = () => ({
  aroma: [], body: 3, balance: 3, balanceDescriptors: [], aftertasteLength: 'medium', aftertaste: '',
});

function addDemoData(db) {
  const addMethod = db.prepare('INSERT INTO methods (id, name, type) VALUES (?, ?, ?)');
  for (const [id, name, type] of [
    ['m-v60', 'Hario V60', 'pourover'],
    ['m-kalita', 'Kalita Wave', 'pourover'],
    ['m-origami', 'Origami Dripper', 'pourover'],
    ['m-chemex', 'Chemex', 'pourover'],
    ['m-april', 'April Brewer', 'pourover'],
    ['m-aeropress', 'AeroPress', 'pressure'],
    ['m-clever', 'Clever Dripper', 'immersion'],
    ['m-french', 'Френч-пресс', 'immersion'],
  ]) {
    addMethod.run(id, name, type);
  }

  const timestamp = new Date().toISOString();
  const bean = {
    id: 'b-1',
    name: 'Yirgacheffe Konga',
    roaster: 'Tasty Coffee',
    country: 'Эфиопия',
    region: 'Йиргачефф',
    variety: 'Heirloom',
    process: 'washed',
    roastLevel: 'light',
    altitude: 2000,
    roasterNotes: ['жасмин', 'бергамот', 'лимон'],
    image: '',
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  db.prepare('INSERT INTO beans (id, details) VALUES (?, ?)').run(bean.id, JSON.stringify(bean));

  const recipe = {
    title: 'V60 — 15 г кофе / 250 г воды',
    image: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=800&q=70&auto=format&fit=crop',
    coffeeGrams: 15,
    waterGrams: 250,
    waterTemp: 93,
    grind: 'Средне-мелкий',
    totalTimeSec: 180,
    pours: [
      { id: 'p-1', targetGrams: 40, waterGrams: 40, pauseSec: 45, comment: 'Смочить весь кофе' },
      { id: 'p-2', targetGrams: 150, waterGrams: 110, pauseSec: 30, comment: 'Лить от центра по спирали' },
      { id: 'p-3', targetGrams: 250, waterGrams: 100, pauseSec: 0, comment: 'Дождаться стекания и нажать «Готово»' },
    ],
    instructions: 'Промойте фильтр и тарируйте весы. Ориентируйтесь на суммарный вес воды. После последнего пролива дождитесь стекания.',
    taste: emptyTaste(),
  };
  db.prepare(`
    INSERT INTO recipes (id, method_id, bean_id, details, created_at, updated_at)
    VALUES ('demo-v60', 'm-v60', ?, ?, ?, ?)
  `).run(bean.id, JSON.stringify(recipe), timestamp, timestamp);
}
