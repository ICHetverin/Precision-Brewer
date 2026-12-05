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
  User,
} from '../types/domain';
import { request } from './client';
import { mockApiEnabled } from './mode';

type Opts = { signal?: AbortSignal };

interface Credentials {
  email: string;
  password: string;
}

export const authApi = {
  current: (signal: AbortSignal) => request<{ user: User }>('/me', { signal }),
  register: (body: Credentials & { name: string }) =>
    request<{ user: User }>('/auth/register', { method: 'POST', body }),
  login: (body: Credentials) => request<{ user: User }>('/auth/login', { method: 'POST', body }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
};

export const recipesApi = {
  list: (query: RecipeQuery, { signal }: Opts = {}) =>
    request<Paginated<RecipeExpanded>>('/recipes', { query: { ...query }, signal }),
  get: (id: Id, { signal }: Opts = {}) => request<RecipeExpanded>(`/recipes/${id}`, { signal }),
  create: (data: RecipeInput) => request<RecipeExpanded>('/recipes', { method: 'POST', body: data }),
  update: (id: Id, data: RecipePatch & { isFavorite?: boolean; note?: string }) =>
    request<RecipeExpanded>(`/recipes/${id}`, { method: 'PATCH', body: data }),
  setFavorite: (id: Id, isFavorite: boolean) =>
    mockApiEnabled
      ? request<RecipeExpanded>(`/recipes/${id}`, { method: 'PATCH', body: { isFavorite } })
      : request<RecipeExpanded>(`/recipes/${id}/favorite`, { method: 'PUT', body: { isFavorite } }),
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
