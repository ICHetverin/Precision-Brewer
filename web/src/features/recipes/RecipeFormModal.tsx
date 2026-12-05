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
import { useMediaQuery } from '@mantine/hooks';
import { IconInfoCircle, IconPlus, IconTrash } from '@tabler/icons-react';
import { recipesApi } from '../../api';
import type { Recipe, RecipeExpanded, RecipeInput, TasteProfile } from '../../types/domain';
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
  start: string;
  waterGrams: number | string;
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

const newPour = (start = '0:00', waterGrams: number | string = ''): PourRow => ({
  id: crypto.randomUUID(),
  start,
  waterGrams,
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
          start: formatDuration(p.startSec),
          waterGrams: p.waterGrams,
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
        methodId: null,
        coffeeGrams: 15,
        waterGrams: 250,
        waterTemp: 93,
        grind: '',
        totalTime: '3:00',
        pours: [newPour('0:00', 50)],
        instructions: '',
        taste: emptyTaste(),
      };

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

  const form = useForm<FormValues>({
    initialValues: toFormValues(recipe),
    validate: {
      title: (v) => (v.trim().length >= 3 ? null : 'Минимум 3 символа'),
      beanId: (v) => (v ? null : 'Выберите зерно'),
      methodId: (v) => (v ? null : 'Выберите способ'),
      coffeeGrams: (v) => (Number(v) > 0 ? null : 'Больше нуля'),
      waterGrams: (v) => (Number(v) > 0 ? null : 'Больше нуля'),
      waterTemp: (v) => (Number(v) >= 60 && Number(v) <= 100 ? null : '60–100 °C'),
      totalTime: (v) => (parseDuration(v) !== null ? null : 'Формат м:сс'),
      image: (v) => (!v || /^https?:\/\/.+/.test(v) ? null : 'Нужна ссылка http(s)'),
      pours: {
        start: (v) => (parseDuration(v) !== null ? null : 'м:сс'),
        waterGrams: (v) => (Number(v) > 0 ? null : '> 0'),
      },
    },
  });

  const { values } = form;
  const method = methods.data?.find((m) => m.id === values.methodId);
  const isPourover = method?.type === 'pourover';
  const pouredTotal = values.pours.reduce((sum, p) => sum + (Number(p.waterGrams) || 0), 0);
  const water = Number(values.waterGrams) || 0;

  const submit = form.onSubmit(async (v) => {
    const payload: RecipeInput = {
      title: v.title.trim(),
      image: v.image.trim(),
      author: v.author.trim() || 'Аноним',
      beanId: v.beanId!,
      methodId: v.methodId!,
      coffeeGrams: Number(v.coffeeGrams),
      waterGrams: Number(v.waterGrams),
      waterTemp: Number(v.waterTemp),
      grind: v.grind.trim(),
      totalTimeSec: parseDuration(v.totalTime) ?? 0,
      pours: isPourover
        ? v.pours
            .map((p) => ({
              id: p.id,
              startSec: parseDuration(p.start) ?? 0,
              waterGrams: Number(p.waterGrams),
              comment: p.comment.trim(),
            }))
            .sort((a, b) => a.startSec - b.startSec)
        : [],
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
        <TextInput label="Название" placeholder="Например: Чайная Эфиопия в 4 пролива" withAsterisk {...form.getInputProps('title')} />
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <Select
            label="Зерно"
            placeholder={beans.isLoading ? 'Загрузка…' : 'Выберите зерно'}
            withAsterisk
            searchable
            nothingFoundMessage="Не нашлось — добавьте зерно на странице «Зёрна»"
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
          />
          <TextInput label="Ссылка на фото" placeholder="https://…" {...form.getInputProps('image')} />
          <TextInput label="Автор" placeholder="Как вас подписать" {...form.getInputProps('author')} />
        </SimpleGrid>

        <Divider label="Параметры" labelPosition="left" />
        <SimpleGrid cols={{ base: 2, sm: 4 }}>
          <NumberInput label="Кофе, г" min={1} max={100} decimalScale={1} withAsterisk {...form.getInputProps('coffeeGrams')} />
          <NumberInput label="Вода, г" min={1} max={2000} withAsterisk {...form.getInputProps('waterGrams')} />
          <NumberInput label="Температура, °C" min={60} max={100} {...form.getInputProps('waterTemp')} />
          <TextInput label="Общее время" placeholder="3:00" {...form.getInputProps('totalTime')} />
        </SimpleGrid>
        <Group gap="md" align="flex-end">
          <TextInput label="Помол" placeholder="Comandante, 24 клика" flex={1} {...form.getInputProps('grind')} />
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
              label={`Проливы (${values.pours.length}) · налито ${pouredTotal} из ${water} г`}
              labelPosition="left"
            />
            {pouredTotal !== water && values.pours.length > 0 && (
              <Alert variant="light" color="orange" icon={<IconInfoCircle size={16} />} py={6}>
                Сумма проливов не совпадает с общим количеством воды
              </Alert>
            )}
            <Stack gap="xs">
              {values.pours.map((pour, index) => (
                <Group key={pour.id} gap="xs" align="flex-start" wrap="nowrap">
                  <Text size="sm" fw={600} w={18} mt={8}>
                    {index + 1}
                  </Text>
                  <TextInput w={72} placeholder="0:45" aria-label="Время" {...form.getInputProps(`pours.${index}.start`)} />
                  <NumberInput
                    w={96}
                    placeholder="г"
                    suffix=" г"
                    min={1}
                    aria-label="Вода"
                    {...form.getInputProps(`pours.${index}.waterGrams`)}
                  />
                  <TextInput flex={1} placeholder="Комментарий" aria-label="Комментарий" {...form.getInputProps(`pours.${index}.comment`)} />
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    mt={4}
                    onClick={() => form.removeListItem('pours', index)}
                    aria-label="Удалить пролив"
                  >
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
              ))}
              <Button
                variant="default"
                size="xs"
                leftSection={<IconPlus size={14} />}
                onClick={() => {
                  const last = values.pours.at(-1);
                  const lastStart = last ? (parseDuration(last.start) ?? 0) : -30;
                  form.insertListItem('pours', newPour(formatDuration(lastStart + 30), ''));
                }}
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
          {...form.getInputProps('instructions')}
        />

        <Divider label="Вкусовой профиль" labelPosition="left" />
        <TasteFields value={values.taste} onChange={(t) => form.setFieldValue('taste', t)} />

        <Group justify="flex-end" mt="sm">
          <Button variant="default" onClick={onClose} disabled={submitting}>
            Отмена
          </Button>
          <Button type="submit" loading={submitting}>
            {recipe ? 'Сохранить' : 'Создать рецепт'}
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
