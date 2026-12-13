import { AppLanguage } from '../types/shop';

export type ShippingCarrierId = 'hal' | 'anousith';

export interface ShippingCarrierInfo {
  id: ShippingCarrierId;
  value: string;
  logoUrl: string;
  labels: Record<AppLanguage, string>;
  subtitle: Record<AppLanguage, string>;
}

export const SHIPPING_CARRIERS: ShippingCarrierInfo[] = [
  {
    id: 'hal',
    value: 'ຂົນສົ່ງ HAL Logistics (ຮຸ່ງອາລຸນ)',
    logoUrl: '/assets/aistudio/unnamed_d202ac73.png',
    labels: {
      lo: 'ຮຸ່ງອາລຸນ ໂລຈິສຕິກ (HAL Logistics)',
      th: 'รุ่งอรุณ โลจิสติกส์ (HAL Logistics)',
      en: 'HAL Logistics',
      zh: 'HAL 物流 (Rung Arun)',
    },
    subtitle: {
      lo: 'ຂົນສົ່ງດ່ວນ HAL ທົ່ວປະເທດລາວ',
      th: 'ขนส่งด่วน HAL ทั่วประเทศลาว',
      en: 'Nationwide Express Delivery',
      zh: '全老挝快速物流配送',
    },
  },
  {
    id: 'anousith',
    value: 'ຂົນສົ່ງ Anousith Express (ອານຸສິດ)',
    logoUrl: '/assets/aistudio/unnamed__1__31f7e676.png',
    labels: {
      lo: 'ອານຸສິດ ເອັກສ໌ເພຣດ (Anousith Express)',
      th: 'อนุชิต เอ็กซ์เพรส (Anousith Express)',
      en: 'Anousith Express',
      zh: 'Anousith 快递',
    },
    subtitle: {
      lo: 'ຂົນສົ່ງອານຸສິດ ຄອບຄຸມທຸກແຂວງ',
      th: 'ขนส่งอนุชิต ครอบคลุมทุกแขวง',
      en: 'All-Province Courier Service',
      zh: '覆盖老挝全境快递网点',
    },
  },
];

export function getCarrierInfoByNameOrId(
  carrierId?: ShippingCarrierId,
  shippingBranch?: string
): ShippingCarrierInfo | undefined {
  if (carrierId) {
    return SHIPPING_CARRIERS.find((c) => c.id === carrierId);
  }
  if (!shippingBranch) return undefined;
  const lower = shippingBranch.toLowerCase();
  if (lower.includes('hal') || shippingBranch.includes('ຮຸ່ງອາລຸນ')) {
    return SHIPPING_CARRIERS[0];
  }
  if (lower.includes('anousith') || shippingBranch.includes('ອານຸສິດ')) {
    return SHIPPING_CARRIERS[1];
  }
  return undefined;
}

export interface LaoProvinceEntry {
  province: string;
  districts: string[];
}

export const LAO_PROVINCE_DISTRICTS: LaoProvinceEntry[] = [
  {
    province: 'ນະຄອນຫຼວງວຽງຈັນ',
    districts: [
      'ເມືອງຈັນທະບູລີ',
      'ເມືອງສີໂຄດຕະບອງ',
      'ເມືອງໄຊເສດຖາ',
      'ເມືອງສີສັດຕະນາກ',
      'ເມືອງນາຊາຍທອງ',
      'ເມືອງໄຊທານີ',
      'ເມືອງຫາດຊາຍຟອງ',
      'ເມືອງສັງທອງ',
      'ເມືອງປາກງື່ມ',
    ],
  },
  {
    province: 'ແຂວງຜົ້ງສາລີ',
    districts: [
      'ເມືອງຜົ້ງສາລີ',
      'ເມືອງໃໝ່',
      'ເມືອງຂວາ',
      'ເມືອງສຳພັນ',
      'ເມືອງບຸນເໜືອ',
      'ເມືອງຍອດອູ',
      'ເມືອງບຸນໃຕ້',
    ],
  },
  {
    province: 'ແຂວງຫຼວງນ້ຳທາ',
    districts: [
      'ເມືອງຫຼວງນ້ຳທາ',
      'ເມືອງສິງ',
      'ເມືອງລອງ',
      'ເມືອງວຽງພູຄາ',
      'ເມືອງນາແລ',
    ],
  },
  {
    province: 'ແຂວງອຸດົມໄຊ',
    districts: [
      'ເມືອງໄຊ',
      'ເມືອງຫຼາ',
      'ເມືອງນາໝໍ້',
      'ເມືອງງາ',
      'ເມືອງແບ່ງ',
      'ເມືອງຮຸນ',
      'ເມືອງປາກແບ່ງ',
    ],
  },
  {
    province: 'ແຂວງບໍ່ແກ້ວ',
    districts: [
      'ເມືອງຫ້ວຍຊາຍ',
      'ເມືອງຕົ້ນເຜິ້ງ',
      'ເມືອງເມິງ',
      'ເມືອງຜາອຸດົມ',
      'ເມືອງປາກທາ',
    ],
  },
  {
    province: 'ແຂວງຫຼວງພະບາງ',
    districts: [
      'ນະຄອນຫຼວງພະບາງ',
      'ເມືອງຊຽງເງິນ',
      'ເມືອງນານ',
      'ເມືອງປາກອູ',
      'ເມືອງນ້ຳບາກ',
      'ເມືອງງອຍ',
      'ເມືອງປາກແຊງ',
      'ເມືອງໂພນໄຊ',
      'ເມືອງຈອມເພັດ',
      'ເມືອງວຽງຄຳ',
      'ເມືອງພູຄູນ',
      'ເມືອງໂພນທອງ',
    ],
  },
  {
    province: 'ແຂວງຫົວພັນ',
    districts: [
      'ເມືອງຊຳເໜືອ',
      'ເມືອງຊຽງຄໍ້',
      'ເມືອງວຽງທອງ',
      'ເມືອງວຽງໄຊ',
      'ເມືອງຫົວເມືອງ',
      'ເມືອງຊຳໃຕ້',
      'ເມືອງສົບເບົາ',
      'ເມືອງແອດ',
      'ເມືອງກວັນ',
      'ເມືອງຊ່ອນ',
    ],
  },
  {
    province: 'ແຂວງໄຊຍະບູລີ',
    districts: [
      'ເມືອງໄຊຍະບູລີ',
      'ເມືອງຄອບ',
      'ເມືອງຫົງສາ',
      'ເມືອງເງິນ',
      'ເມືອງຊຽງຮ່ອນ',
      'ເມືອງພຽງ',
      'ເມືອງປາກລາຍ',
      'ເມືອງແກ່ນທ້າວ',
      'ເມືອງບໍ່ແຕນ',
      'ເມືອງທົ່ງມີໄຊ',
      'ເມືອງໄຊສະຖານ',
    ],
  },
  {
    province: 'ແຂວງຊຽງຂວາງ',
    districts: [
      'ເມືອງແປກ',
      'ເມືອງຄຳ',
      'ເມືອງໜອງແຮດ',
      'ເມືອງຄູນ',
      'ເມືອງໝອກໃໝ່',
      'ເມືອງພູກູດ',
      'ເມືອງຜາໄຊ',
    ],
  },
  {
    province: 'ແຂວງວຽງຈັນ',
    districts: [
      'ເມືອງໂພນໂຮງ',
      'ເມືອງທຸລະຄົມ',
      'ເມືອງແກ້ວອຸດົມ',
      'ເມືອງກາສີ',
      'ເມືອງວັງວຽງ',
      'ເມືອງເຟືອງ',
      'ເມືອງຊະນະຄາມ',
      'ເມືອງແມດ',
      'ເມືອງວຽງຄຳ',
      'ເມືອງຫີນເຫີບ',
      'ເມືອງໝື່ນ',
    ],
  },
  {
    province: 'ແຂວງບໍລິຄຳໄຊ',
    districts: [
      'ເມືອງປາກຊັນ',
      'ເມືອງທ່າພະບາດ',
      'ເມືອງປາກກະດິງ',
      'ເມືອງບໍລິຄັນ',
      'ເມືອງຄຳເກີດ',
      'ເມືອງວຽງທອງ',
      'ເມືອງໄຊຈຳພອນ',
    ],
  },
  {
    province: 'ແຂວງຄຳມ່ວນ',
    districts: [
      'ເມືອງທ່າແຂກ',
      'ເມືອງມະຫາໄຊ',
      'ເມືອງໜອງບົກ',
      'ເມືອງຫີນບູນ',
      'ເມືອງຍົມມະລາດ',
      'ເມືອງບົວລະພາ',
      'ເມືອງນາກາຍ',
      'ເມືອງເຊບັ້ງໄຟ',
      'ເມືອງໄຊບົວທອງ',
      'ເມືອງຄູນຄຳ',
    ],
  },
  {
    province: 'ແຂວງສະຫວັນນະເຂດ',
    districts: [
      'ນະຄອນໄກສອນ ພົມວິຫານ',
      'ເມືອງອຸທຸມພອນ',
      'ເມືອງອາດສະພັງທອງ',
      'ເມືອງພີນ',
      'ເມືອງເຊໂປນ',
      'ເມືອງນອງ',
      'ເມືອງທ່າປາງທອງ',
      'ເມືອງສອງຄອນ',
      'ເມືອງຈຳພອນ',
      'ເມືອງຊົນນະບູລີ',
      'ເມືອງໄຊບູລີ',
      'ເມືອງວິລະບູລີ',
      'ເມືອງອາດສະພອນ',
      'ເມືອງໄຊພູທອງ',
      'ເມືອງພະລານໄຊ',
    ],
  },
  {
    province: 'ແຂວງສາລະວັນ',
    districts: [
      'ເມືອງສາລະວັນ',
      'ເມືອງຕະໂອ້ຍ',
      'ເມືອງຕຸ້ມລານ',
      'ເມືອງລະຄອນເພັງ',
      'ເມືອງວາປີ',
      'ເມືອງຄົງເຊໂດນ',
      'ເມືອງເລົ່າງາມ',
      'ເມືອງສະມ້ວຍ',
    ],
  },
  {
    province: 'ແຂວງເຊກອງ',
    districts: [
      'ເມືອງລະມາມ',
      'ເມືອງກະລຶມ',
      'ເມືອງດາກຈຶງ',
      'ເມືອງທ່າແຕງ',
    ],
  },
  {
    province: 'ແຂວງຈຳປາສັກ',
    districts: [
      'ນະຄອນປາກເຊ',
      'ເມືອງຊະນະສົມບູນ',
      'ເມືອງບາຈຽງຈະເລີນສຸກ',
      'ເມືອງປາກຊ່ອງ',
      'ເມືອງປະທຸມພອນ',
      'ເມືອງໂພນທອງ',
      'ເມືອງຈຳປາສັກ',
      'ເມືອງສຸຂຸມາ',
      'ເມືອງມູນລະປະໂມກ',
      'ເມືອງໂຂງ',
    ],
  },
  {
    province: 'ແຂວງອັດຕະປື',
    districts: [
      'ເມືອງໄຊເສດຖາ',
      'ເມືອງສາມັກຄີໄຊ',
      'ເມືອງສະໜາມໄຊ',
      'ເມືອງສານໄຊ',
      'ເມືອງພູວົງ',
    ],
  },
  {
    province: 'ແຂວງໄຊສົມບູນ',
    districts: [
      'ເມືອງອະນຸວົງ',
      'ເມືອງລ້ອງແຈ້ງ',
      'ເມືອງລ້ອງຊານ',
      'ເມືອງຮົ່ມ',
      'ເມືອງທ່າໂທມ',
    ],
  },
];
