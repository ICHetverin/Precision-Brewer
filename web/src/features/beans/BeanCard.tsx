import { ActionIcon, Badge, Card, Group, Menu, Skeleton, Stack, Text } from '@mantine/core';
import { IconDots, IconPencil, IconTrash } from '@tabler/icons-react';
import type { Bean } from '../../types/domain';
import { PROCESS_LABELS, ROAST_LABELS } from '../../constants/dictionaries';
import { CoverImage } from '../../components/CoverImage';
import { formatDate } from '../../utils/format';
import classes from '../recipes/RecipeCard.module.css';

interface BeanCardProps {
  bean: Bean;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function BeanCard({ bean, onOpen, onEdit, onDelete }: BeanCardProps) {
  return (
    <Card className={classes.card} padding="md" onClick={onOpen} role="button" tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <Card.Section>
        <CoverImage src={bean.image} alt={bean.name} h={120} />
      </Card.Section>
      <Stack gap={6} mt="sm" flex={1}>
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <div style={{ minWidth: 0 }}>
            <Text fw={600} lineClamp={1}>
              {bean.name}
            </Text>
            <Text size="sm" c="dimmed" lineClamp={1}>
              {bean.roaster}
            </Text>
          </div>
          <Menu position="bottom-end">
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
        </Group>
        <Group gap={4}>
          <Badge color="dark">{bean.country}</Badge>
          <Badge color="gray">{PROCESS_LABELS[bean.process]}</Badge>
          <Badge color="gray">{ROAST_LABELS[bean.roastLevel]}</Badge>
        </Group>
        {bean.roasterNotes.length > 0 && (
          <Text size="xs" c="dimmed" lineClamp={1}>
            {bean.roasterNotes.join(' · ')}
          </Text>
        )}
        <Text size="xs" c="dimmed" mt="auto" pt={4}>
          Добавлено {formatDate(bean.createdAt)}
        </Text>
      </Stack>
    </Card>
  );
}

export function BeanCardSkeleton() {
  return (
    <Card padding="md">
      <Card.Section>
        <Skeleton h={120} radius={0} />
      </Card.Section>
      <Stack gap={8} mt="sm">
        <Skeleton h={16} w="70%" />
        <Skeleton h={12} w="45%" />
        <Group gap={4}>
          <Skeleton h={18} w={64} />
          <Skeleton h={18} w={72} />
          <Skeleton h={18} w={56} />
        </Group>
        <Skeleton h={10} w="50%" />
      </Stack>
    </Card>
  );
}
