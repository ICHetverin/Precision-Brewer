import type { ReactNode } from 'react';
import { Button, Paper, Stack, Text, ThemeIcon } from '@mantine/core';
import { IconAlertTriangle, IconMoodEmpty, IconRefresh } from '@tabler/icons-react';

interface ErrorStateProps {
  error: Error;
  onRetry: () => void;
  compact?: boolean;
}

export function ErrorState({ error, onRetry, compact }: ErrorStateProps) {
  return (
    <Paper withBorder p={compact ? 'md' : 'xl'}>
      <Stack align="center" gap="xs" ta="center">
        <ThemeIcon variant="light" color="red" size={compact ? 'lg' : 'xl'} radius="xl">
          <IconAlertTriangle size={compact ? 18 : 22} />
        </ThemeIcon>
        <Text fw={600}>Не удалось загрузить данные</Text>
        <Text size="sm" c="dimmed">
          {error.message}
        </Text>
        <Button variant="default" leftSection={<IconRefresh size={16} />} onClick={onRetry} mt="xs">
          Повторить
        </Button>
      </Stack>
    </Paper>
  );
}

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}

export function EmptyState({ title, description, action, compact }: EmptyStateProps) {
  return (
    <Paper withBorder p={compact ? 'md' : 'xl'} style={{ borderStyle: 'dashed' }}>
      <Stack align="center" gap="xs" ta="center">
        <ThemeIcon variant="light" color="gray" size={compact ? 'lg' : 'xl'} radius="xl">
          <IconMoodEmpty size={compact ? 18 : 22} />
        </ThemeIcon>
        <Text fw={600}>{title}</Text>
        {description && (
          <Text size="sm" c="dimmed">
            {description}
          </Text>
        )}
        {action}
      </Stack>
    </Paper>
  );
}
