import { useState, type ReactNode } from 'react';
import { Button, Group, Modal, Text } from '@mantine/core';

interface ConfirmDeleteModalProps {
  opened: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function ConfirmDeleteModal({ opened, title, children, onClose, onConfirm }: ConfirmDeleteModalProps) {
  const [loading, setLoading] = useState(false);

  const confirm = async () => {
    setLoading(true);
    try {
      await onConfirm();
      onClose();
    } catch {} finally {
      setLoading(false);
    }
  };

  return (
    <Modal opened={opened} onClose={loading ? () => undefined : onClose} title={<Text fw={700}>{title}</Text>} size="sm">
      <Text size="sm" c="dimmed">
        {children}
      </Text>
      <Group justify="flex-end" mt="lg">
        <Button variant="default" onClick={onClose} disabled={loading}>
          Отмена
        </Button>
        <Button color="red" onClick={confirm} loading={loading}>
          Удалить
        </Button>
      </Group>
    </Modal>
  );
}
