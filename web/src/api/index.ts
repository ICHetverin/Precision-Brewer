import type {
  Bean,
  BeanInput,
  BeanQuery,
  BrewMethod,
  Id,
  Paginated,
  RecipeExpanded,
  RecipeInput,
  RecipePatch,
  RecipeQuery,
  Review,
  ReviewInput,
} from '../types/domain';
import { request } from './client';

type Opts = { signal?: AbortSignal };

export const recipesApi = {
  list: (query: RecipeQuery, { signal }: Opts = {}) =>
    request<Paginated<RecipeExpanded>>('/recipes', { query: { ...query }, signal }),
  get: (id: Id, { signal }: Opts = {}) => request<RecipeExpanded>(`/recipes/${id}`, { signal }),
  create: (data: RecipeInput) => request<RecipeExpanded>('/recipes', { method: 'POST', body: data }),
  update: (id: Id, data: RecipePatch & { isFavorite?: boolean; note?: string }) =>
    request<RecipeExpanded>(`/recipes/${id}`, { method: 'PATCH', body: data }),
  remove: (id: Id) => request<void>(`/recipes/${id}`, { method: 'DELETE' }),
};

export const reviewsApi = {
  listByRecipe: (recipeId: Id, query: { page: number; limit: number }, { signal }: Opts = {}) =>
    request<Paginated<Review>>(`/recipes/${recipeId}/reviews`, { query, signal }),
  create: (recipeId: Id, data: ReviewInput) =>
    request<Review>(`/recipes/${recipeId}/reviews`, { method: 'POST', body: data }),
  update: (id: Id, data: Partial<ReviewInput>) => request<Review>(`/reviews/${id}`, { method: 'PATCH', body: data }),
  remove: (id: Id) => request<void>(`/reviews/${id}`, { method: 'DELETE' }),
};

export const beansApi = {
  list: (query: BeanQuery, { signal }: Opts = {}) => request<Paginated<Bean>>('/beans', { query: { ...query }, signal }),
  get: (id: Id, { signal }: Opts = {}) => request<Bean>(`/beans/${id}`, { signal }),
  create: (data: BeanInput) => request<Bean>('/beans', { method: 'POST', body: data }),
  update: (id: Id, data: Partial<BeanInput>) => request<Bean>(`/beans/${id}`, { method: 'PATCH', body: data }),
  remove: (id: Id) => request<void>(`/beans/${id}`, { method: 'DELETE' }),
};

export const methodsApi = {
  list: ({ signal }: Opts = {}) => request<BrewMethod[]>('/methods', { signal }),
};

export const devApi = {
  getSettings: () => request<{ simulateErrors: boolean }>('/_dev/settings'),
  setSettings: (data: { simulateErrors: boolean }) =>
    request<{ simulateErrors: boolean }>('/_dev/settings', { method: 'PUT', body: data }),
  reset: () => request<void>('/_dev/reset', { method: 'POST' }),
};
