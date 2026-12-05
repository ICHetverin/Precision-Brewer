import { useState } from 'react';
import { Alert, Anchor, Button, Center, Container, Paper, PasswordInput, Stack, TextInput, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { authApi } from '../../api';
import { getErrorMessage } from '../../api/client';
import type { User } from '../../types/domain';

export function AuthPage({ onAuthenticated }: { onAuthenticated: (user: User) => void }) {
  const [registering, setRegistering] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const form = useForm({
    initialValues: { name: '', email: '', password: '' },
    validate: {
      name: (value) => (registering && value.trim().length < 2 ? 'Введите имя' : null),
      email: (value) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? null : 'Введите действительный email'),
      password: (value) => (value.length >= 10 ? null : 'Минимум 10 символов'),
    },
  });

  const submit = form.onSubmit(async ({ name, email, password }) => {
    if (pending) return;
    setError('');
    setPending(true);
    try {
      const { user } = registering
        ? await authApi.register({ name, email, password })
        : await authApi.login({ email, password });
      onAuthenticated(user);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setPending(false);
    }
  });

  return (
    <Center component="main" mih="100dvh" py="xl">
      <Container size={420} w="100%">
        <Paper withBorder p={{ base: 'lg', xs: 'xl' }}>
          <form onSubmit={submit} noValidate>
            <Stack gap="md">
              <Title order={1} fz={26}>{registering ? 'Создать аккаунт' : 'Вход в Brew Notes'}</Title>
              {error && <Alert role="alert" color="red">{error}</Alert>}
              {registering && (
                <TextInput label="Имя" autoComplete="name" maxLength={80} required {...form.getInputProps('name')} />
              )}
              <TextInput
                label="Email"
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                {...form.getInputProps('email')}
              />
              <PasswordInput
                label="Пароль"
                autoComplete={registering ? 'new-password' : 'current-password'}
                maxLength={128}
                required
                {...form.getInputProps('password')}
              />
              <Button type="submit" loading={pending}>
                {registering ? 'Зарегистрироваться' : 'Войти'}
              </Button>
              <Anchor
                component="button"
                type="button"
                size="sm"
                disabled={pending}
                onClick={() => {
                  setRegistering(!registering);
                  setError('');
                  form.clearErrors();
                  form.setFieldValue('password', '');
                }}
              >
                {registering ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт'}
              </Anchor>
            </Stack>
          </form>
        </Paper>
      </Container>
    </Center>
  );
}
