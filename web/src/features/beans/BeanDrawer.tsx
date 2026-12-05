import { ActionIcon, Badge, Button, Drawer, Group, Paper, Skeleton, Stack, Text, Title, Tooltip, UnstyledButton } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { IconBook2, IconInfoCircle, IconPencil, IconTrash } from '@tabler/icons-react';
import { useNavigate } from 'react-router';
import { beansApi, recipesApi } from '../../api';
import type { Bean } from '../../types/domain';
import { useRequest } from '../../hooks/useRequest';
import { Block, PropertyList } from '../../components/blocks/Block';
import { CoverImage } from '../../components/CoverImage';
import { EmptyState, ErrorState } from '../../components/states/ListStates';
import { PROCESS_LABELS, ROAST_LABELS } from '../../constants/dictionaries';
import { formatDateTime, formatRatio } from '../../utils/format';

interface BeanDrawerProps {
  beanId: string | null;
  version: number;
  onClose: () => void;
  onEdit: (bean: Bean) => void;
  onDelete: (bean: Bean) => void;
}

export function BeanDrawer({ beanId, version, onClose, onEdit, onDelete }: BeanDrawerProps) {
  const isMobile = useMediaQuery('(max-width: 48em)');
  const bean = useRequest(beanId ? `bean:${beanId}:${version}` : null, (signal) => beansApi.get(beanId!, { signal }));

  return (
    <Drawer
      opened={beanId !== null}
      onClose={onClose}
      position="right"
      size={isMobile ? '100%' : 560}
      padding={0}
      withCloseButton={false}
    >
      {bean.isLoading && (
        <>
          <Skeleton h={180} radius={0} />
          <Stack p="xl" gap="sm">
            <Skeleton h={26} w="60%" />
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} h={14} />
            ))}
          </Stack>
        </>
      )}
      {bean.error && (
        <Stack p="lg">
          <ErrorState error={bean.error} onRetry={bean.reload} />
          <Button variant="default" onClick={onClose}>
            Закрыть
          </Button>
        </Stack>
      )}
      {bean.data && (
        <BeanDetails
          bean={bean.data}
          onClose={onClose}
          onEdit={() => onEdit(bean.data!)}
          onDelete={() => onDelete(bean.data!)}
        />
      )}
    </Drawer>
  );
}

interface BeanDetailsProps {
  bean: Bean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

function BeanDetails({ bean, onClose, onEdit, onDelete }: BeanDetailsProps) {
  const navigate = useNavigate();
  const recipes = useRequest(`bean-recipes:${bean.id}`, (signal) =>
    recipesApi.list({ page: 1, limit: 50, beanId: bean.id }, { signal }),
  );

  const renderRecipes = () => {
    if (recipes.isLoading)
      return (
        <Stack gap="xs">
          {[0, 1].map((i) => (
            <Skeleton key={i} h={48} />
          ))}
        </Stack>
      );
    if (recipes.error) return <ErrorState compact error={recipes.error} onRetry={recipes.reload} />;
    if (!recipes.data?.items.length)
      return <EmptyState compact title="С этим зерном ещё нет рецептов" />;
    return (
      <Stack gap="xs">
        {recipes.data.items.map((r) => (
          <UnstyledButton key={r.id} onClick={() => navigate(`/?recipe=${r.id}`)}>
            <Paper withBorder p="sm">
              <Group justify="space-between" wrap="nowrap">
                <div style={{ minWidth: 0 }}>
                  <Text size="sm" fw={600} lineClamp={1}>
                    {r.title}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {r.method?.name} · {r.coffeeGrams} г / {r.waterGrams} г · {formatRatio(r.coffeeGrams, r.waterGrams)}
                  </Text>
                </div>
                {r.avgRating !== null && <Badge color="gray">★ {r.avgRating.toFixed(1)}</Badge>}
              </Group>
            </Paper>
          </UnstyledButton>
        ))}
      </Stack>
    );
  };

  return (
    <>
      <CoverImage src={bean.image} alt={bean.name} h={180} />
      <Stack gap={0} px={{ base: 'md', sm: 'xl' }} pb="xl">
        <Group justify="space-between" mt="md" align="flex-start" gap="xs">
          <div style={{ flex: '1 1 240px' }}>
            <Title order={2} fz={{ base: 22, sm: 26 }}>
              {bean.name}
            </Title>
            <Text c="dimmed" size="sm">
              {bean.roaster}
            </Text>
          </div>
          <Group gap={4} wrap="nowrap">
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
          Добавлено {formatDateTime(bean.createdAt)}
        </Text>

        <Block title="Характеристики" icon={<IconInfoCircle size={14} />}>
          <PropertyList
            rows={[
              { label: 'Страна', value: bean.country },
              { label: 'Регион', value: bean.region || '—' },
              { label: 'Разновидность', value: bean.variety || '—' },
              { label: 'Обработка', value: PROCESS_LABELS[bean.process] },
              { label: 'Обжарка', value: ROAST_LABELS[bean.roastLevel] },
              { label: 'Высота', value: bean.altitude ? `${bean.altitude} м` : '—' },
              {
                label: 'Ноты обжарщика',
                value: bean.roasterNotes.length ? (
                  <Group gap={4}>
                    {bean.roasterNotes.map((n) => (
                      <Badge key={n} color="gray">
                        {n}
                      </Badge>
                    ))}
                  </Group>
                ) : (
                  '—'
                ),
              },
            ]}
          />
        </Block>

        <Block title="Рецепты с этим зерном" icon={<IconBook2 size={14} />}>
          {renderRecipes()}
        </Block>
      </Stack>
    </>
  );
}
