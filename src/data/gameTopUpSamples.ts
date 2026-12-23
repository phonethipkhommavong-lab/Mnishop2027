import type { GamePaymentCustomField, GameTopUpPackage, StoreProfile } from '../types/shop';

export interface SampleGameTopUpRecord {
  id: string;
  name: string;
  currencyName: string;
  discountBadge: string;
  headline: string;
  subtitle: string;
  description?: string;
  regularPrice?: number;
  promoPrice?: number;
  stock?: number;
  image: string;
  logoUrl?: string;
  logoBgClass: string;
  logoImgClass: string;
  gradient: string;
  accentColor: string;
  isCustom?: boolean;
  storeId: string;
  storeName: string;
  storeLogoUrl?: string;
  paused?: boolean;
  customFields?: GamePaymentCustomField[];
  packages: GameTopUpPackage[];
}

export const DEFAULT_GAME_PAYMENT_FIELDS: GamePaymentCustomField[] = [
  {
    id: 'fld-uid',
    key: 'uid',
    label: 'ID ເກມ (UID / Player ID)',
    placeholder: 'ປ້ອນ ID ຕົວລະຄອນໃນເກມ...',
    required: true,
    fieldType: 'text',
  },
  {
    id: 'fld-server',
    key: 'server',
    label: 'ເຊີບເວີ / Zone ID (ຖ້າມີ)',
    placeholder: 'ເຊັ່ນ: Asia, 2041 ຫຼື Global',
    required: false,
    fieldType: 'text',
  },
  {
    id: 'fld-phone',
    key: 'contactPhone',
    label: 'ເບີໂທຕິດຕໍ່ສຳຮອງ',
    placeholder: '020xxxxxxxx',
    required: true,
    fieldType: 'tel',
  },
];

export const REMOVED_SAMPLE_GAME_STORE_IDS = [
  'store_game_vip_01',
  'store_game_pro_02',
  'store_game_hub_03',
] as const;

const REMOVED_SAMPLE_GAME_STORE_ID_SET: ReadonlySet<string> = new Set(
  REMOVED_SAMPLE_GAME_STORE_IDS
);

export function isRemovedSampleGameStoreId(id?: string | null): boolean {
  const clean = String(id || '').trim();
  return Boolean(clean && REMOVED_SAMPLE_GAME_STORE_ID_SET.has(clean));
}

export function isRemovedSampleGameTopUpItem(
  item?: { id?: string | null; storeId?: string | null } | null
): boolean {
  if (!item) return true;
  if (isRemovedSampleGameStoreId(item.storeId)) return true;
  const id = String(item.id || '').trim();
  if (!id) return true;
  return (
    id.startsWith('store_game_vip_01-') ||
    id.startsWith('store_game_pro_02-') ||
    id.startsWith('store_game_hub_03-') ||
    id.startsWith('game_vip_') ||
    id.startsWith('game_pro_') ||
    id.startsWith('game_hub_')
  );
}

// All built-in mock/sample Game Top-Up stores and packages have been removed for production use.
export const SAMPLE_GAME_TOPUP_STORES: StoreProfile[] = [];

export const SAMPLE_GAME_TOPUP_ITEMS: SampleGameTopUpRecord[] = [];

