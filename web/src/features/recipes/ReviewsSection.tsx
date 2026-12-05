import { useState } from 'react';
import { ActionIcon, Badge, Button, Collapse, Group, Menu, Paper, Rating, Skeleton, Stack, Text } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconChevronDown, IconDots, IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import { reviewsApi } from '../../api';
import type { RecipeExpanded, Review } from '../../types/domain';
import { useRequest } from '../../hooks/useRequest';
import { EmptyState, ErrorState } from '../../components/states/ListStates';
import { ConfirmDeleteModal } from '../../components/ConfirmDeleteModal';
import { TasteView } from '../../components/taste/TasteView';
import { formatDate, pluralize } from '../../utils/format';
import { notify } from '../../utils/notify';
import { ReviewFormModal } from './ReviewFormModal';

interface ReviewsSectionProps {
  recipe: RecipeExpanded;
  onChanged: () => void;
}

type FormState = { mode: 'create' } | { mode: 'edit'; review: Review } | null;

export function ReviewsSection({ recipe, onChanged }: ReviewsSectionProps) {
  const reviews = useRequest(`reviews:${recipe.id}`, (signal) =>
    reviewsApi.listByRecipe(recipe.id, { page: 1, limit: 100 }, { signal }),
  );
  const [form, setForm] = useState<FormState>(null);
  const [toDelete, setToDelete] = useState<Review | null>(null);

  const items = reviews.data?.items ?? [];
  const avg = items.length ? items.reduce((s, r) => s + r.rating, 0) / items.length : 0;

  const afterChange = () => {
    reviews.refresh();
    onChanged();
  };

  const remove = async () => {
    if (!toDelete) return;
    try {
      await reviewsApi.remove(toDelete.id);
      notify.success('Отзыв удалён');
      afterChange();
    } catch (e) {
      notify.error(e, 'Не удалось удалить отзыв');
      throw e;
    }
  };

  const renderList = () => {
    if (reviews.isLoading) {
      return (
        <Stack gap="xs">
          {[0, 1].map((i) => (
            <Paper key={i} withBorder p="sm">
              <Group justify="space-between" mb={8}>
                <Skeleton h={14} w={120} />
                <Skeleton h={14} w={80} />
              </Group>
              <Skeleton h={12} w="90%" mb={6} />
              <Skeleton h={12} w="60%" />
            </Paper>
          ))}
        </Stack>
      );
    }
    if (reviews.error) return <ErrorState compact error={reviews.error} onRetry={reviews.reload} />;
    if (items.length === 0) {
      return (
        <EmptyState
          compact
          title="Отзывов пока нет"
          description="Попробовали рецепт? Расскажите, как получилось"
        />
      );
    }
    return (
      <Stack gap="xs">
        {items.map((review) => (
          <ReviewItem
            key={review.id}
            review={review}
            onEdit={() => setForm({ mode: 'edit', review })}
            onDelete={() => setToDelete(review)}
          />
        ))}
      </Stack>
    );
  };

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        {items.length > 0 ? (
          <Group gap={8}>
            <Rating value={avg} fractions={4} readOnly size="sm" />
            <Text size="sm" fw={600}>
              {avg.toFixed(1)}
            </Text>
            <Badge color="gray">
              {items.length} {pluralize(items.length, ['отзыв', 'отзыва', 'отзывов'])}
            </Badge>
          </Group>
        ) : (
          <span />
        )}
        <Button size="xs" variant="default" leftSection={<IconPlus size={14} />} onClick={() => setForm({ mode: 'create' })}>
          Оставить отзыв
        </Button>
      </Group>

      {renderList()}

      <ReviewFormModal
        opened={form !== null}
        recipe={recipe}
        review={form?.mode === 'edit' ? form.review : null}
        onClose={() => setForm(null)}
        onSaved={afterChange}
      />
      <ConfirmDeleteModal opened={toDelete !== null} title="Удалить отзыв?" onClose={() => setToDelete(null)} onConfirm={remove}>
        Отзыв от «{toDelete?.author}» будет удалён без возможности восстановления.
      </ConfirmDeleteModal>
    </Stack>
  );
}

interface ReviewItemProps {
  review: Review;
  onEdit: () => void;
  onDelete: () => void;
}

function ReviewItem({ review, onEdit, onDelete }: ReviewItemProps) {
  const [opened, { toggle }] = useDisclosure(false);
  return (
    <Paper withBorder p="sm">
      <Group justify="space-between" wrap="nowrap" mb={4}>
        <Group gap={8}>
          <Text size="sm" fw={600}>
            {review.author}
          </Text>
          <Rating value={review.rating} readOnly size="xs" />
        </Group>
        <Group gap={4} wrap="nowrap">
          <Text size="xs" c="dimmed">
            {formatDate(review.createdAt)}
          </Text>
          <Menu position="bottom-end">
            <Menu.Target>
              <ActionIcon variant="subtle" color="gray" size="sm" aria-label="Действия с отзывом">
                <IconDots size={14} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item leftSection={<IconPencil size={14} />} onClick={onEdit}>
                Редактировать
              </Menu.Item>
              <Menu.Item leftSection={<IconTrash size={14} />} color="red" onClick={onDelete}>
                Удалить
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Group>
      </Group>
      {review.comment && <Text size="sm">{review.comment}</Text>}
      <Button
        variant="subtle"
        color="gray"
        size="compact-xs"
        mt={6}
        onClick={toggle}
        rightSection={
          <IconChevronDown size={12} style={{ transform: opened ? 'rotate(180deg)' : undefined, transition: 'transform 150ms' }} />
        }
      >
        Вкусовой профиль
      </Button>
      <Collapse in={opened}>
        <TasteView taste={review.taste} />
      </Collapse>
    </Paper>
  );
}
