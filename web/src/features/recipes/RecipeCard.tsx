import { useRef } from 'react';
import { ActionIcon, Badge, Card, Group, Menu, Rating, Skeleton, Stack, Text, UnstyledButton } from '@mantine/core';
import { IconClock, IconDots, IconDroplet, IconHeart, IconHeartFilled, IconPencil, IconTrash } from '@tabler/icons-react';
import type { RecipeExpanded } from '../../types/domain';
import { mockApiEnabled } from '../../api/mode';
import { PROCESS_LABELS } from '../../constants/dictionaries';
import { CoverImage } from '../../components/CoverImage';
import { formatDate, formatDuration, formatRatio, pluralize } from '../../utils/format';
import classes from './RecipeCard.module.css';

interface RecipeCardProps {
  recipe: RecipeExpanded;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
  favoritePending: boolean;
}

export function RecipeCard({ recipe, onOpen, onEdit, onDelete, onToggleFavorite, favoritePending }: RecipeCardProps) {
  const openButton = useRef<HTMLButtonElement>(null);
  const poursCount = recipe.pours.length;

  return (
    <Card className={classes.card} padding="md" onClick={() => {
      openButton.current?.focus();
      onOpen();
    }}>
      <Card.Section className={classes.cover}>
        <CoverImage src={recipe.image} alt={recipe.title} h={150} />
        <ActionIcon
          className={classes.fav}
          variant="default"
          radius="xl"
          aria-label={recipe.isFavorite ? 'Убрать из избранного' : 'В избранное'}
          aria-pressed={recipe.isFavorite}
          disabled={favoritePending}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite();
          }}
        >
          {recipe.isFavorite ? <IconHeartFilled size={16} color="var(--mantine-color-red-6)" /> : <IconHeart size={16} />}
        </ActionIcon>
      </Card.Section>

      <Stack gap={6} mt="sm" flex={1}>
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <UnstyledButton ref={openButton} className={classes.title}>
            <Text fw={600} lineClamp={2}>{recipe.title}</Text>
          </UnstyledButton>
          {recipe.canEdit !== false && (
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <ActionIcon variant="subtle" color="gray" aria-label="Действия" onClick={(e) => e.stopPropagation()}>
                  <IconDots size={16} />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown onClick={(e) => e.stopPropagation()}>
                <Menu.Item leftSection={<IconPencil size={14} />} onClick={onEdit}>
                  Редактировать
                </Menu.Item>
                <Menu.Item leftSection={<IconTrash size={14} />} color="red" onClick={onDelete}>
                  Удалить
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          )}
        </Group>

        {(recipe.bean || mockApiEnabled) && (
          <Text size="sm" c="dimmed" lineClamp={1}>
            {recipe.bean ? `${recipe.bean.name} · ${recipe.bean.roaster}` : 'Зерно удалено'}
          </Text>
        )}

        <Group gap={4}>
          {recipe.method && <Badge color="dark">{recipe.method.name}</Badge>}
          {recipe.bean && <Badge color="gray">{recipe.bean.country}</Badge>}
          {recipe.bean && <Badge color="gray">{PROCESS_LABELS[recipe.bean.process]}</Badge>}
        </Group>

        <Group gap="md" mt={4} c="dimmed">
          <Text size="xs">
            {recipe.coffeeGrams} г / {recipe.waterGrams} г · <b>{formatRatio(recipe.coffeeGrams, recipe.waterGrams)}</b>
          </Text>
          <Group gap={3}>
            <IconClock size={13} />
            <Text size="xs">{formatDuration(recipe.totalTimeSec)}</Text>
          </Group>
          {poursCount > 0 && (
            <Group gap={3}>
              <IconDroplet size={13} />
              <Text size="xs">
                {poursCount} {pluralize(poursCount, ['пролив', 'пролива', 'проливов'])}
              </Text>
            </Group>
          )}
        </Group>

        <Group justify="space-between" mt="auto" pt={6}>
          {mockApiEnabled && (
            <Group gap={6}>
              <Rating value={recipe.avgRating ?? 0} fractions={2} readOnly size="xs" />
              <Text size="xs" c="dimmed">{recipe.reviewsCount}</Text>
            </Group>
          )}
          <Text size="xs" c="dimmed">
            {formatDate(recipe.createdAt)}
          </Text>
        </Group>
      </Stack>
    </Card>
  );
}

export function RecipeCardSkeleton() {
  return (
    <Card padding="md">
      <Card.Section>
        <Skeleton h={150} radius={0} />
      </Card.Section>
      <Stack gap={10} mt="sm">
        <Skeleton h={16} w="80%" />
        <Skeleton h={12} w="55%" />
        <Group gap={4}>
          <Skeleton h={18} w={70} />
          <Skeleton h={18} w={60} />
          <Skeleton h={18} w={80} />
        </Group>
        <Skeleton h={12} w="70%" />
        <Group justify="space-between">
          <Skeleton h={12} w={90} />
          <Skeleton h={12} w={70} />
        </Group>
      </Stack>
    </Card>
  );
}
