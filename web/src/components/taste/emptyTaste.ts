import type { TasteProfile } from '../../types/domain';

export const emptyTaste = (): TasteProfile => ({
  aroma: [],
  body: 3,
  balance: 3,
  balanceDescriptors: [],
  aftertasteLength: 'medium',
  aftertaste: '',
});
