import { Badge, Group, Text } from '@mantine/core';
import type { TasteProfile } from '../../types/domain';
import { AFTERTASTE_LABELS, BALANCE_LABELS, BODY_LABELS } from '../../constants/dictionaries';
import { PropertyList } from '../blocks/Block';
import classes from './Taste.module.css';

export function ScaleMeter({ value, labels }: { value: number; labels: string[] }) {
  return (
    <Group gap={8} wrap="nowrap">
      <div className={classes.meter} aria-label={`${value} из 5`}>
        {labels.map((label, i) => (
          <span key={label} className={classes.segment} data-filled={i < value || undefined} />
        ))}
      </div>
      <Text size="sm">{labels[value - 1]}</Text>
    </Group>
  );
}

const Tags = ({ items }: { items: string[] }) =>
  items.length ? (
    <Group gap={4}>
      {items.map((item) => (
        <Badge key={item} color="gray">
          {item}
        </Badge>
      ))}
    </Group>
  ) : (
    <Text size="sm" c="dimmed">
      —
    </Text>
  );

export function TasteView({ taste }: { taste: TasteProfile }) {
  return (
    <PropertyList
      rows={[
        { label: 'Аромат', value: <Tags items={taste.aroma} /> },
        { label: 'Тело', value: <ScaleMeter value={taste.body} labels={BODY_LABELS} /> },
        { label: 'Баланс', value: <ScaleMeter value={taste.balance} labels={BALANCE_LABELS} /> },
        { label: 'Описание баланса', value: <Tags items={taste.balanceDescriptors} /> },
        {
          label: 'Послевкусие',
          value: (
            <span>
              <b>{AFTERTASTE_LABELS[taste.aftertasteLength]}</b>
              {taste.aftertaste ? ` · ${taste.aftertaste}` : ''}
            </span>
          ),
        },
      ]}
    />
  );
}
