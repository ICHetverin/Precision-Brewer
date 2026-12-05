import { notifications } from '@mantine/notifications';
import { getErrorMessage } from '../api/client';

export const notify = {
  success: (message: string, title?: string) => notifications.show({ title, message, color: 'teal' }),
  error: (error: unknown, title = 'Не получилось') =>
    notifications.show({ title, message: getErrorMessage(error), color: 'red' }),
  invalidForm: () =>
    notifications.show({ message: 'Проверьте поля, отмеченные красным', color: 'orange' }),
};
