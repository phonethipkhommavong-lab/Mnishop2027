import { AppLanguage, Product, StoreProfile } from '../types/shop';

export type SampleStore = StoreProfile;

export const STORES_STORAGE_KEY = 'minishop_stores_v1';
export const STORES_UPDATED_EVENT = 'minishop-stores-updated';

export interface ProductReview {
  id: string;
  reviewerName: string;
  rating: number;
  dateLabel: string;
  variantBought: string;
  comment: string;
  verified: boolean;
}

export interface ProductStoreMeta {
  store: StoreProfile;
  storeName: string;
  rating: number;
  soldCount: number;
  reviewCount: number;
  reviews: ProductReview[];
}

// 36 distinct sample stores rotating across all catalog items
export const SAMPLE_STORES: SampleStore[] = [
  { id: 'st-01', name: 'Vientiane Urban Store', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-02', name: 'Champa Style House', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-03', name: 'Mekong Living Studio', city: { lo: 'ຫຼວງພະບາງ', th: 'หลวงพระบาง', en: 'Luang Prabang', zh: '琅勃拉邦' } },
  { id: 'st-04', name: 'Sabaidee Home Mall', city: { lo: 'ສະຫວັນນະເຂດ', th: 'สะหวันนะเขต', en: 'Savannakhet', zh: '沙湾拿吉' } },
  { id: 'st-05', name: 'Dara Minimalist Shop', city: { lo: 'ປາກເຊ ຈຳປາສັກ', th: 'ปากเซ จำปาสัก', en: 'Pakse', zh: '巴色' } },
  { id: 'st-06', name: 'Talat Sao Select', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-07', name: 'Skyline Lifestyle Co.', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-08', name: 'Luang Prabang Atelier', city: { lo: 'ຫຼວງພະບາງ', th: 'หลวงพระบาง', en: 'Luang Prabang', zh: '琅勃拉邦' } },
  { id: 'st-09', name: 'Dongdok Fashion Hub', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-10', name: 'Namsong Gear & Bags', city: { lo: 'ວັງວຽງ', th: 'วังเวียง', en: 'Vang Vieng', zh: '万荣' } },
  { id: 'st-11', name: 'That Luang Boutique', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-12', name: 'Sengdara Official Mall', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-13', name: 'Khamphai Smart Home', city: { lo: 'ສະຫວັນນະເຂດ', th: 'สะหวันนะเขต', en: 'Savannakhet', zh: '沙湾拿吉' } },
  { id: 'st-14', name: 'Anouvong Daily Goods', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-15', name: 'Pakse Modern Market', city: { lo: 'ຈຳປາສັກ', th: 'จำปาสัก', en: 'Champasak', zh: '占巴塞' } },
  { id: 'st-16', name: 'Vela Drinkware Lab', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-17', name: 'Phonsavanh Craft Co.', city: { lo: 'ຊຽງຂວາງ', th: 'เชียงขวาง', en: 'Xiengkhouang', zh: '川圹' } },
  { id: 'st-18', name: 'Sisattanak Audio Tech', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-19', name: 'Ban Anou Streetwear', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-20', name: 'Khammouane Comfort', city: { lo: 'ຄຳມ່ວນ', th: 'คำม่วน', en: 'Khammouane', zh: '甘蒙' } },
  { id: 'st-21', name: 'Xaysettha Home Studio', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-22', name: 'Lao Nordic Essentials', city: { lo: 'ຫຼວງພະບາງ', th: 'หลวงพระบาง', en: 'Luang Prabang', zh: '琅勃拉邦' } },
  { id: 'st-23', name: 'Kaysone Tech Outlet', city: { lo: 'ສະຫວັນນະເຂດ', th: 'สะหวันนะเขต', en: 'Savannakhet', zh: '沙湾拿吉' } },
  { id: 'st-24', name: 'Mekong Breeze Store', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-25', name: 'Bokeo Outdoor Supply', city: { lo: 'ບໍ່ແກ້ວ', th: 'บ่อแก้ว', en: 'Bokeo', zh: '博胶' } },
  { id: 'st-26', name: 'Chanthabouly Apparel', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-27', name: 'Phoukhao Living Shop', city: { lo: 'ອຸດົມໄຊ', th: 'อุดมไซ', en: 'Oudomxay', zh: '乌多姆赛' } },
  { id: 'st-28', name: 'Sikhottabong Wearhouse', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-29', name: 'Nongchan Gadget Mall', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-30', name: 'Savan Premium Select', city: { lo: 'ສະຫວັນນະເຂດ', th: 'สะหวันนะเขต', en: 'Savannakhet', zh: '沙湾拿吉' } },
  { id: 'st-31', name: 'Pha That Design Lab', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-32', name: 'Houaphanh Textile Co.', city: { lo: 'ຫົວພັນ', th: 'หัวพัน', en: 'Houaphanh', zh: '华潘' } },
  { id: 'st-33', name: 'Vientiane Cozy Corner', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-34', name: 'Lao Express Flagship', city: { lo: 'ນະຄອນຫຼວງວຽງຈັນ', th: 'เวียงจันทน์', en: 'Vientiane', zh: '万象' } },
  { id: 'st-35', name: 'Champasak Pure Home', city: { lo: 'ຈຳປາສັກ', th: 'จำปาสัก', en: 'Champasak', zh: '占巴塞' } },
  { id: 'st-36', name: 'Sainyabuli Craft Mart', city: { lo: 'ໄຊຍະບູລີ', th: 'ไชยบุรี', en: 'Sainyabuli', zh: '沙耶武里' } },
];

const REVIEWER_NAMES: Record<AppLanguage, string[]> = {
  lo: [
    'ນາງ ມະນີວັນ ພ.',
    'ທ້າວ ສົມພອນ ກ.',
    'ນາງ ດາລາວັນ ສ.',
    'ທ້າວ ຄຳຫຼ້າ ວ.',
    'ນາງ ສຸກັນຍາ ຈ.',
    'ທ້າວ ບຸນມີ ທ.',
    'ນາງ ແກ້ວຕາ ນ.',
    'ທ້າວ ພອນໄຊ ລ.',
    'ນາງ ວິໄລພອນ ມ.',
    'ທ້າວ ອານຸສອນ ຂ.',
  ],
  th: [
    'คุณพลอยใส พ.',
    'คุณสมพร ก.',
    'คุณดาราวัน ส.',
    'คุณธนากร ว.',
    'คุณสุกัญญา จ.',
    'คุณณัฐพงษ์ ท.',
    'คุณแก้วตา น.',
    'คุณพรชัย ล.',
    'คุณวิไลพร ม.',
    'คุณอนุสรณ์ ข.',
  ],
  en: [
    'Manivanh P.',
    'Somphone K.',
    'Dalavanh S.',
    'Khamla V.',
    'Soukanya C.',
    'Bounmy T.',
    'Keota N.',
    'Phonesay L.',
    'Vilaiphone M.',
    'Anousone K.',
  ],
  zh: [
    '玛尼万 P.',
    '颂蓬 K.',
    '达拉万 S.',
    '坎拉 V.',
    '苏甘雅 C.',
    '本米 T.',
    '乔塔 N.',
    '蓬赛 L.',
    '维莱蓬 M.',
    '阿努颂 K.',
  ],
};

const REVIEW_COMMENTS: Record<AppLanguage, string[]> = {
  lo: [
    'ສິນຄ້າງາມກົງປົກ ຄຸນນະພາບດີຫຼາຍ ແພັກມາຢ່າງດີ ສົ່ງໄວຜ່ານຂົນສົ່ງຮອດປາຍທາງປອດໄພ ແນະນຳຮ້ານນີ້ເລີຍ!',
    'ໃຊ້ງານດີແທ້ໆ ວັດສະດຸແຂງແຮງ ສີສັນສວຍງາມຄືໃນຮູບ ຄຸ້ມຄ່າກັບລາຄາ ຈະກັບມາຊື້ຊ້ຳແນ່ນອນ.',
    'ສັ່ງມື້ວານ ມື້ນີ້ໄດ້ຮັບແລ້ວ ຮ້ານຄ້າຕອບໄວ ບໍລິການດີຫຼາຍ ຂະໜາດພໍດີເລີຍ ໃຫ້ 5 ດາວເຕັມ.',
    'ຄຸນນະພາບເກີນລາຄາ ງານລະອຽດບໍ່ມີຕຳໜິ ເໝາະສຳລັບໃຊ້ເອງ ຫຼື ຊື້ເປັນຂອງຂວັນ ປະທັບໃຈຫຼາຍ.',
    'ຫໍ່ກັນກະແທກມາແໜ້ນໜາດີ ໄດ້ຮັບສິນຄ້າຄົບຖ້ວນຕາມສີ ແລະ ຂະໜາດທີ່ເລືອກ ຊື້ກັບຮ້ານນີ້ບໍ່ຜິດຫວັງ.',
    'ລອງໃຊ້ແລ້ວມັກຫຼາຍ ເນື້ອງານດີ ທົນທານ ຄ່າສົ່ງກໍບໍ່ແພງ ໂດຍລວມພໍໃຈຫຼາຍຄັບ.',
  ],
  th: [
    'สินค้าตรงปกมาก คุณภาพดีเกินราคา แพ็คมาแน่นหนา ส่งไวถึงสาขาปลอดภัย แนะนำร้านนี้เลยครับ!',
    'ใช้งานดีมาก วัสดุดี สีสวยเหมือนในรูปทุกอย่าง คุ้มค่าสุดๆ ไว้จะกลับมาอุดหนุนร้านนี้อีกแน่นอน',
    'สั่งเมื่อวาน วันนี้ของถึงแล้ว ร้านค้าจัดส่งรวดเร็วมาก ไซซ์พอดีเป๊ะ ประทับใจให้ 5 ดาวเต็มครับ',
    'งานละเอียด ไม่มีตำหนิเลย เหมาะทั้งใช้เองและซื้อเป็นของขวัญ คุ้มราคามากๆ แนะนำเลยค่ะ',
    'ห่อกันกระแทกมาอย่างดี ได้สินค้าครบตามสีและขนาดที่กดสั่ง ร้านนี้บริการดีไม่ผิดหวังครับ',
    'ลองใช้จริงแล้วชอบมาก แข็งแรงทนทาน คิดค่าจัดส่งตามขนาดชัดเจน โดยรวมถูกใจมากค่ะ',
  ],
  en: [
    'Exactly as pictured! Great build quality, well-packed, and fast delivery to my branch. Highly recommend this store!',
    'Really impressed with the material and finish. Color matches the preview accurately—definitely worth the price.',
    'Super fast dispatch and friendly shop service. The size fits right as expected. Easy 5 stars!',
    'Clean craftsmanship with zero defects. Great for daily use or as a gift—will order again from this shop.',
    'Carefully bubble-wrapped and arrived in perfect condition with the exact color and size I selected.',
    'Using it every day now and love it. Solid quality and transparent shipping rates.',
  ],
  zh: [
    '实物和图片完全一致！做工精致、包装结实，快递很快送到网点，非常推荐这家店！',
    '材质和质感超出预期，颜色很正，性价比超高，以后还会继续回购。',
    '发货速度非常快，尺码标准刚好合适，客服也很耐心，必须给五星好评！',
    '细节处理得很好，没有任何瑕疵，自用或者送人都很合适，非常满意。',
    '防震包装很用心，收到的颜色和尺码完全正确，购物体验很棒。',
    '实际使用起来很顺手，质量扎实耐用，整体非常满意！',
  ],
};

const DATE_LABELS: Record<AppLanguage, string[]> = {
  lo: ['2 ມື້ກ່ອນ', '4 ມື້ກ່ອນ', '1 ອາທິດກ່ອນ', '2 ອາທິດກ່ອນ', '3 ອາທິດກ່ອນ'],
  th: ['2 วันที่แล้ว', '4 วันที่แล้ว', '1 สัปดาห์ที่แล้ว', '2 สัปดาห์ที่แล้ว', '3 สัปดาห์ที่แล้ว'],
  en: ['2 days ago', '4 days ago', '1 week ago', '2 weeks ago', '3 weeks ago'],
  zh: ['2天前', '4天前', '1周前', '2周前', '3周前'],
};

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function readStoreOverridesMap(): Record<string, StoreProfile> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoreProfile[] | Record<string, StoreProfile>;
    if (Array.isArray(parsed)) {
      const map: Record<string, StoreProfile> = {};
      parsed.forEach((s) => {
        if (s && typeof s.id === 'string') map[s.id] = s;
      });
      return map;
    }
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getAllStores(): StoreProfile[] {
  const overrides = readStoreOverridesMap();
  const baseIds = new Set(SAMPLE_STORES.map((s) => s.id));
  const mergedBase = SAMPLE_STORES.map((base) => {
    const custom = overrides[base.id];
    return custom
      ? {
          ...base,
          ...custom,
          city: { ...base.city, ...(custom.city || {}) },
        }
      : base;
  });
  const extraStores = Object.values(overrides).filter((s) => !baseIds.has(s.id));
  return [...extraStores, ...mergedBase];
}

export function saveStoreProfile(updated: StoreProfile): StoreProfile[] {
  const overrides = readStoreOverridesMap();
  overrides[updated.id] = updated;
  try {
    localStorage.setItem(STORES_STORAGE_KEY, JSON.stringify(overrides));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(STORES_UPDATED_EVENT));
    }
  } catch {
    // ignore storage quota errors
  }
  return getAllStores();
}

export function applyRemoteStores(remoteStores: StoreProfile[]): StoreProfile[] {
  if (!Array.isArray(remoteStores) || remoteStores.length === 0) {
    return getAllStores();
  }
  const overrides = readStoreOverridesMap();
  remoteStores.forEach((store) => {
    if (store && typeof store.id === 'string' && store.id) {
      overrides[store.id] = store;
    }
  });
  try {
    localStorage.setItem(STORES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // ignore storage quota errors
  }
  return getAllStores();
}

export function getStoreIdForProduct(product: Product): string {
  if (product.storeId) return product.storeId;
  const seed = hashString(`${product.id}|${product.sku}`);
  return SAMPLE_STORES[seed % SAMPLE_STORES.length].id;
}

export function getProductStoreMeta(
  product: Product,
  language: AppLanguage,
  storesOverride?: StoreProfile[]
): ProductStoreMeta {
  const stores = storesOverride && storesOverride.length > 0 ? storesOverride : getAllStores();
  const seed = hashString(`${product.id}|${product.sku}`);
  const explicitStore = product.storeId
    ? stores.find((s) => s.id === product.storeId)
    : undefined;
  const defaultStoreId = SAMPLE_STORES[seed % SAMPLE_STORES.length].id;
  const store =
    explicitStore ||
    stores.find((s) => s.id === defaultStoreId) ||
    SAMPLE_STORES[seed % SAMPLE_STORES.length];

  // Deterministic rating between 4.6 and 5.0
  const ratingPool = [4.7, 4.8, 4.9, 4.9, 5.0, 4.8, 4.6, 4.9];
  const rating = ratingPool[seed % ratingPool.length];

  const soldCount =
    product.soldCount && product.soldCount > 0
      ? product.soldCount
      : 140 + (seed % 1850);

  const reviewCount = Math.max(18, Math.round(soldCount * (0.14 + ((seed % 12) / 100))));

  const names = REVIEWER_NAMES[language];
  const comments = REVIEW_COMMENTS[language];
  const dates = DATE_LABELS[language];

  const reviewTotalToShow = 4;
  const reviews: ProductReview[] = Array.from({ length: reviewTotalToShow }, (_, idx) => {
    const rSeed = seed + idx * 17;
    const variant = product.variants[rSeed % product.variants.length];
    const size = product.sizes?.[rSeed % (product.sizes?.length || 1)];
    const stars = idx === 3 && rating < 4.9 ? 4 : 5;

    return {
      id: `${product.id}-rev-${idx}`,
      reviewerName: names[rSeed % names.length],
      rating: stars,
      dateLabel: dates[idx % dates.length],
      variantBought: `${variant?.label || ''}${size ? ` · ${size.label}` : ''}`,
      comment: comments[(seed + idx) % comments.length],
      verified: true,
    };
  });

  return {
    store,
    storeName: store.name,
    rating,
    soldCount,
    reviewCount,
    reviews,
  };
}
