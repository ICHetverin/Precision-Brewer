import { ActionIcon, Badge, Button, Drawer, Group, Skeleton, Stack, Text, Timeline, Title, Tooltip } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import {
  IconBook,
  IconDroplet,
  IconHeart,
  IconHeartFilled,
  IconMessage,
  IconNotes,
  IconPencil,
  IconPlant2,
  IconSettings,
  IconSparkles,
  IconTrash,
} from '@tabler/icons-react';
import { recipesApi } from '../../api';
import type { RecipeExpanded } from '../../types/domain';
import { useRequest } from '../../hooks/useRequest';
import { Block, PropertyList } from '../../components/blocks/Block';
import { CoverImage } from '../../components/CoverImage';
import { ErrorState } from '../../components/states/ListStates';
import { TasteView } from '../../components/taste/TasteView';
import { METHOD_TYPE_LABELS, PROCESS_LABELS, ROAST_LABELS } from '../../constants/dictionaries';
import { formatDateTime, formatDuration, formatRatio } from '../../utils/format';
import { notify } from '../../utils/notify';
import { NoteBlock } from './NoteBlock';
import { ReviewsSection } from './ReviewsSection';

interface RecipeDrawerProps {
  recipeId: string | null;
  version: number;
  onClose: () => void;
  onEdit: (recipe: RecipeExpanded) => void;
  onDelete: (recipe: RecipeExpanded) => void;
  onChanged: () => void;
}

export function RecipeDrawer({ recipeId, version, onClose, onEdit, onDelete, onChanged }: RecipeDrawerProps) {
  const isMobile = useMediaQuery('(max-width: 48em)');
  const recipe = useRequest(recipeId ? `recipe:${recipeId}:${version}` : null, (signal) =>
    recipesApi.get(recipeId!, { signal }),
  );

  return (
    <Drawer
      opened={recipeId !== null}
      onClose={onClose}
      position="right"
      size={isMobile ? '100%' : 640}
      padding={0}
      withCloseButton={false}
    >
      {recipe.isLoading && <DrawerSkeleton />}
      {recipe.error && (
        <Stack p="lg">
          <ErrorState error={recipe.error} onRetry={recipe.reload} />
          <Button variant="default" onClick={onClose}>
            Закрыть
          </Button>
        </Stack>
      )}
      {recipe.data && (
        <RecipeDetails
          recipe={recipe.data}
          onClose={onClose}
          onEdit={() => onEdit(recipe.data!)}
          onDelete={() => onDelete(recipe.data!)}
          onUpdated={(next) => {
            recipe.setData(() => next);
            onChanged();
          }}
          onReviewsChanged={() => {
            recipe.refresh();
            onChanged();
          }}
        />
      )}
    </Drawer>
  );
}

interface RecipeDetailsProps {
  recipe: RecipeExpanded;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onUpdated: (recipe: RecipeExpanded) => void;
  onReviewsChanged: () => void;
}

function RecipeDetails({ recipe, onClose, onEdit, onDelete, onUpdated, onReviewsChanged }: RecipeDetailsProps) {
  const { bean, method } = recipe;
  const isPourover = method?.type === 'pourover';

  const pouredTotal = recipe.pours.reduce((sum, p) => sum + p.waterGrams, 0);
  const cumulative = recipe.pours.reduce<number[]>((acc, p) => [...acc, (acc.at(-1) ?? 0) + p.waterGrams], []);

  const toggleFavorite = async () => {
    try {
      const next = await recipesApi.update(recipe.id, { isFavorite: !recipe.isFavorite });
      onUpdated(next);
      notify.success(next.isFavorite ? 'Добавлено в избранное' : 'Убрано из избранного');
    } catch (e) {
      notify.error(e);
    }
  };

  return (
    <>
      <CoverImage src={recipe.image} alt={recipe.title} h={{ base: 180, sm: 220 }} />
      <Stack gap={0} px={{ base: 'md', sm: 'xl' }} pb="xl">
        <Group justify="space-between" mt="md" align="flex-start" gap="xs">
          <Title order={2} fz={{ base: 22, sm: 28 }} flex="1 1 260px">
            {recipe.title}
          </Title>
          <Group gap={4} wrap="nowrap">
            <Tooltip label={recipe.isFavorite ? 'Убрать из избранного' : 'В избранное'}>
              <ActionIcon variant="subtle" color="gray" size="lg" onClick={toggleFavorite} aria-label="Избранное">
                {recipe.isFavorite ? <IconHeartFilled size={20} color="var(--mantine-color-red-6)" /> : <IconHeart size={20} />}
              </ActionIcon>
            </Tooltip>
            <Tooltip label="Редактировать">
              <ActionIcon variant="subtle" color="gray" size="lg" onClick={onEdit} aria-label="Редактировать">
                <IconPencil size={20} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label="Удалить">
              <ActionIcon variant="subtle" color="red" size="lg" onClick={onDelete} aria-label="Удалить">
                <IconTrash size={20} />
              </ActionIcon>
            </Tooltip>
            <Button variant="default" size="xs" onClick={onClose} ml={4}>
              Закрыть
            </Button>
          </Group>
        </Group>
        <Text size="xs" c="dimmed" mt={4} mb="md">
          {recipe.author} · создан {formatDateTime(recipe.createdAt)}
          {recipe.updatedAt !== recipe.createdAt && ` · изменён ${formatDateTime(recipe.updatedAt)}`}
        </Text>

        <Block title="Параметры" icon={<IconSettings size={14} />}>
          <PropertyList
            rows={[
              {
                label: 'Способ',
                value: method ? (
                  <Group gap={6}>
                    {method.name}
                    <Badge color="gray" size="xs">
                      {METHOD_TYPE_LABELS[method.type]}
                    </Badge>
                  </Group>
                ) : (
                  '—'
                ),
              },
              { label: 'Кофе / вода', value: `${recipe.coffeeGrams} г / ${recipe.waterGrams} г` },
              { label: 'Соотношение', value: <b>{formatRatio(recipe.coffeeGrams, recipe.waterGrams)}</b> },
              { label: 'Температура', value: `${recipe.waterTemp} °C` },
              { label: 'Помол', value: recipe.grind || '—' },
              { label: 'Общее время', value: formatDuration(recipe.totalTimeSec) },
              ...(isPourover ? [{ label: 'Проливов', value: String(recipe.pours.length) }] : []),
            ]}
          />
        </Block>

        <Block title="Зерно" icon={<IconPlant2 size={14} />}>
          {bean ? (
            <PropertyList
              rows={[
                { label: 'Название', value: <b>{bean.name}</b> },
                { label: 'Обжарщик', value: bean.roaster },
                { label: 'Страна, регион', value: [bean.country, bean.region].filter(Boolean).join(', ') },
                { label: 'Разновидность', value: bean.variety || '—' },
                { label: 'Обработка', value: PROCESS_LABELS[bean.process] },
                { label: 'Обжарка', value: ROAST_LABELS[bean.roastLevel] },
                { label: 'Высота', value: bean.altitude ? `${bean.altitude} м` : '—' },
                {
                  label: 'Ноты обжарщика',
                  value: bean.roasterNotes.length ? bean.roasterNotes.join(', ') : '—',
                },
              ]}
            />
          ) : (
            <Text size="sm" c="dimmed">
              Зерно было удалено
            </Text>
          )}
        </Block>

        {isPourover && recipe.pours.length > 0 && (
          <Block
            title="Проливы"
            icon={<IconDroplet size={14} />}
            actions={
              <Text size="xs" c={pouredTotal === recipe.waterGrams ? 'dimmed' : 'orange'}>
                Налито {pouredTotal} из {recipe.waterGrams} г
              </Text>
            }
          >
            <Timeline active={recipe.pours.length - 1} bulletSize={22} lineWidth={2} mt="xs">
              {recipe.pours.map((pour, i) => (
                <Timeline.Item
                  key={pour.id}
                  bullet={<Text size="10px" fw={700}>{i + 1}</Text>}
                  title={
                    <Group gap={8}>
                      <Text size="sm" fw={600}>
                        {formatDuration(pour.startSec)}
                      </Text>
                      <Text size="sm">+{pour.waterGrams} г</Text>
                      <Text size="xs" c="dimmed">
                        (всего {cumulative[i]} г)
                      </Text>
                    </Group>
                  }
                >
                  {pour.comment && (
                    <Text size="xs" c="dimmed">
                      {pour.comment}
                    </Text>
                  )}
                </Timeline.Item>
              ))}
            </Timeline>
          </Block>
        )}

        <Block title="Как заваривать" icon={<IconBook size={14} />}>
          <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
            {recipe.instructions || '—'}
          </Text>
        </Block>

        <Block title="Вкусовой профиль" icon={<IconSparkles size={14} />}>
          <TasteView taste={recipe.taste} />
        </Block>

        <Block title="Моя заметка — что изменить" icon={<IconNotes size={14} />}>
          <NoteBlock key={recipe.id} recipe={recipe} onSaved={onUpdated} />
        </Block>

        <Block title="Отзывы" icon={<IconMessage size={14} />}>
          <ReviewsSection recipe={recipe} onChanged={onReviewsChanged} />
        </Block>
      </Stack>
    </>
  );
}

function DrawerSkeleton() {
  return (
    <>
      <Skeleton h={220} radius={0} />
      <Stack p="xl" gap="sm">
        <Skeleton h={28} w="70%" />
        <Skeleton h={12} w="40%" mb="md" />
        {Array.from({ length: 3 }, (_, block) => (
          <Stack key={block} gap={8} mb="md">
            <Skeleton h={10} w={100} />
            {Array.from({ length: 4 }, (_, row) => (
              <Group key={row} grow>
                <Skeleton h={14} />
                <Skeleton h={14} />
              </Group>
            ))}
          </Stack>
        ))}
      </Stack>
    </>
  );
}
