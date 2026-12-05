import { useState } from 'react';
import {
  Autocomplete,
  Button,
  Group,
  Modal,
  NumberInput,
  Select,
  SimpleGrid,
  Stack,
  TagsInput,
  Text,
  TextInput,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { useMediaQuery } from '@mantine/hooks';
import { beansApi } from '../../api';
import type { Bean, BeanInput, ProcessType, RoastLevel } from '../../types/domain';
import { AROMA_SUGGESTIONS, COUNTRIES, PROCESS_LABELS, ROAST_LABELS, toOptions } from '../../constants/dictionaries';
import { notify } from '../../utils/notify';

interface BeanFormModalProps {
  opened: boolean;
  bean: Bean | null;
  onClose: () => void;
  onSaved: (bean: Bean, created: boolean) => void;
}

interface FormValues extends Omit<BeanInput, 'altitude' | 'process' | 'roastLevel'> {
  altitude: number | string;
  process: ProcessType | null;
  roastLevel: RoastLevel | null;
}

export function BeanFormModal({ opened, bean, onClose, onSaved }: BeanFormModalProps) {
  const isMobile = useMediaQuery('(max-width: 48em)');
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={<Text fw={700}>{bean ? 'Редактировать зерно' : 'Новое зерно'}</Text>}
      size="lg"
      fullScreen={isMobile}
    >
      <BeanForm key={bean?.id ?? 'new'} bean={bean} onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}

function BeanForm({ bean, onClose, onSaved }: Omit<BeanFormModalProps, 'opened'>) {
  const [submitting, setSubmitting] = useState(false);
  const form = useForm<FormValues>({
    initialValues: bean
      ? { ...bean, altitude: bean.altitude ?? '', roasterNotes: [...bean.roasterNotes] }
      : {
          name: '',
          roaster: '',
          country: '',
          region: '',
          variety: '',
          process: null,
          roastLevel: null,
          altitude: '',
          roasterNotes: [],
          image: '',
        },
    validate: {
      name: (v) => (v.trim() ? null : 'Укажите название'),
      roaster: (v) => (v.trim() ? null : 'Укажите обжарщика'),
      country: (v) => (v.trim() ? null : 'Укажите страну'),
      process: (v) => (v ? null : 'Выберите обработку'),
      roastLevel: (v) => (v ? null : 'Выберите обжарку'),
      image: (v) => (!v || /^https?:\/\/.+/.test(v) ? null : 'Нужна ссылка http(s)'),
    },
  });

  const submit = form.onSubmit(async (v) => {
    const payload: BeanInput = {
      name: v.name.trim(),
      roaster: v.roaster.trim(),
      country: v.country.trim(),
      region: v.region.trim(),
      variety: v.variety.trim(),
      process: v.process!,
      roastLevel: v.roastLevel!,
      altitude: v.altitude === '' ? null : Number(v.altitude),
      roasterNotes: v.roasterNotes,
      image: v.image.trim(),
    };
    setSubmitting(true);
    try {
      const saved = bean ? await beansApi.update(bean.id, payload) : await beansApi.create(payload);
      notify.success(bean ? `Зерно «${saved.name}» обновлено` : `Зерно «${saved.name}» добавлено`);
      onSaved(saved, !bean);
      onClose();
    } catch (e) {
      notify.error(e, 'Не удалось сохранить зерно');
    } finally {
      setSubmitting(false);
    }
  }, notify.invalidForm);

  return (
    <form onSubmit={submit}>
      <Stack gap="md">
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <TextInput label="Название лота" withAsterisk {...form.getInputProps('name')} />
          <TextInput label="Обжарщик (бренд)" withAsterisk {...form.getInputProps('roaster')} />
          <Autocomplete label="Страна" withAsterisk data={COUNTRIES} {...form.getInputProps('country')} />
          <TextInput label="Регион" {...form.getInputProps('region')} />
          <TextInput label="Разновидность" placeholder="Heirloom, Bourbon…" {...form.getInputProps('variety')} />
          <NumberInput label="Высота, м" min={0} max={3000} {...form.getInputProps('altitude')} />
          <Select label="Обработка" withAsterisk data={toOptions(PROCESS_LABELS)} {...form.getInputProps('process')} />
          <Select label="Обжарка" withAsterisk data={toOptions(ROAST_LABELS)} {...form.getInputProps('roastLevel')} />
        </SimpleGrid>
        <TagsInput label="Ноты от обжарщика" data={AROMA_SUGGESTIONS} {...form.getInputProps('roasterNotes')} />
        <TextInput label="Ссылка на фото" placeholder="https://…" {...form.getInputProps('image')} />
        <Group justify="flex-end" mt="sm">
          <Button variant="default" onClick={onClose} disabled={submitting}>
            Отмена
          </Button>
          <Button type="submit" loading={submitting}>
            {bean ? 'Сохранить' : 'Добавить'}
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
