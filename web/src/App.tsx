import { useEffect, useState } from 'react';
import { Center, Container, Loader } from '@mantine/core';
import { Navigate, Route, Routes, useNavigate } from 'react-router';
import { authApi } from './api';
import { ApiError, SESSION_EXPIRED_EVENT } from './api/client';
import { mockApiEnabled } from './api/mode';
import { AppLayout, type AppLayoutProps } from './components/layout/AppLayout';
import { ErrorState } from './components/states/ListStates';
import { AuthPage } from './features/auth/AuthPage';
import { RecipesPage } from './features/recipes/RecipesPage';
import { BeansPage } from './features/beans/BeansPage';
import { useRequest } from './hooks/useRequest';
import { notify } from './utils/notify';

export function App() {
  return mockApiEnabled ? <AppRoutes /> : <SessionApp />;
}

function SessionApp() {
  const navigate = useNavigate();
  const session = useRequest('session', async (signal) => {
    try {
      return (await authApi.current(signal)).user;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  });
  const { setData } = session;
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const clearSession = () => setData(() => null);
    window.addEventListener(SESSION_EXPIRED_EVENT, clearSession);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, clearSession);
  }, [setData]);

  const signOut = async () => {
    setSigningOut(true);
    try {
      await authApi.logout();
      setData(() => null);
      navigate('/', { replace: true });
    } catch (e) {
      notify.error(e, 'Не удалось выйти');
    } finally {
      setSigningOut(false);
    }
  };

  if (session.isLoading) return <Center mih="100dvh"><Loader aria-label="Загрузка аккаунта" /></Center>;
  if (session.error) {
    return (
      <Center component="main" mih="100dvh">
        <Container size={420} w="100%"><ErrorState error={session.error} onRetry={session.reload} /></Container>
      </Center>
    );
  }
  if (!session.data) return <AuthPage onAuthenticated={(user) => setData(() => user)} />;
  return <AppRoutes user={session.data} signingOut={signingOut} onLogout={signOut} />;
}

function AppRoutes(props: AppLayoutProps) {
  return (
    <Routes>
      <Route element={<AppLayout {...props} />}>
        <Route index element={<RecipesPage key="recipes" />} />
        <Route path="favorites" element={<RecipesPage key="favorites" favoritesOnly />} />
        {mockApiEnabled && <Route path="beans" element={<BeansPage />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
