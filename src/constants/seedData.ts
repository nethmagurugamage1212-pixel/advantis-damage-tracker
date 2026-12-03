import type { SkuItem } from '../types/damage';

export const DEFAULT_SKUS: SkuItem[] = [
  { code: 'AM 549 89', description: 'Dettol 4L', source: 'default' },
  { code: 'AM 549 90', description: 'Dettol Antiseptic Liquid 1L', source: 'default' },
  { code: 'RB 102 45', description: 'Harpic Power Plus Original 500ml', source: 'default' },
  { code: 'RB 204 12', description: 'Lysol Disinfectant Surface Cleaner 975ml', source: 'default' },
  { code: 'RB 318 77', description: 'Mortein Power Booster Spray 400ml', source: 'default' },
  { code: 'RB 411 03', description: 'Vanish Oxi Action Stain Remover 1L', source: 'default' },
  { code: 'RB 519 28', description: 'Finish All-in-1 Max Dishwasher Tabs 28ct', source: 'default' },
  { code: 'RB 607 14', description: 'Air Wick Freshmatic Refill Lavender 250ml', source: 'default' },
];

export const DEFAULT_SUPERVISORS: string[] = [
  'Kasun Perera',
  'Nuwan Jayasinghe',
  'Chamara Silva',
  'Dinesh Fernando',
  'Tharindu Bandara',
];

export const DEFAULT_ADMIN_PIN = '1234';
