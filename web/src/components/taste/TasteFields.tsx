import { Input, SegmentedControl, SimpleGrid, Slider, Stack, TagsInput, TextInput } from '@mantine/core';
import type { AftertasteLength, TasteProfile } from '../../types/domain';
import {
  AFTERTASTE_LABELS,
  AROMA_SUGGESTIONS,
  BALANCE_DESCRIPTOR_SUGGESTIONS,
  BALANCE_LABELS,
  BODY_LABELS,
  toOptions,
} from '../../constants/dictionaries';

interface TasteFieldsProps {
  value: TasteProfile;
  onChange: (value: TasteProfile) => void;
}

export function TasteFields({ value, onChange }: TasteFieldsProps) {
  const set = <K extends keyof TasteProfile>(key: K, v: TasteProfile[K]) => onChange({ ...value, [key]: v });

  return (
    <Stack gap="md">
      <TagsInput
        label="Аромат (ноты)"
        description="Выберите из списка или введите свою и нажмите Enter"
        data={AROMA_SUGGESTIONS}
        value={value.aroma}
        onChange={(v) => set('aroma', v)}
        clearable
      />
      <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="lg">
        <Input.Wrapper label={`Тело: ${BODY_LABELS[value.body - 1]}`}>
          <Slider
            mt={6}
            min={1}
            max={5}
            step={1}
            value={value.body}
            onChange={(v) => set('body', v)}
            label={(v) => BODY_LABELS[v - 1]}
            marks={BODY_LABELS.map((_, i) => ({ value: i + 1 }))}
          />
        </Input.Wrapper>
        <Input.Wrapper label={`Баланс: ${BALANCE_LABELS[value.balance - 1]}`}>
          <Slider
            mt={6}
            min={1}
            max={5}
            step={1}
            value={value.balance}
            onChange={(v) => set('balance', v)}
            label={(v) => BALANCE_LABELS[v - 1]}
            marks={BALANCE_LABELS.map((_, i) => ({ value: i + 1 }))}
          />
        </Input.Wrapper>
      </SimpleGrid>
      <TagsInput
        label="Дескрипторы баланса"
        data={BALANCE_DESCRIPTOR_SUGGESTIONS}
        value={value.balanceDescriptors}
        onChange={(v) => set('balanceDescriptors', v)}
        clearable
      />
      <Input.Wrapper label="Послевкусие">
        <Stack gap="xs" mt={4}>
          <SegmentedControl
            fullWidth
            data={toOptions(AFTERTASTE_LABELS)}
            value={value.aftertasteLength}
            onChange={(v) => set('aftertasteLength', v as AftertasteLength)}
          />
          <TextInput
            placeholder="Например: чёрный чай и цедра"
            value={value.aftertaste}
            onChange={(e) => set('aftertaste', e.currentTarget.value)}
          />
        </Stack>
      </Input.Wrapper>
    </Stack>
  );
}
