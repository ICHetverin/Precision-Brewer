export type Id = string;

export interface User {
  id: Id;
  name: string;
  email: string;
}

export type ProcessType = 'washed' | 'natural' | 'honey' | 'anaerobic' | 'carbonic' | 'other';
export type RoastLevel = 'light' | 'medium-light' | 'medium' | 'dark';
export type MethodType = 'pourover' | 'immersion' | 'pressure';
export type AftertasteLength = 'short' | 'medium' | 'long';

export interface BrewMethod {
  id: Id;
  name: string;
  type: MethodType;
}

export interface Bean {
  id: Id;
  name: string;
  roaster: string;
  country: string;
  region: string;
  variety: string;
  process: ProcessType;
  roastLevel: RoastLevel;
  altitude: number | null;
  roasterNotes: string[];
  image: string;
  createdAt: string;
  updatedAt: string;
}

interface PourBase {
  id: Id;
  waterGrams: number;
  comment: string;
}

export type Pour = PourBase & (
  | { startSec: number }
  | { targetGrams: number; pauseSec: number }
);

export interface TasteProfile {
  aroma: string[];
  body: number;
  balance: number;
  balanceDescriptors: string[];
  aftertasteLength: AftertasteLength;
  aftertaste: string;
}

export interface Recipe {
  id: Id;
  title: string;
  image: string;
  beanId: Id | null;
  methodId: Id;
  coffeeGrams: number;
  waterGrams: number;
  waterTemp: number;
  grind: string;
  totalTimeSec: number;
  pours: Pour[];
  instructions: string;
  taste: TasteProfile;
  author: string;
  isFavorite: boolean;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecipeExpanded extends Recipe {
  bean: Bean | null;
  method: BrewMethod | null;
  canEdit?: boolean;
  reviewsCount: number;
  avgRating: number | null;
}

export interface Review {
  id: Id;
  recipeId: Id;
  author: string;
  rating: number;
  taste: TasteProfile;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export type RecipeSort = 'newest' | 'oldest' | 'title' | 'rating';

export interface RecipeQuery {
  page: number;
  limit: number;
  q?: string;
  methodId?: string;
  beanId?: string;
  country?: string;
  process?: ProcessType;
  roastLevel?: RoastLevel;
  favorite?: boolean;
  sort?: RecipeSort;
}

export interface BeanQuery {
  page: number;
  limit: number;
  q?: string;
  country?: string;
  process?: ProcessType;
  roastLevel?: RoastLevel;
}

export type RecipeInput = Omit<Recipe, 'id' | 'createdAt' | 'updatedAt' | 'isFavorite' | 'note' | 'author'> &
  Partial<Pick<Recipe, 'isFavorite' | 'note' | 'author'>>;
export type RecipePatch = Partial<RecipeInput>;
export type BeanInput = Omit<Bean, 'id' | 'createdAt' | 'updatedAt'>;
export type ReviewInput = Omit<Review, 'id' | 'recipeId' | 'createdAt' | 'updatedAt'>;
