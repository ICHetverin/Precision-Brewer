import { delay, http, HttpResponse } from 'msw';
import type {
  Bean,
  BeanInput,
  Paginated,
  Recipe,
  RecipeExpanded,
  RecipeInput,
  Review,
  ReviewInput,
  TasteProfile,
} from '../types/domain';
import { db, persist, resetDb, simulateErrors } from './db';

const API = '/api';

const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const norm = (s: string) => s.trim().toLowerCase();

const error = (status: number, message: string) => HttpResponse.json({ message }, { status });

const network = async () => {
  await delay(350 + Math.random() * 400);
  if (simulateErrors.get()) return error(503, 'Сервер недоступен (симуляция ошибки)');
  return null;
};

const paginate = <T>(list: T[], url: URL): Paginated<T> => {
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 10));
  return { items: list.slice((page - 1) * limit, page * limit), total: list.length, page, limit };
};

const expand = (recipe: Recipe): RecipeExpanded => {
  const reviews = db.reviews.filter((r) => r.recipeId === recipe.id);
  return {
    ...recipe,
    bean: db.beans.find((b) => b.id === recipe.beanId) ?? null,
    method: db.methods.find((m) => m.id === recipe.methodId) ?? null,
    reviewsCount: reviews.length,
    avgRating: reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : null,
  };
};

const isTaste = (t: unknown): t is TasteProfile => {
  const v = t as TasteProfile;
  return (
    !!v &&
    Array.isArray(v.aroma) &&
    Array.isArray(v.balanceDescriptors) &&
    v.body >= 1 &&
    v.body <= 5 &&
    v.balance >= 1 &&
    v.balance <= 5
  );
};

const validateRecipe = (r: Partial<RecipeInput>): string | null => {
  if (!r.title?.trim()) return 'Укажите название рецепта';
  if (!r.beanId || !db.beans.some((b) => b.id === r.beanId)) return 'Выберите существующее зерно';
  if (!r.methodId || !db.methods.some((m) => m.id === r.methodId)) return 'Выберите способ заваривания';
  if (!(Number(r.coffeeGrams) > 0) || !(Number(r.waterGrams) > 0)) return 'Граммовка должна быть больше нуля';
  if (!Array.isArray(r.pours)) return 'Некорректные проливы';
  if (!isTaste(r.taste)) return 'Некорректный вкусовой профиль';
  return null;
};

const validateBean = (b: Partial<BeanInput>): string | null => {
  if (!b.name?.trim()) return 'Укажите название зерна';
  if (!b.roaster?.trim()) return 'Укажите обжарщика';
  if (!b.country?.trim()) return 'Укажите страну';
  if (!b.process || !b.roastLevel) return 'Укажите обработку и степень обжарки';
  return null;
};

const validateReview = (r: Partial<ReviewInput>): string | null => {
  if (!r.author?.trim()) return 'Укажите имя';
  if (!(Number(r.rating) >= 1 && Number(r.rating) <= 5)) return 'Оценка от 1 до 5';
  if (!isTaste(r.taste)) return 'Некорректный вкусовой профиль';
  return null;
};

export const handlers = [
  http.post(`${API}/_dev/reset`, async () => {
    resetDb();
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(`${API}/_dev/settings`, () => HttpResponse.json({ simulateErrors: simulateErrors.get() })),
  http.put(`${API}/_dev/settings`, async ({ request }) => {
    const body = (await request.json()) as { simulateErrors: boolean };
    simulateErrors.set(Boolean(body.simulateErrors));
    return HttpResponse.json({ simulateErrors: simulateErrors.get() });
  }),

  http.get(`${API}/methods`, async () => {
    const fail = await network();
    if (fail) return fail;
    return HttpResponse.json(db.methods);
  }),

  http.get(`${API}/recipes`, async ({ request }) => {
    const fail = await network();
    if (fail) return fail;
    const url = new URL(request.url);
    const p = url.searchParams;
    const q = norm(p.get('q') ?? '');

    let list = db.recipes.map(expand);
    if (q) {
      list = list.filter((r) =>
        [r.title, r.bean?.name, r.bean?.roaster, r.bean?.country, r.method?.name, ...r.taste.aroma]
          .filter(Boolean)
          .some((s) => norm(s!).includes(q)),
      );
    }
    const methodId = p.get('methodId');
    if (methodId) list = list.filter((r) => r.methodId === methodId);
    const beanId = p.get('beanId');
    if (beanId) list = list.filter((r) => r.beanId === beanId);
    const country = p.get('country');
    if (country) list = list.filter((r) => r.bean?.country === country);
    const process = p.get('process');
    if (process) list = list.filter((r) => r.bean?.process === process);
    const roastLevel = p.get('roastLevel');
    if (roastLevel) list = list.filter((r) => r.bean?.roastLevel === roastLevel);
    if (p.get('favorite') === 'true') list = list.filter((r) => r.isFavorite);

    const sort = p.get('sort') ?? 'newest';
    list.sort((a, b) => {
      switch (sort) {
        case 'oldest':
          return a.createdAt.localeCompare(b.createdAt);
        case 'title':
          return a.title.localeCompare(b.title, 'ru');
        case 'rating':
          return (b.avgRating ?? 0) - (a.avgRating ?? 0);
        default:
          return b.createdAt.localeCompare(a.createdAt);
      }
    });

    return HttpResponse.json(paginate(list, url));
  }),

  http.get(`${API}/recipes/:id`, async ({ params }) => {
    const fail = await network();
    if (fail) return fail;
    const recipe = db.recipes.find((r) => r.id === params.id);
    if (!recipe) return error(404, 'Рецепт не найден');
    return HttpResponse.json(expand(recipe));
  }),

  http.post(`${API}/recipes`, async ({ request }) => {
    const fail = await network();
    if (fail) return fail;
    const body = (await request.json()) as RecipeInput;
    const invalid = validateRecipe(body);
    if (invalid) return error(400, invalid);
    const ts = now();
    const recipe: Recipe = {
      ...body,
      id: uid(),
      author: body.author ?? 'Аноним',
      isFavorite: body.isFavorite ?? false,
      note: body.note ?? '',
      createdAt: ts,
      updatedAt: ts,
    };
    db.recipes.unshift(recipe);
    persist();
    return HttpResponse.json(expand(recipe), { status: 201 });
  }),

  http.patch(`${API}/recipes/:id`, async ({ params, request }) => {
    const fail = await network();
    if (fail) return fail;
    const index = db.recipes.findIndex((r) => r.id === params.id);
    if (index === -1) return error(404, 'Рецепт не найден');
    const patch = (await request.json()) as Partial<Recipe>;
    const next: Recipe = { ...db.recipes[index], ...patch, id: db.recipes[index].id, updatedAt: now() };
    const invalid = validateRecipe(next);
    if (invalid) return error(400, invalid);
    db.recipes[index] = next;
    persist();
    return HttpResponse.json(expand(next));
  }),

  http.delete(`${API}/recipes/:id`, async ({ params }) => {
    const fail = await network();
    if (fail) return fail;
    const exists = db.recipes.some((r) => r.id === params.id);
    if (!exists) return error(404, 'Рецепт не найден');
    db.recipes = db.recipes.filter((r) => r.id !== params.id);
    db.reviews = db.reviews.filter((r) => r.recipeId !== params.id);
    persist();
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(`${API}/recipes/:id/reviews`, async ({ params, request }) => {
    const fail = await network();
    if (fail) return fail;
    const list = db.reviews
      .filter((r) => r.recipeId === params.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return HttpResponse.json(paginate(list, new URL(request.url)));
  }),

  http.post(`${API}/recipes/:id/reviews`, async ({ params, request }) => {
    const fail = await network();
    if (fail) return fail;
    if (!db.recipes.some((r) => r.id === params.id)) return error(404, 'Рецепт не найден');
    const body = (await request.json()) as ReviewInput;
    const invalid = validateReview(body);
    if (invalid) return error(400, invalid);
    const ts = now();
    const review: Review = { ...body, id: uid(), recipeId: String(params.id), createdAt: ts, updatedAt: ts };
    db.reviews.push(review);
    persist();
    return HttpResponse.json(review, { status: 201 });
  }),

  http.patch(`${API}/reviews/:id`, async ({ params, request }) => {
    const fail = await network();
    if (fail) return fail;
    const index = db.reviews.findIndex((r) => r.id === params.id);
    if (index === -1) return error(404, 'Отзыв не найден');
    const patch = (await request.json()) as Partial<ReviewInput>;
    const next: Review = { ...db.reviews[index], ...patch, updatedAt: now() };
    const invalid = validateReview(next);
    if (invalid) return error(400, invalid);
    db.reviews[index] = next;
    persist();
    return HttpResponse.json(next);
  }),

  http.delete(`${API}/reviews/:id`, async ({ params }) => {
    const fail = await network();
    if (fail) return fail;
    if (!db.reviews.some((r) => r.id === params.id)) return error(404, 'Отзыв не найден');
    db.reviews = db.reviews.filter((r) => r.id !== params.id);
    persist();
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(`${API}/beans`, async ({ request }) => {
    const fail = await network();
    if (fail) return fail;
    const url = new URL(request.url);
    const p = url.searchParams;
    const q = norm(p.get('q') ?? '');
    let list = [...db.beans];
    if (q) {
      list = list.filter((b) =>
        [b.name, b.roaster, b.country, b.region, b.variety, ...b.roasterNotes].some((s) => norm(s).includes(q)),
      );
    }
    const country = p.get('country');
    if (country) list = list.filter((b) => b.country === country);
    const process = p.get('process');
    if (process) list = list.filter((b) => b.process === process);
    const roastLevel = p.get('roastLevel');
    if (roastLevel) list = list.filter((b) => b.roastLevel === roastLevel);
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return HttpResponse.json(paginate(list, url));
  }),

  http.get(`${API}/beans/:id`, async ({ params }) => {
    const fail = await network();
    if (fail) return fail;
    const bean = db.beans.find((b) => b.id === params.id);
    if (!bean) return error(404, 'Зерно не найдено');
    return HttpResponse.json(bean);
  }),

  http.post(`${API}/beans`, async ({ request }) => {
    const fail = await network();
    if (fail) return fail;
    const body = (await request.json()) as BeanInput;
    const invalid = validateBean(body);
    if (invalid) return error(400, invalid);
    const ts = now();
    const bean: Bean = { ...body, id: uid(), createdAt: ts, updatedAt: ts };
    db.beans.unshift(bean);
    persist();
    return HttpResponse.json(bean, { status: 201 });
  }),

  http.patch(`${API}/beans/:id`, async ({ params, request }) => {
    const fail = await network();
    if (fail) return fail;
    const index = db.beans.findIndex((b) => b.id === params.id);
    if (index === -1) return error(404, 'Зерно не найдено');
    const patch = (await request.json()) as Partial<BeanInput>;
    const next: Bean = { ...db.beans[index], ...patch, id: db.beans[index].id, updatedAt: now() };
    const invalid = validateBean(next);
    if (invalid) return error(400, invalid);
    db.beans[index] = next;
    persist();
    return HttpResponse.json(next);
  }),

  http.delete(`${API}/beans/:id`, async ({ params }) => {
    const fail = await network();
    if (fail) return fail;
    if (!db.beans.some((b) => b.id === params.id)) return error(404, 'Зерно не найдено');
    const used = db.recipes.filter((r) => r.beanId === params.id).length;
    if (used) return error(409, `Зерно используется в рецептах (${used}). Сначала удалите или измените их`);
    db.beans = db.beans.filter((b) => b.id !== params.id);
    persist();
    return new HttpResponse(null, { status: 204 });
  }),
];
