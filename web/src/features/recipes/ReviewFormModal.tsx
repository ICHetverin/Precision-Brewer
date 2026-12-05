import { useState } from 'react';
import { Button, Divider, Group, Input, Modal, Rating, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useMediaQuery } from '@mantine/hooks';
import { reviewsApi } from '../../api';
import type { RecipeExpanded, Review, ReviewInput, TasteProfile } from '../../types/domain';
import { TasteFields } from '../../components/taste/TasteFields';
import { notify } from '../../utils/notify';

interface ReviewFormModalProps {
  opened: boolean;
  recipe: RecipeExpanded;
  review: Review | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ReviewFormModal({ opened, recipe, review, onClose, onSaved }: ReviewFormModalProps) {
  const isMobile = useMediaQuery('(max-width: 48em)');
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={<Text fw={700}>{review ? 'Редактировать отзыв' : `Отзыв на «${recipe.title}»`}</Text>}
      size="lg"
      fullScreen={isMobile}
    >
      <ReviewForm key={review?.id ?? 'new'} recipe={recipe} review={review} onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}

function ReviewForm({ recipe, review, onClose, onSaved }: Omit<ReviewFormModalProps, 'opened'>) {
  const [submitting, setSubmitting] = useState(false);
  const form = useForm<ReviewInput>({
    initialValues: review
      ? { author: review.author, rating: review.rating, comment: review.comment, taste: structuredClone(review.taste) }
      : { author: '', rating: 0, comment: '', taste: structuredClone(recipe.taste) },
    validate: {
      author: (v) => (v.trim() ? null : 'Как вас зовут?'),
      rating: (v) => (v >= 1 ? null : 'Поставьте оценку'),
    },
  });

  const submit = form.onSubmit(async (values) => {
    setSubmitting(true);
    try {
      const data = { ...values, author: values.author.trim(), comment: values.comment.trim() };
      if (review) await reviewsApi.update(review.id, data);
      else await reviewsApi.create(recipe.id, data);
      notify.success(review ? 'Отзыв обновлён' : 'Спасибо за отзыв!');
      onSaved();
      onClose();
    } catch (e) {
      notify.error(e, 'Не удалось сохранить отзыв');
    } finally {
      setSubmitting(false);
    }
  }, notify.invalidForm);

  return (
    <form onSubmit={submit}>
      <Stack gap="md">
        <Group grow align="flex-start">
          <TextInput label="Ваше имя" withAsterisk {...form.getInputProps('author')} />
          <Input.Wrapper label="Оценка" withAsterisk error={form.errors.rating}>
            <Rating mt={8} size="lg" {...form.getInputProps('rating')} />
          </Input.Wrapper>
        </Group>
        <Textarea
          label="Как получилось?"
          placeholder="Что понравилось, что бы вы изменили"
          autosize
          minRows={3}
          {...form.getInputProps('comment')}
        />
        <Divider label="Вкусовой профиль" labelPosition="left" />
        <TasteFields value={form.values.taste} onChange={(t: TasteProfile) => form.setFieldValue('taste', t)} />
        <Group justify="flex-end" mt="sm">
          <Button variant="default" onClick={onClose} disabled={submitting}>
            Отмена
          </Button>
          <Button type="submit" loading={submitting}>
            {review ? 'Сохранить' : 'Опубликовать'}
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
