import { Button, Chip, Group, Select, SimpleGrid, TextInput } from '@mantine/core';
import { IconHeart, IconSearch, IconX } from '@tabler/icons-react';
import type { BrewMethod, ProcessType, RecipeSort, RoastLevel } from '../../types/domain';
import { mockApiEnabled } from '../../api/mode';
import { COUNTRIES, PROCESS_LABELS, ROAST_LABELS, toOptions } from '../../constants/dictionaries';
import { DEFAULT_RECIPE_FILTERS, RECIPE_SORT_OPTIONS, type RecipeFiltersValue } from './filtersModel';

interface RecipeFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  filters: RecipeFiltersValue;
  onFiltersChange: (value: RecipeFiltersValue) => void;
  methods: BrewMethod[];
  activeCount: number;
  showFavoriteFilter: boolean;
}

export function RecipeFilters({
  search,
  onSearchChange,
  filters,
  onFiltersChange,
  methods,
  activeCount,
  showFavoriteFilter,
}: RecipeFiltersProps) {
  const set = <K extends keyof RecipeFiltersValue>(key: K, value: RecipeFiltersValue[K]) =>
    onFiltersChange({ ...filters, [key]: value });

  return (
    <>
      <TextInput
        placeholder="Поиск по названию, зерну, обжарщику, нотам…"
        aria-label="Поиск рецептов"
        leftSection={<IconSearch size={16} />}
        value={search}
        onChange={(e) => onSearchChange(e.currentTarget.value)}
        rightSection={
          search ? (
            <IconX size={14} style={{ cursor: 'pointer' }} onClick={() => onSearchChange('')} aria-label="Очистить" />
          ) : null
        }
      />
      <SimpleGrid cols={{ base: 2, md: 5 }} spacing="xs">
        <Select
          size="xs"
          placeholder="Способ"
          aria-label="Способ заваривания"
          data={methods.map((m) => ({ value: m.id, label: m.name }))}
          value={filters.methodId}
          onChange={(v) => set('methodId', v)}
          clearable
        />
        <Select
          size="xs"
          placeholder="Страна"
          aria-label="Страна"
          data={COUNTRIES}
          value={filters.country}
          onChange={(v) => set('country', v)}
          searchable
          clearable
        />
        <Select
          size="xs"
          placeholder="Обработка"
          aria-label="Обработка"
          data={toOptions(PROCESS_LABELS)}
          value={filters.process}
          onChange={(v) => set('process', v as ProcessType | null)}
          clearable
        />
        <Select
          size="xs"
          placeholder="Обжарка"
          aria-label="Обжарка"
          data={toOptions(ROAST_LABELS)}
          value={filters.roastLevel}
          onChange={(v) => set('roastLevel', v as RoastLevel | null)}
          clearable
        />
        <Select
          size="xs"
          data={mockApiEnabled ? RECIPE_SORT_OPTIONS : RECIPE_SORT_OPTIONS.filter(({ value }) => value !== 'rating')}
          value={filters.sort}
          onChange={(v) => set('sort', (v ?? 'newest') as RecipeSort)}
          allowDeselect={false}
          aria-label="Сортировка"
        />
      </SimpleGrid>
      {(showFavoriteFilter || activeCount > 0) && (
        <Group gap="xs">
          {showFavoriteFilter && (
            <Chip
              size="xs"
              checked={filters.favorite}
              onChange={(v) => set('favorite', v)}
              icon={<IconHeart size={12} />}
              variant="outline"
            >
              Только избранные
            </Chip>
          )}
          {activeCount > 0 && (
            <Button
              size="compact-xs"
              variant="subtle"
              color="gray"
              leftSection={<IconX size={12} />}
              onClick={() => onFiltersChange({ ...DEFAULT_RECIPE_FILTERS, sort: filters.sort })}
            >
              Сбросить фильтры ({activeCount})
            </Button>
          )}
        </Group>
      )}
    </>
  );
}
