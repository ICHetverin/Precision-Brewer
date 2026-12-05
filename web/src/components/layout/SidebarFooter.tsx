import { useEffect, useState } from 'react';
import { Button, Divider, Stack, Switch, Text, useComputedColorScheme, useMantineColorScheme } from '@mantine/core';
import { IconLogout, IconMoon, IconRefresh, IconSun } from '@tabler/icons-react';
import { devApi } from '../../api';
import { mockApiEnabled } from '../../api/mode';
import { notify } from '../../utils/notify';
import type { AppLayoutProps } from './AppLayout';

export function SidebarFooter({ user, signingOut, onLogout }: AppLayoutProps) {
  const { setColorScheme } = useMantineColorScheme();
  const scheme = useComputedColorScheme('light');

  return (
    <Stack gap="xs">
      <Divider />
      {user && (
        <Stack gap={2} px={6}>
          <Text size="sm" fw={600} truncate>{user.name}</Text>
          <Text size="xs" c="dimmed" title={user.email} truncate>{user.email}</Text>
        </Stack>
      )}
      <Button
        variant="subtle"
        color="gray"
        justify="flex-start"
        size="compact-sm"
        leftSection={scheme === 'dark' ? <IconSun size={16} /> : <IconMoon size={16} />}
        onClick={() => setColorScheme(scheme === 'dark' ? 'light' : 'dark')}
      >
        {scheme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
      </Button>
      {onLogout && (
        <Button
          variant="subtle"
          color="gray"
          justify="flex-start"
          size="compact-sm"
          leftSection={<IconLogout size={16} />}
          loading={signingOut}
          onClick={onLogout}
        >
          Выйти
        </Button>
      )}
      {mockApiEnabled && <MockControls />}
    </Stack>
  );
}

function MockControls() {
  const [simulateErrors, setSimulateErrors] = useState(false);

  useEffect(() => {
    devApi.getSettings().then((s) => setSimulateErrors(s.simulateErrors), () => undefined);
  }, []);

  const toggleErrors = async (value: boolean) => {
    try {
      const s = await devApi.setSettings({ simulateErrors: value });
      setSimulateErrors(s.simulateErrors);
      notify.success(value ? 'Все запросы теперь падают с ошибкой' : 'Сервер снова отвечает нормально');
    } catch (e) {
      notify.error(e);
    }
  };

  const reset = async () => {
    try {
      await devApi.reset();
      window.location.reload();
    } catch (e) {
      notify.error(e);
    }
  };

  return (
    <>
      <Text size="xs" c="dimmed" px={6} mt={4}>
        Демо-сервер (MSW)
      </Text>
      <Switch
        px={6}
        size="xs"
        label="Симулировать ошибки"
        checked={simulateErrors}
        onChange={(e) => toggleErrors(e.currentTarget.checked)}
      />
      <Button
        variant="subtle"
        color="gray"
        justify="flex-start"
        size="compact-sm"
        leftSection={<IconRefresh size={16} />}
        onClick={reset}
      >
        Сбросить демо-данные
      </Button>
    </>
  );
}
