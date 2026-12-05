import { randomUUID } from 'node:crypto';
import { emptyTaste } from './database.mjs';
import { HttpError, invalidInput, notFound, paginate } from './http.mjs';

const selectVisibleRecipes = `
  SELECT r.*, u.name AS author, m.name AS method_name, m.type AS method_type,
         b.details AS bean, f.recipe_id IS NOT NULL AS is_favorite
  FROM recipes r
  LEFT JOIN users u ON u.id = r.owner_id
  JOIN methods m ON m.id = r.method_id
  LEFT JOIN beans b ON b.id = r.bean_id
  LEFT JOIN favorites f ON f.recipe_id = r.id AND f.user_id = ?
  WHERE (r.owner_id IS NULL OR r.owner_id = ?)
`;

function expand(row, userId) {
  return {
    ...JSON.parse(row.details),
    id: row.id,
    methodId: row.method_id,
    beanId: row.bean_id,
    method: { id: row.method_id, name: row.method_name, type: row.method_type },
    bean: row.bean ? JSON.parse(row.bean) : null,
    author: row.author ?? 'Precision Brewer',
    canEdit: row.owner_id === userId,
    isFavorite: Boolean(row.is_favorite),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    reviewsCount: 0,
    avgRating: null,
    note: '',
  };
}

export function getRecipe(db, userId, recipeId) {
  const row = db.prepare(`${selectVisibleRecipes} AND r.id = ?`).get(userId, userId, recipeId);
  if (!row) throw notFound('Рецепт не найден');
  return expand(row, userId);
}

export function listRecipes(db, userId, query) {
  const search = (query.get('q') ?? '').trim().toLowerCase();
  const method = query.get('methodId');
  const bean = query.get('beanId');
  const country = query.get('country');
  const process = query.get('process');
  const roast = query.get('roastLevel');
  const favoritesOnly = query.get('favorite') === 'true';
  const recipes = db.prepare(selectVisibleRecipes).all(userId, userId)
    .map((row) => expand(row, userId))
    .filter((recipe) =>
      (!method || recipe.methodId === method) &&
      (!bean || recipe.beanId === bean) &&
      (!country || recipe.bean?.country === country) &&
      (!process || recipe.bean?.process === process) &&
      (!roast || recipe.bean?.roastLevel === roast) &&
      (!favoritesOnly || recipe.isFavorite) &&
      (!search || [
        recipe.title, recipe.method.name, recipe.bean?.name, recipe.bean?.roaster,
        recipe.bean?.country, ...recipe.taste.aroma,
      ].some((value) => value?.toLowerCase().includes(search))),
    );

  const order = query.get('sort');
  recipes.sort((a, b) => {
    if (order === 'title') return a.title.localeCompare(b.title, 'ru') || a.id.localeCompare(b.id);
    if (order === 'oldest') return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
    return b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);
  });
  return paginate(recipes, query);
}

function text(value, label, max, min = 0) {
  if (typeof value !== 'string') throw invalidInput(`Поле «${label}» должно быть текстом`);
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw invalidInput(`Поле «${label}» должно содержать от ${min} до ${max} символов`);
  }
  return trimmed;
}

function number(value, label, min, max) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw invalidInput(`Поле «${label}» должно быть числом от ${min} до ${max}`);
  }
  return value;
}

function seconds(value, label) {
  if (!Number.isInteger(value)) throw invalidInput(`Введите целое число секунд в поле «${label}»`);
  return number(value, label, 0, 9999);
}

function imageUrl(value) {
  const image = text(value, 'Ссылка на фото', 2048);
  if (!image) return image;
  const url = URL.parse(image);
  if (!url || !['https:', 'http:'].includes(url.protocol)) {
    throw invalidInput('Введите ссылку на фото с http:// или https://');
  }
  return image;
}

function readTaste(taste) {
  if (!taste || typeof taste !== 'object' || Array.isArray(taste)) {
    throw invalidInput('Некорректный вкусовой профиль');
  }
  const { aroma, balanceDescriptors, aftertasteLength } = taste;
  if (!Array.isArray(aroma) || aroma.length > 30 ||
      !Array.isArray(balanceDescriptors) || balanceDescriptors.length > 30 ||
      !['short', 'medium', 'long'].includes(aftertasteLength)) {
    throw invalidInput('Некорректный вкусовой профиль');
  }
  return {
    aroma: aroma.map((item) => text(item, 'Аромат', 80, 1)),
    body: number(taste.body, 'Плотность', 1, 5),
    balance: number(taste.balance, 'Баланс', 1, 5),
    balanceDescriptors: balanceDescriptors.map((item) => text(item, 'Описание баланса', 80, 1)),
    aftertasteLength,
    aftertaste: text(taste.aftertaste, 'Послевкусие', 500),
  };
}

function readPours(pours, waterGrams, isV60) {
  if (!Array.isArray(pours) || pours.length > 30) throw invalidInput('Допустимо до 30 проливов');
  if (isV60 && pours.length === 0) throw invalidInput('Добавьте хотя бы один пролив для V60');
  let previousTarget = 0;
  const ids = new Set();
  const result = pours.map((pour) => {
    if (!pour || typeof pour !== 'object' || Array.isArray(pour)) throw invalidInput('Некорректный пролив');
    const targetGrams = number(pour.targetGrams, 'Цель пролива, г', 0.1, waterGrams);
    if (targetGrams <= previousTarget) throw invalidInput('Цель каждого пролива должна быть больше предыдущей');
    const id = pour.id === undefined ? randomUUID() : text(pour.id, 'ID пролива', 100, 1);
    if (ids.has(id)) throw invalidInput('ID проливов должны быть уникальными');
    ids.add(id);
    const step = {
      id,
      targetGrams,
      waterGrams: targetGrams - previousTarget,
      pauseSec: seconds(pour.pauseSec, 'Пауза после пролива'),
      comment: text(pour.comment ?? '', 'Комментарий к проливу', 500),
    };
    previousTarget = targetGrams;
    return step;
  });
  if (result.length && previousTarget !== waterGrams) {
    throw invalidInput('Цель последнего пролива должна совпадать с общим весом воды');
  }
  return result;
}

function readRecipe(db, input) {
  const {
    title, methodId, coffeeGrams, waterGrams, beanId = null, image = '', waterTemp = 93,
    grind = '', totalTimeSec = 180, pours = [], instructions = '', taste = emptyTaste(),
  } = input;
  if (typeof methodId !== 'string' || !db.prepare('SELECT id FROM methods WHERE id = ?').get(methodId)) {
    throw invalidInput('Выберите существующий способ заваривания');
  }
  if (beanId !== null && (typeof beanId !== 'string' || !db.prepare('SELECT id FROM beans WHERE id = ?').get(beanId))) {
    throw invalidInput('Выберите существующее зерно');
  }
  return {
    methodId,
    beanId,
    details: {
      title: text(title, 'Название', 120, 3),
      coffeeGrams: number(coffeeGrams, 'Кофе, г', 0.1, 100),
      waterGrams: number(waterGrams, 'Вода, г', 0.1, 2000),
      image: imageUrl(image),
      waterTemp: number(waterTemp, 'Температура воды, °C', 60, 100),
      grind: text(grind, 'Помол', 120),
      totalTimeSec: seconds(totalTimeSec, 'Общее время'),
      pours: readPours(pours, waterGrams, methodId === 'm-v60'),
      instructions: text(instructions, 'Инструкция', 4000),
      taste: readTaste(taste),
    },
  };
}

function requireEditable(recipe) {
  if (!recipe.canEdit) throw new HttpError(403, 'forbidden', 'Редактировать можно только свои рецепты');
}

export function saveRecipe(db, userId, input, recipeId) {
  const existing = recipeId ? getRecipe(db, userId, recipeId) : null;
  if (existing) requireEditable(existing);
  const { methodId, beanId, details } = readRecipe(db, { ...existing, ...input });
  const now = new Date().toISOString();
  const id = recipeId ?? randomUUID();

  if (existing) {
    db.prepare(`
      UPDATE recipes SET method_id = ?, bean_id = ?, details = ?, updated_at = ?
      WHERE id = ? AND owner_id = ?
    `).run(methodId, beanId, JSON.stringify(details), now, id, userId);
  } else {
    db.prepare(`
      INSERT INTO recipes (id, owner_id, method_id, bean_id, details, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, userId, methodId, beanId, JSON.stringify(details), now, now);
  }
  return getRecipe(db, userId, id);
}

export function removeRecipe(db, userId, recipeId) {
  requireEditable(getRecipe(db, userId, recipeId));
  db.prepare('DELETE FROM recipes WHERE id = ? AND owner_id = ?').run(recipeId, userId);
}

export function setFavorite(db, userId, recipeId, value) {
  if (typeof value !== 'boolean') throw invalidInput('isFavorite должен быть true или false');
  getRecipe(db, userId, recipeId);
  if (value) {
    db.prepare(`
      INSERT INTO favorites (user_id, recipe_id) VALUES (?, ?)
      ON CONFLICT(user_id, recipe_id) DO NOTHING
    `).run(userId, recipeId);
  } else {
    db.prepare('DELETE FROM favorites WHERE user_id = ? AND recipe_id = ?').run(userId, recipeId);
  }
  return getRecipe(db, userId, recipeId);
}
