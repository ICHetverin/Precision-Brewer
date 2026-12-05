import type { ProcessType, RecipeSort, RoastLevel } from '../../types/domain';

export interface RecipeFiltersValue {
  methodId: string | null;
  country: string | null;
  process: ProcessType | null;
  roastLevel: RoastLevel | null;
  favorite: boolean;
  sort: RecipeSort;
}

export const DEFAULT_RECIPE_FILTERS: RecipeFiltersValue = {
  methodId: null,
  country: null,
  process: null,
  roastLevel: null,
  favorite: false,
  sort: 'newest',
};

export const RECIPE_SORT_OPTIONS: { value: RecipeSort; label: string }[] = [
  { value: 'newest', label: 'Сначала новые' },
  { value: 'oldest', label: 'Сначала старые' },
  { value: 'title', label: 'По названию' },
  { value: 'rating', label: 'По рейтингу' },
];

export const countActiveFilters = (f: RecipeFiltersValue) =>
  [f.methodId, f.country, f.process, f.roastLevel, f.favorite || null].filter(Boolean).length;
