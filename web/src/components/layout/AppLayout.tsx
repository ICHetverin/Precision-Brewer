import { AppShell, Burger, Group, NavLink, Stack, Text } from '@mantine/core';
import { useDisclosure, useMediaQuery } from '@mantine/hooks';
import { IconBook2, IconHeart, IconPlant2 } from '@tabler/icons-react';
import { NavLink as RouterNavLink, Outlet, useLocation } from 'react-router';
import { mockApiEnabled } from '../../api/mode';
import type { User } from '../../types/domain';
import { SidebarFooter } from './SidebarFooter';
import classes from './AppLayout.module.css';

const NAV = [
  { to: '/', label: 'Рецепты', icon: IconBook2 },
  { to: '/favorites', label: 'Избранное', icon: IconHeart },
  ...(mockApiEnabled ? [{ to: '/beans', label: 'Зёрна', icon: IconPlant2 }] : []),
];

export interface AppLayoutProps {
  user?: User;
  signingOut?: boolean;
  onLogout?: () => void;
}

export function AppLayout(props: AppLayoutProps) {
  const [opened, { toggle, close }] = useDisclosure(false);
  const { pathname } = useLocation();
  const isDesktop = useMediaQuery('(min-width: 48em)', true);

  return (
    <AppShell
      header={{ height: 52, collapsed: isDesktop }}
      navbar={{ width: 240, breakpoint: 'sm', collapsed: { mobile: !opened } }}
      padding={0}
    >
      <AppShell.Header className={classes.header}>
        <Group h="100%" px="md" gap="sm">
          <Burger opened={opened} onClick={toggle} size="sm" aria-label="Меню" />
          <Text fw={700}>☕ Brew Notes</Text>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar className={classes.navbar} p="xs">
        <Stack gap={2} flex={1}>
          <Group className={classes.brand} gap={8} visibleFrom="sm">
            <span className={classes.logo}>☕</span>
            <Text fw={700} size="sm">
              Brew Notes
            </Text>
          </Group>

          {NAV.map((item) => (
            <NavLink
              key={item.to}
              component={RouterNavLink}
              to={item.to}
              label={item.label}
              leftSection={<item.icon size={18} stroke={1.6} />}
              active={item.to === '/' ? pathname === '/' : pathname.startsWith(item.to)}
              onClick={close}
              className={classes.link}
            />
          ))}
        </Stack>
        <SidebarFooter {...props} />
      </AppShell.Navbar>

      <AppShell.Main>
        <div className={classes.content}>
          <Outlet />
        </div>
      </AppShell.Main>
    </AppShell>
  );
}
