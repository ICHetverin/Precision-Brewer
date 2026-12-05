import { useState } from 'react';
import {
  ActionIcon,
  Alert,
  Button,
  Divider,
  Group,
  Modal,
  NumberInput,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { randomId, useMediaQuery } from '@mantine/hooks';
import { IconInfoCircle, IconPlus, IconTrash } from '@tabler/icons-react';
import { recipesApi } from '../../api';
import { mockApiEnabled } from '../../api/mode';
import type { Pour, Recipe, RecipeExpanded, RecipeInput, TasteProfile } from '../../types/domain';
import { useAllBeans, useMethods } from '../../hooks/useReferenceData';
import { TasteFields } from '../../components/taste/TasteFields';
import { emptyTaste } from '../../components/taste/emptyTaste';
import { formatDuration, formatRatio, parseDuration } from '../../utils/format';
import { notify } from '../../utils/notify';

interface RecipeFormModalProps {
  opened: boolean;
  recipe: Recipe | null;
  onClose: () => void;
  onSaved: (recipe: RecipeExpanded, created: boolean) => void;
}

interface PourRow {
  id: string;
  time: string;
  grams: number | string;
  comment: string;
}

interface FormValues {
  title: string;
  image: string;
  author: string;
  beanId: string | null;
  methodId: string | null;
  coffeeGrams: number | string;
  waterGrams: number | string;
  waterTemp: number | string;
  grind: string;
  totalTime: string;
  pours: PourRow[];
  instructions: string;
  taste: TasteProfile;
}

const newPour = (time = '0:00', grams: number | string = ''): PourRow => ({
  id: randomId(),
  time,
  grams,
  comment: '',
});

const toFormValues = (recipe: Recipe | null): FormValues =>
  recipe
    ? {
        title: recipe.title,
        image: recipe.image,
        author: recipe.author,
        beanId: recipe.beanId,
        methodId: recipe.methodId,
        coffeeGrams: recipe.coffeeGrams,
        waterGrams: recipe.waterGrams,
        waterTemp: recipe.waterTemp,
        grind: recipe.grind,
        totalTime: formatDuration(recipe.totalTimeSec),
        pours: recipe.pours.map((p) => ({
          id: p.id,
          time: formatDuration('startSec' in p ? p.startSec : p.pauseSec),
          grams: 'targetGrams' in p ? p.targetGrams : p.waterGrams,
          comment: p.comment,
        })),
        instructions: recipe.instructions,
        taste: structuredClone(recipe.taste),
      }
    : {
        title: '',
        image: '',
        author: '',
        beanId: null,
        methodId: mockApiEnabled ? null : 'm-v60',
        coffeeGrams: 15,
        waterGrams: 250,
        waterTemp: 93,
        grind: '',
        totalTime: '3:00',
        pours: mockApiEnabled
          ? [newPour('0:00', 50)]
          : [newPour('0:45', 40), newPour('0:30', 150), newPour('0:00', 250)],
        instructions: '',
        taste: emptyTaste(),
      };

function toPours(rows: PourRow[]): Pour[] {
  if (mockApiEnabled) {
    return rows.map(({ id, time, grams, comment }) => ({
      id, startSec: parseDuration(time) ?? 0, waterGrams: Number(grams), comment: comment.trim(),
    })).sort((a, b) => a.startSec - b.startSec);
  }
  return rows.map(({ id, time, grams, comment }, index) => ({
    id,
    targetGrams: Number(grams),
    waterGrams: Number(grams) - Number(rows[index - 1]?.grams ?? 0),
    pauseSec: parseDuration(time) ?? 0,
    comment: comment.trim(),
  }));
}

function validateTargets(rows: PourRow[], water: number, requiresPour: boolean) {
  if (!rows.length) return requiresPour ? 'Добавьте хотя бы один пролив для V60' : '';
  if (rows.some((row, i) => Number(row.grams) <= Number(rows[i - 1]?.grams ?? 0))) {
    return 'Цель каждого пролива должна быть больше предыдущей';
  }
  return Number(rows.at(-1)?.grams) === water ? '' : 'Цель последнего пролива должна совпадать с общим весом воды';
}

export function RecipeFormModal({ opened, recipe, onClose, onSaved }: RecipeFormModalProps) {
  const isMobile = useMediaQuery('(max-width: 48em)');
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={<Text fw={700}>{recipe ? 'Редактировать рецепт' : 'Новый рецепт'}</Text>}
      size="xl"
      fullScreen={isMobile}
    >
      <RecipeForm key={recipe?.id ?? 'new'} recipe={recipe} onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}

function RecipeForm({ recipe, onClose, onSaved }: Omit<RecipeFormModalProps, 'opened'>) {
  const methods = useMethods();
  const beans = useAllBeans();
  const [submitting, setSubmitting] = useState(false);
  const isPouroverMethod = (value: string | null) => methods.data?.some((m) => m.id === value && m.type === 'pourover');

  const form = useForm<FormValues>({
    initialValues: toFormValues(recipe),
    validate: {
      title: (v) => (v.trim().length >= 3 ? null : 'Минимум 3 символа'),
      beanId: (v) => (mockApiEnabled && !v ? 'Выберите зерно' : null),
      methodId: (v) => (v ? null : 'Выберите способ'),
      coffeeGrams: (v) => (Number(v) > 0 ? null : 'Больше нуля'),
      waterGrams: (v) => (Number(v) > 0 ? null : 'Больше нуля'),
      waterTemp: (v) => (Number(v) >= 60 && Number(v) <= 100 ? null : '60–100 °C'),
      totalTime: (v) => (parseDuration(v) !== null ? null : 'Формат м:сс'),
      image: (v) => (!v || /^https?:\/\/.+/.test(v) ? null : 'Нужна ссылка http(s)'),
      pours: {
        time: (v, values) => (isPouroverMethod(values.methodId) && parseDuration(v) === null ? 'Формат м:сс' : null),
        grams: (v, values) => (isPouroverMethod(values.methodId) && !(Number(v) > 0) ? 'Больше нуля' : null),
      },
    },
  });

  const { values } = form;
  const isPourover = isPouroverMethod(values.methodId);
  const pouredTotal = values.pours.reduce((sum, p) => sum + (Number(p.grams) || 0), 0);
  const water = Number(values.waterGrams) || 0;
  const targetError = !mockApiEnabled && isPourover ? validateTargets(values.pours, water, values.methodId === 'm-v60') : '';

  const submit = form.onSubmit(async (v) => {
    if (submitting || methods.isLoading || methods.error || targetError || !v.methodId) return;
    const payload: RecipeInput = {
      title: v.title.trim(),
      image: v.image.trim(),
      ...(mockApiEnabled ? { author: v.author.trim() || 'Аноним' } : {}),
      beanId: v.beanId,
      methodId: v.methodId,
      coffeeGrams: Number(v.coffeeGrams),
      waterGrams: Number(v.waterGrams),
      waterTemp: Number(v.waterTemp),
      grind: v.grind.trim(),
      totalTimeSec: parseDuration(v.totalTime) ?? 0,
      pours: isPourover ? toPours(v.pours) : [],
      instructions: v.instructions.trim(),
      taste: v.taste,
    };

    setSubmitting(true);
    try {
      const saved = recipe ? await recipesApi.update(recipe.id, payload) : await recipesApi.create(payload);
      notify.success(recipe ? `Рецепт «${saved.title}» обновлён` : `Рецепт «${saved.title}» создан`);
      onSaved(saved, !recipe);
      onClose();
    } catch (e) {
      notify.error(e, 'Не удалось сохранить рецепт');
    } finally {
      setSubmitting(false);
    }
  }, notify.invalidForm);

  return (
    <form onSubmit={submit}>
      <Stack gap="md">
        <TextInput label="Название" placeholder="Например, V60 на каждый день" maxLength={120} withAsterisk {...form.getInputProps('title')} />
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <Select
            label="Зерно"
            placeholder={beans.isLoading ? 'Загрузка…' : 'Выберите зерно'}
            withAsterisk={mockApiEnabled}
            clearable={!mockApiEnabled}
            searchable
            nothingFoundMessage={mockApiEnabled ? 'Добавьте зерно на странице «Зёрна»' : 'Зерно не найдено'}
            data={(beans.data?.items ?? []).map((b) => ({ value: b.id, label: `${b.name} — ${b.roaster}` }))}
            {...form.getInputProps('beanId')}
            error={form.errors.beanId ?? (beans.error ? 'Не удалось загрузить зёрна' : undefined)}
          />
          <Select
            label="Способ заваривания"
            placeholder={methods.isLoading ? 'Загрузка…' : 'Выберите способ'}
            withAsterisk
            data={(methods.data ?? []).map((m) => ({ value: m.id, label: m.name }))}
            {...form.getInputProps('methodId')}
            error={form.errors.methodId ?? (methods.error ? 'Не удалось загрузить способы' : undefined)}
          />
          <TextInput label="Ссылка на фото" placeholder="https://…" maxLength={2048} {...form.getInputProps('image')} />
          {mockApiEnabled && <TextInput label="Автор" placeholder="Как вас подписать" {...form.getInputProps('author')} />}
        </SimpleGrid>

        <Divider label="Параметры" labelPosition="left" />
        <SimpleGrid cols={{ base: 2, sm: 4 }}>
          <NumberInput label="Кофе, г" min={0.1} max={100} decimalScale={1} withAsterisk {...form.getInputProps('coffeeGrams')} />
          <NumberInput label="Вода, г" min={0.1} max={2000} decimalScale={1} withAsterisk {...form.getInputProps('waterGrams')} />
          <NumberInput label="Температура, °C" min={60} max={100} {...form.getInputProps('waterTemp')} />
          <TextInput label="Общее время" placeholder="3:00" {...form.getInputProps('totalTime')} />
        </SimpleGrid>
        <Group gap="md" align="flex-end">
          <TextInput label="Помол" placeholder="Comandante, 24 клика" maxLength={120} flex={1} {...form.getInputProps('grind')} />
          <Paper withBorder px="sm" py={6}>
            <Text size="xs" c="dimmed">
              Соотношение
            </Text>
            <Text fw={700}>{formatRatio(Number(values.coffeeGrams), water)}</Text>
          </Paper>
        </Group>

        {isPourover && (
          <>
            <Divider
              label={mockApiEnabled ? `Проливы (${values.pours.length}) · ${pouredTotal} из ${water} г` : 'Проливы'}
              labelPosition="left"
            />
            {targetError && <Alert color="orange" icon={<IconInfoCircle size={16} />}>{targetError}</Alert>}
            {mockApiEnabled && pouredTotal !== water && values.pours.length > 0 && (
              <Alert variant="light" color="orange" icon={<IconInfoCircle size={16} />} py={6}>
                Сумма проливов не совпадает с общим количеством воды
              </Alert>
            )}
            <Stack gap="xs">
              {values.pours.map((pour, index) => (
                <Paper withBorder p="sm" key={pour.id}>
                  <Group justify="space-between" mb={4}>
                    <Text size="sm" fw={600}>Пролив {index + 1}</Text>
                    <ActionIcon
                      variant="subtle"
                      color="gray"
                      onClick={() => form.removeListItem('pours', index)}
                      aria-label={`Удалить пролив ${index + 1}`}
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  </Group>
                  <SimpleGrid cols={{ base: 2, sm: 3 }} spacing="xs">
                    <NumberInput
                      label={mockApiEnabled ? 'Вода, г' : 'Суммарная цель, г'}
                      min={0.1}
                      decimalScale={1}
                      {...form.getInputProps(`pours.${index}.grams`)}
                    />
                    <TextInput
                      label={mockApiEnabled ? 'Начало, м:сс' : 'Пауза после, м:сс'}
                      placeholder="0:45"
                      {...form.getInputProps(`pours.${index}.time`)}
                    />
                    <TextInput label="Комментарий" maxLength={500} {...form.getInputProps(`pours.${index}.comment`)} />
                  </SimpleGrid>
                </Paper>
              ))}
              <Button
                variant="default"
                size="xs"
                leftSection={<IconPlus size={14} />}
                onClick={() => {
                  const last = values.pours.at(-1);
                  const lastStart = last ? (parseDuration(last.time) ?? 0) : -30;
                  form.insertListItem('pours', newPour(mockApiEnabled ? formatDuration(lastStart + 30) : '0:00'));
                }}
                disabled={!mockApiEnabled && values.pours.length >= 30}
                w="fit-content"
              >
                Добавить пролив
              </Button>
            </Stack>
          </>
        )}

        <Textarea
          label="Что делать"
          description="Подготовка, техника пролива, на что обратить внимание"
          autosize
          minRows={3}
          maxLength={4000}
          {...form.getInputProps('instructions')}
        />

        <Divider label="Вкусовой профиль" labelPosition="left" />
        <TasteFields value={values.taste} onChange={(t) => form.setFieldValue('taste', t)} />

        <Group justify="flex-end" mt="sm">
          <Button variant="default" onClick={onClose} disabled={submitting}>
            Отмена
          </Button>
          <Button type="submit" loading={submitting} disabled={methods.isLoading || !!methods.error || !!targetError}>
            {recipe ? 'Сохранить' : 'Создать рецепт'}
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
