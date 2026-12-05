import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button, Group, Pagination, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { recipesApi } from '../../api';
import { mockApiEnabled } from '../../api/mode';
import type { RecipeExpanded, RecipeQuery } from '../../types/domain';
import { useRequest } from '../../hooks/useRequest';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useMethods } from '../../hooks/useReferenceData';
import { EmptyState, ErrorState } from '../../components/states/ListStates';
import { ConfirmDeleteModal } from '../../components/ConfirmDeleteModal';
import { notify } from '../../utils/notify';
import { pluralize } from '../../utils/format';
import { RecipeFilters } from './RecipeFilters';
import { RecipeCard, RecipeCardSkeleton } from './RecipeCard';
import { RecipeDrawer } from './RecipeDrawer';
import { RecipeFormModal } from './RecipeFormModal';
import { countActiveFilters, DEFAULT_RECIPE_FILTERS, type RecipeFiltersValue } from './filtersModel';

const PAGE_SIZE = 6;

type FormState = { mode: 'create' } | { mode: 'edit'; recipe: RecipeExpanded } | null;

export function RecipesPage({ favoritesOnly = false }: { favoritesOnly?: boolean }) {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), 400);
  const [filters, setFilters] = useState<RecipeFiltersValue>(DEFAULT_RECIPE_FILTERS);

  const favorite = favoritesOnly || filters.favorite;
  const filtersKey = JSON.stringify({ q: debouncedSearch, ...filters, favorite });
  const [pageState, setPageState] = useState({ key: filtersKey, page: 1 });
  const page = pageState.key === filtersKey ? pageState.page : 1;

  const query: RecipeQuery = {
    page,
    limit: PAGE_SIZE,
    q: debouncedSearch || undefined,
    methodId: filters.methodId ?? undefined,
    country: filters.country ?? undefined,
    process: filters.process ?? undefined,
    roastLevel: filters.roastLevel ?? undefined,
    favorite: favorite || undefined,
    sort: filters.sort,
  };
  const list = useRequest(`recipes:${JSON.stringify(query)}`, (signal) => recipesApi.list(query, { signal }));
  const methods = useMethods();

  const [searchParams, setSearchParams] = useSearchParams();
  const openedId = searchParams.get('recipe');
  const openRecipe = (id: string | null) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('recipe', id);
        else next.delete('recipe');
        return next;
      },
      { replace: !id },
    );

  const [form, setForm] = useState<FormState>(null);
  const [toDelete, setToDelete] = useState<RecipeExpanded | null>(null);
  const [version, setVersion] = useState(0);
  const [favoritePending, setFavoritePending] = useState(false);

  const activeCount = countActiveFilters(filters);
  const totalPages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.limit)) : 1;

  const afterMutation = () => {
    list.refresh();
    setVersion((v) => v + 1);
  };

  const toggleFavorite = async (recipe: RecipeExpanded) => {
    if (favoritePending) return;
    setFavoritePending(true);
    try {
      const saved = await recipesApi.setFavorite(recipe.id, !recipe.isFavorite);
      notify.success(saved.isFavorite ? 'Добавлено в избранное' : 'Убрано из избранного');
      if (favorite && !saved.isFavorite) {
        if (list.data?.items.length === 1 && page > 1) setPageState({ key: filtersKey, page: page - 1 });
        list.refresh();
      } else {
        list.setData((prev) => ({
          ...prev,
          items: prev.items.map((item) => (item.id === saved.id ? saved : item)),
        }));
      }
      return saved;
    } catch (e) {
      notify.error(e);
    } finally {
      setFavoritePending(false);
    }
  };

  const deleteRecipe = async () => {
    if (!toDelete) return;
    try {
      await recipesApi.remove(toDelete.id);
      notify.success(`Рецепт «${toDelete.title}» удалён`);
      if (openedId === toDelete.id) openRecipe(null);
      if (list.data && list.data.items.length === 1 && page > 1) setPageState({ key: filtersKey, page: page - 1 });
      list.refresh();
    } catch (e) {
      notify.error(e, 'Не удалось удалить');
      throw e;
    }
  };

  const renderList = () => {
    if (list.isLoading) {
      return (
        <SimpleGrid cols={{ base: 1, xs: 2, lg: 3 }}>
          {Array.from({ length: PAGE_SIZE }, (_, i) => (
            <RecipeCardSkeleton key={i} />
          ))}
        </SimpleGrid>
      );
    }
    if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />;
    if (!list.data || list.data.items.length === 0) {
      const filtered = activeCount > 0 || debouncedSearch;
      if (favoritesOnly && !filtered) {
        return (
          <EmptyState
            title="В избранном пока пусто"
            action={<Button component={Link} to="/" variant="default">К рецептам</Button>}
          />
        );
      }
      return filtered ? (
        <EmptyState
          title="Ничего не нашлось"
          description="Попробуйте изменить запрос или сбросить фильтры"
          action={
            <Button
              variant="default"
              onClick={() => {
                setSearch('');
                setFilters(DEFAULT_RECIPE_FILTERS);
              }}
            >
              Сбросить всё
            </Button>
          }
        />
      ) : (
        <EmptyState
          title="Рецептов пока нет"
          description="Запишите свой первый рецепт для воронки"
          action={<Button onClick={() => setForm({ mode: 'create' })}>Новый рецепт</Button>}
        />
      );
    }

    return (
      <SimpleGrid cols={{ base: 1, xs: 2, lg: 3 }}>
        {list.data.items.map((recipe) => (
          <RecipeCard
            key={recipe.id}
            recipe={recipe}
            onOpen={() => openRecipe(recipe.id)}
            onEdit={() => setForm({ mode: 'edit', recipe })}
            onDelete={() => setToDelete(recipe)}
            favoritePending={favoritePending}
            onToggleFavorite={async () => {
              if (await toggleFavorite(recipe)) setVersion((v) => v + 1);
            }}
          />
        ))}
      </SimpleGrid>
    );
  };

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={1} fz={{ base: 26, sm: 32 }}>
            {favoritesOnly ? 'Избранное' : 'Рецепты'}
          </Title>
          {list.data && (
            <Text c="dimmed" size="sm">
              {list.data.total} {pluralize(list.data.total, ['рецепт', 'рецепта', 'рецептов'])}
            </Text>
          )}
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={() => setForm({ mode: 'create' })}>
          Новый рецепт
        </Button>
      </Group>

      <RecipeFilters
        search={search}
        onSearchChange={setSearch}
        filters={filters}
        onFiltersChange={setFilters}
        methods={methods.data ?? []}
        activeCount={activeCount}
        showFavoriteFilter={!favoritesOnly}
      />

      {renderList()}

      {list.data && totalPages > 1 && (
        <Group justify="center" mt="sm">
          <Pagination
            total={totalPages}
            value={page}
            onChange={(p) => setPageState({ key: filtersKey, page: p })}
            size="sm"
            siblings={1}
          />
        </Group>
      )}

      <RecipeDrawer
        recipeId={openedId}
        version={version}
        onClose={() => openRecipe(null)}
        onEdit={(recipe) => setForm({ mode: 'edit', recipe })}
        onDelete={(recipe) => setToDelete(recipe)}
        onChanged={list.refresh}
        onToggleFavorite={toggleFavorite}
        favoritePending={favoritePending}
      />

      <RecipeFormModal
        opened={form !== null}
        recipe={form?.mode === 'edit' ? form.recipe : null}
        onClose={() => setForm(null)}
        onSaved={(saved, created) => {
          afterMutation();
          if (created) openRecipe(saved.id);
        }}
      />

      <ConfirmDeleteModal
        opened={toDelete !== null}
        title="Удалить рецепт?"
        onClose={() => setToDelete(null)}
        onConfirm={deleteRecipe}
      >
        Рецепт «{toDelete?.title}»{mockApiEnabled && ' и все отзывы к нему'} будет удалён.
      </ConfirmDeleteModal>
    </Stack>
  );
}
