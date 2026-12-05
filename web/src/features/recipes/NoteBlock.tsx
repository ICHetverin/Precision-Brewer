import { useState } from 'react';
import { Button, Group, Textarea } from '@mantine/core';
import { recipesApi } from '../../api';
import type { RecipeExpanded } from '../../types/domain';
import { notify } from '../../utils/notify';

interface NoteBlockProps {
  recipe: RecipeExpanded;
  onSaved: (recipe: RecipeExpanded) => void;
}

export function NoteBlock({ recipe, onSaved }: NoteBlockProps) {
  const [draft, setDraft] = useState(recipe.note);
  const [saving, setSaving] = useState(false);
  const isDirty = draft.trim() !== recipe.note.trim();

  const save = async () => {
    setSaving(true);
    try {
      const next = await recipesApi.update(recipe.id, { note: draft.trim() });
      onSaved(next);
      notify.success(next.note ? 'Заметка сохранена' : 'Заметка удалена');
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Textarea
        placeholder="Не зашло? Запишите, что попробовать в следующий раз: помол, температуру, время…"
        autosize
        minRows={2}
        value={draft}
        onChange={(e) => setDraft(e.currentTarget.value)}
        variant="filled"
      />
      {isDirty && (
        <Group justify="flex-end" mt="xs" gap="xs">
          <Button variant="default" size="xs" onClick={() => setDraft(recipe.note)} disabled={saving}>
            Отменить
          </Button>
          <Button size="xs" onClick={save} loading={saving}>
            Сохранить
          </Button>
        </Group>
      )}
    </>
  );
}
