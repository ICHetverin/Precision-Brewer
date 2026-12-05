import { useState } from 'react';
import { Button, Group, Pagination, Select, SimpleGrid, Stack, Text, TextInput, Title } from '@mantine/core';
import { IconPlus, IconSearch, IconX } from '@tabler/icons-react';
import { beansApi } from '../../api';
import type { Bean, BeanQuery, ProcessType, RoastLevel } from '../../types/domain';
import { useRequest } from '../../hooks/useRequest';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { EmptyState, ErrorState } from '../../components/states/ListStates';
import { ConfirmDeleteModal } from '../../components/ConfirmDeleteModal';
import { COUNTRIES, PROCESS_LABELS, ROAST_LABELS, toOptions } from '../../constants/dictionaries';
import { notify } from '../../utils/notify';
import { pluralize } from '../../utils/format';
import { BeanCard, BeanCardSkeleton } from './BeanCard';
import { BeanDrawer } from './BeanDrawer';
import { BeanFormModal } from './BeanFormModal';

const PAGE_SIZE = 8;

interface BeanFilters {
  country: string | null;
  process: ProcessType | null;
  roastLevel: RoastLevel | null;
}
const DEFAULT_FILTERS: BeanFilters = { country: null, process: null, roastLevel: null };

type FormState = { mode: 'create' } | { mode: 'edit'; bean: Bean } | null;

export function BeansPage() {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), 400);
  const [filters, setFilters] = useState<BeanFilters>(DEFAULT_FILTERS);

  const filtersKey = JSON.stringify({ q: debouncedSearch, ...filters });
  const [pageState, setPageState] = useState({ key: filtersKey, page: 1 });
  const page = pageState.key === filtersKey ? pageState.page : 1;

  const query: BeanQuery = {
    page,
    limit: PAGE_SIZE,
    q: debouncedSearch || undefined,
    country: filters.country ?? undefined,
    process: filters.process ?? undefined,
    roastLevel: filters.roastLevel ?? undefined,
  };
  const list = useRequest(`beans:${JSON.stringify(query)}`, (signal) => beansApi.list(query, { signal }));

  const [openedId, setOpenedId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(null);
  const [toDelete, setToDelete] = useState<Bean | null>(null);
  const [version, setVersion] = useState(0);

  const activeCount = Object.values(filters).filter(Boolean).length;
  const totalPages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.limit)) : 1;
  const set = <K extends keyof BeanFilters>(key: K, value: BeanFilters[K]) => setFilters((f) => ({ ...f, [key]: value }));

  const deleteBean = async () => {
    if (!toDelete) return;
    try {
      await beansApi.remove(toDelete.id);
      notify.success(`Зерно «${toDelete.name}» удалено`);
      if (openedId === toDelete.id) setOpenedId(null);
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
        <SimpleGrid cols={{ base: 1, xs: 2, md: 3, lg: 4 }}>
          {Array.from({ length: PAGE_SIZE }, (_, i) => (
            <BeanCardSkeleton key={i} />
          ))}
        </SimpleGrid>
      );
    }
    if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />;
    if (!list.data || list.data.items.length === 0) {
      return activeCount > 0 || debouncedSearch ? (
        <EmptyState
          title="Ничего не нашлось"
          description="Измените запрос или сбросьте фильтры"
          action={
            <Button
              variant="default"
              onClick={() => {
                setSearch('');
                setFilters(DEFAULT_FILTERS);
              }}
            >
              Сбросить всё
            </Button>
          }
        />
      ) : (
        <EmptyState
          title="Зёрен пока нет"
          description="Добавьте пачку, которую сейчас завариваете"
          action={<Button onClick={() => setForm({ mode: 'create' })}>Добавить зерно</Button>}
        />
      );
    }
    return (
      <SimpleGrid cols={{ base: 1, xs: 2, md: 3, lg: 4 }}>
        {list.data.items.map((bean) => (
          <BeanCard
            key={bean.id}
            bean={bean}
            onOpen={() => setOpenedId(bean.id)}
            onEdit={() => setForm({ mode: 'edit', bean })}
            onDelete={() => setToDelete(bean)}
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
            Зёрна
          </Title>
          <Text c="dimmed" size="sm">
            {list.data
              ? `${list.data.total} ${pluralize(list.data.total, ['лот', 'лота', 'лотов'])}`
              : 'Каталог зерна для рецептов'}
          </Text>
        </div>
        <Button leftSection={<IconPlus size={16} />} onClick={() => setForm({ mode: 'create' })}>
          Добавить зерно
        </Button>
      </Group>

      <TextInput
        placeholder="Поиск по названию, обжарщику, региону, нотам…"
        leftSection={<IconSearch size={16} />}
        value={search}
        onChange={(e) => setSearch(e.currentTarget.value)}
        rightSection={
          search ? <IconX size={14} style={{ cursor: 'pointer' }} onClick={() => setSearch('')} aria-label="Очистить" /> : null
        }
      />
      <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="xs">
        <Select size="xs" placeholder="Страна" data={COUNTRIES} value={filters.country} onChange={(v) => set('country', v)} searchable clearable />
        <Select
          size="xs"
          placeholder="Обработка"
          data={toOptions(PROCESS_LABELS)}
          value={filters.process}
          onChange={(v) => set('process', v as ProcessType | null)}
          clearable
        />
        <Select
          size="xs"
          placeholder="Обжарка"
          data={toOptions(ROAST_LABELS)}
          value={filters.roastLevel}
          onChange={(v) => set('roastLevel', v as RoastLevel | null)}
          clearable
        />
        {activeCount > 0 && (
          <Button size="xs" variant="subtle" color="gray" leftSection={<IconX size={12} />} onClick={() => setFilters(DEFAULT_FILTERS)}>
            Сбросить ({activeCount})
          </Button>
        )}
      </SimpleGrid>

      {renderList()}

      {list.data && totalPages > 1 && (
        <Group justify="center" mt="sm">
          <Pagination total={totalPages} value={page} onChange={(p) => setPageState({ key: filtersKey, page: p })} size="sm" />
        </Group>
      )}

      <BeanDrawer
        beanId={openedId}
        version={version}
        onClose={() => setOpenedId(null)}
        onEdit={(bean) => setForm({ mode: 'edit', bean })}
        onDelete={(bean) => setToDelete(bean)}
      />
      <BeanFormModal
        opened={form !== null}
        bean={form?.mode === 'edit' ? form.bean : null}
        onClose={() => setForm(null)}
        onSaved={() => {
          list.refresh();
          setVersion((v) => v + 1);
        }}
      />
      <ConfirmDeleteModal opened={toDelete !== null} title="Удалить зерно?" onClose={() => setToDelete(null)} onConfirm={deleteBean}>
        Зерно «{toDelete?.name}» будет удалено. Если оно используется в рецептах, сервер не даст его удалить.
      </ConfirmDeleteModal>
    </Stack>
  );
}
