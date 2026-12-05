import type { ReactNode } from 'react';
import { Group, Text } from '@mantine/core';
import classes from './Block.module.css';

interface BlockProps {
  title: string;
  icon?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}

export function Block({ title, icon, actions, children }: BlockProps) {
  return (
    <section className={classes.block}>
      <Group justify="space-between" mb={8} wrap="nowrap">
        <Group gap={6} className={classes.title}>
          {icon}
          <Text size="xs" fw={600} tt="uppercase" c="dimmed" lts={0.4}>
            {title}
          </Text>
        </Group>
        {actions}
      </Group>
      {children}
    </section>
  );
}

interface PropertyRow {
  label: string;
  value: ReactNode;
}

export function PropertyList({ rows }: { rows: PropertyRow[] }) {
  return (
    <dl className={classes.props}>
      {rows.map((row) => (
        <div key={row.label} className={classes.row}>
          <dt className={classes.label}>{row.label}</dt>
          <dd className={classes.value}>{row.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}
