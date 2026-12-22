import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  FileCheck2,
  Gamepad2,
  ImagePlus,
  Landmark,
  LogIn,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Store,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppLanguage,
  CustomerBankId,
  CustomerProfile,
  KycDocumentType,
  ShopApplicationRecord,
  ShopType,
} from '../types/shop';
import { LAO_PROVINCE_DISTRICTS } from '../data/laoShipping';
import { LOGO_ADMIN_MSHOP_URL } from '../data/brandLogos';
import { BankLogo, CUSTOMER_BANK_OPTIONS } from './BankLogos';
import { LiveCameraCaptureModal } from './LiveCameraCaptureModal';
import { AdminLanguageDropdown } from './admin/AdminLanguageDropdown';
import { compressImageFileToDataUrl } from '../utils/safeImage';
import { convertLogoFileToTransparentPngDataUrl } from '../utils/logoTransparency';
import { SubmitShopApplicationPayload } from '../services/accountSyncService';

const DOC_TYPE_OPTIONS: Array<{ id: KycDocumentType; label: string }> = [
  { id: 'id_card', label: 'ບັດປະຈຳຕົວ' },
  { id: 'passport', label: 'ໜັງສືຜ່ານແດນ (Passport)' },
  { id: 'family_book', label: 'ສຳມະໂນຄົວ' },
  { id: 'driver_license', label: 'ໃບຂັບຂີ່' },
];

const PROFANITY_LIST = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'ควย',
  'เหี้ย',
  'สัส',
  'เย็ด',
  'ມຶງ',
  'ກູ',
  'ສັດ',
  'ຫີ',
  'ຄວຍ',
  'ສີ້',
];

const BLOCKED_EMAIL_DOMAINS = new Set([
  'example.com',
  'example.org',
  'test.com',
  'test.local',
  'localhost',
  'invalid.com',
  'mailinator.com',
  'tempmail.com',
  '10minutemail.com',
  'guerrillamail.com',
  'yopmail.com',
  'fake.com',
  'asdf.com',
]);

export function validateShopEmail(rawEmail: string): {
  status: 'empty' | 'valid' | 'invalid';
  message?: string;
} {
  const email = rawEmail.trim().toLowerCase();
  if (!email) return { status: 'empty' };
  const emailRegex = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,12}$/i;
  if (!emailRegex.test(email)) {
    return {
      status: 'invalid',
      message: 'ອີເມວນີ້ບໍ່ສາມາດໃຊ້ງານໄດ້ ກະລຸນາກວດສອບຮູບແບບອີເມວໃຫ້ຖືກຕ້ອງ',
    };
  }
  const [localPart, domainPart] = email.split('@');
  if (
    !localPart ||
    localPart.length < 2 ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..') ||
    !domainPart ||
    domainPart.startsWith('-') ||
    domainPart.endsWith('-') ||
    domainPart.includes('..') ||
    BLOCKED_EMAIL_DOMAINS.has(domainPart)
  ) {
    return {
      status: 'invalid',
      message:
        'ອີເມວນີ້ບໍ່ສາມາດໃຊ້ງານໄດ້ ກະລຸນາໃຊ້ອີເມວຈິງທີ່ສາມາດຕິດຕໍ່ໄດ້ (ເຊັ່ນ @gmail.com)',
    };
  }
  const domainLabels = domainPart.split('.');
  const tld = domainLabels[domainLabels.length - 1];
  if (!tld || tld.length < 2 || domainLabels.some((lbl) => !lbl.length)) {
    return {
      status: 'invalid',
      message: 'ໂດເມນອີເມວບໍ່ຖືກຕ້ອງ ບໍ່ສາມາດໃຊ້ງານໄດ້',
    };
  }
  return { status: 'valid' };
}

function containsProfanity(text: string): boolean {
  const lower = text.toLowerCase();
  return PROFANITY_LIST.some((bad) => lower.includes(bad));
}

type CameraCaptureStep =
  | null
  | 'doc_front'
  | 'doc_back'
  | 'doc_selfie'
  | 'owner_face';

type WizardStepNumber = 1 | 2 | 3 | 4 | 5;

interface ShopRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentCustomer: CustomerProfile | null;
  existingApplication?: ShopApplicationRecord | null;
  allowPublicSubmission?: boolean;
  language?: AppLanguage;
  onChangeLanguage?: (lang: AppLanguage) => void;
  themeMode?: 'light' | 'dark';
  onRequireLogin: () => void;
  onSubmitApplication: (
    payload: SubmitShopApplicationPayload
  ) => Promise<ShopApplicationRecord>;
}

const STEP_META: Array<{
  step: WizardStepNumber;
  id: 'type' | 'info' | 'location' | 'docs' | 'bank';
  title: string;
  shortLabel: string;
  generalSub: string;
  gameSub: string;
}> = [
  {
    step: 1,
    id: 'type',
    title: 'ປະເພດຮ້ານ',
    shortLabel: 'ປະເພດ',
    generalSub: 'ຮ້ານຄ້າທົ່ວໄປ ຫຼື ຮ້ານເຕີມເກມ',
    gameSub: 'ຮ້ານເຕີມເກມ (GAMESHOP)',
  },
  {
    step: 2,
    id: 'info',
    title: 'ຂໍ້ມູນຮ້ານ & ເຈົ້າຂອງ',
    shortLabel: 'ຂໍ້ມູນ',
    generalSub: 'ຊື່ຮ້ານ, ເບີໂທ ແລະ ໂລໂກ້',
    gameSub: 'ຊື່ຮ້ານ, ເກມ, ໂລໂກ້ & ແບນເນີ',
  },
  {
    step: 3,
    id: 'location',
    title: 'ສະຖານທີ່ຕັ້ງຮ້ານ',
    shortLabel: 'ທີ່ຕັ້ງ',
    generalSub: 'ແຂວງ → ເມືອງ → ຊື່ບ້ານ',
    gameSub: 'ແຂວງ → ເມືອງ → ຊື່ບ້ານ',
  },
  {
    step: 4,
    id: 'docs',
    title: 'ເອກະສານປະຈຳຕົວ',
    shortLabel: 'ເອກະສານ',
    generalSub: 'ບັດປະຈຳຕົວ ແລະ ກ້ອງສົດ',
    gameSub: 'ບັດປະຈຳຕົວ ແລະ ກ້ອງສົດ',
  },
  {
    step: 5,
    id: 'bank',
    title: 'ບັນຊີທະນາຄານ & ອີເມວ',
    shortLabel: 'ທະນາຄານ',
    generalSub: 'BCEL One, LDB, JDB, INDOCHINA',
    gameSub: 'BCEL One, LDB, JDB, INDOCHINA',
  },
];

export const ShopRegistrationModal: React.FC<ShopRegistrationModalProps> = ({
  isOpen,
  onClose,
  currentCustomer,
  existingApplication,
  allowPublicSubmission = false,
  language = 'lo',
  onChangeLanguage,
  themeMode = 'light',
  onRequireLogin,
  onSubmitApplication,
}) => {
  const logoFileInputRef = useRef<HTMLInputElement | null>(null);
  const bannerFileInputRef = useRef<HTMLInputElement | null>(null);
  const cardTopRef = useRef<HTMLElement | null>(null);

  const [wizardStep, setWizardStep] = useState<WizardStepNumber>(1);
  const [shopType, setShopType] = useState<ShopType>('general');
  const [storeName, setStoreName] = useState('');
  const [ownerFullName, setOwnerFullName] = useState('');
  const [productCategoryText, setProductCategoryText] = useState('');
  const [phone, setPhone] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');

  // Cascading Location: Province -> District -> Village + Confirm Button
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [village, setVillage] = useState('');
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  // Documents (Strictly Live Camera Capture Only per Forever Rule #3)
  const [docType, setDocType] = useState<KycDocumentType>('id_card');
  const [docNumber, setDocNumber] = useState('');
  const [docFrontImageUrl, setDocFrontImageUrl] = useState('');
  const [docBackImageUrl, setDocBackImageUrl] = useState('');
  const [docSelfieImageUrl, setDocSelfieImageUrl] = useState('');
  const [ownerFaceImageUrl, setOwnerFaceImageUrl] = useState('');

  // Bank Account
  const [bankId, setBankId] = useState<CustomerBankId>('bcel_one');
  const [bankAccountName, setBankAccountName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');

  // Email
  const [email, setEmail] = useState('');

  // Camera & Multi-step modals
  const [cameraStep, setCameraStep] = useState<CameraCaptureStep>(null);
  const [modalStep, setModalStep] = useState<
    'form' | 'summary' | 'agreement' | 'done'
  >('form');
  const [acceptedAgreement, setAcceptedAgreement] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isDark = themeMode === 'dark';
  const isGameShop = shopType === 'game_topup';

  // Hydrate existing application or customer defaults when opening
  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setFieldErrors({});
    setModalStep('form');
    setWizardStep(1);
    setAcceptedAgreement(false);

    if (existingApplication) {
      setShopType(
        existingApplication.shopType === 'game_topup' ? 'game_topup' : 'general'
      );
      setStoreName(existingApplication.storeName || '');
      setOwnerFullName(existingApplication.ownerFullName || '');
      setProductCategoryText(existingApplication.productCategoryText || '');
      setPhone(existingApplication.phone || '');
      setLogoUrl(existingApplication.logoUrl || '');
      setBannerUrl(existingApplication.bannerUrl || '');
      setProvince(existingApplication.province || '');
      setDistrict(existingApplication.district || '');
      setVillage(existingApplication.village || '');
      setLocationConfirmed(
        Boolean(
          existingApplication.province &&
            existingApplication.district &&
            existingApplication.village
        )
      );
      setDocType(existingApplication.docType || 'id_card');
      setDocNumber(existingApplication.docNumber || '');
      setDocFrontImageUrl(existingApplication.docFrontImageUrl || '');
      setDocBackImageUrl(existingApplication.docBackImageUrl || '');
      setDocSelfieImageUrl(existingApplication.docSelfieImageUrl || '');
      setOwnerFaceImageUrl(existingApplication.ownerFaceImageUrl || '');
      setBankId(existingApplication.bankId || 'bcel_one');
      setBankAccountName(existingApplication.bankAccountName || '');
      setBankAccountNumber(existingApplication.bankAccountNumber || '');
      setEmail(existingApplication.email || '');
    } else if (currentCustomer) {
      setShopType('general');
      setBannerUrl('');
      setOwnerFullName(currentCustomer.fullName || '');
      setPhone(currentCustomer.phone || '');
      setBankAccountName('');
    }
  }, [isOpen, existingApplication, currentCustomer]);

  const districtsForProvince = useMemo(() => {
    const entry = LAO_PROVINCE_DISTRICTS.find((p) => p.province === province);
    return entry ? entry.districts : [];
  }, [province]);

  const emailCheck = useMemo(() => validateShopEmail(email), [email]);

  const rejectedMap = useMemo(() => {
    const map = new Map<string, string>();
    if (
      existingApplication?.status === 'rejected' &&
      existingApplication.rejectedFields
    ) {
      for (const item of existingApplication.rejectedFields) {
        map.set(item.fieldKey, item.reason);
      }
    }
    return map;
  }, [existingApplication]);

  const [previewCodeDigits] = useState<string>(() =>
    String(Math.floor(1000 + Math.random() * 9000))
  );

  const liveShopCode = useMemo(() => {
    if (existingApplication?.approvedShopCode) {
      return existingApplication.approvedShopCode;
    }
    return shopType === 'game_topup'
      ? `GAMESHOP-${previewCodeDigits}`
      : `SHOP-${previewCodeDigits}`;
  }, [existingApplication?.approvedShopCode, shopType, previewCodeDigits]);

  const registrationProgress = useMemo(() => {
    const hasStoreName =
      storeName.trim().length > 0 && !containsProfanity(storeName);
    const hasOwnerName = ownerFullName.trim().length > 0;
    const hasPhone = phone.replace(/\D/g, '').length >= 6;
    const hasCategory = productCategoryText.trim().length > 0;
    const hasLogo = Boolean(logoUrl);
    const hasBanner = Boolean(bannerUrl);
    const hasProvince = Boolean(province.trim());
    const hasDistrict = Boolean(district.trim());
    const hasVillage = Boolean(village.trim());
    const hasDocNumber = docNumber.trim().length > 0;
    const hasDocFront = Boolean(docFrontImageUrl);
    const hasDocBack = Boolean(docBackImageUrl);
    const hasDocSelfie = Boolean(docSelfieImageUrl);
    const hasOwnerFace = Boolean(ownerFaceImageUrl);
    const hasBankName = bankAccountName.trim().length > 0;
    const hasBankNumber = bankAccountNumber.replace(/\D/g, '').length >= 4;
    const hasValidEmail = emailCheck.status === 'valid';

    // Weighted progress across all 5 sections (total = 100%)
    let score = 8;
    if (hasStoreName) score += 12;
    if (hasOwnerName) score += 8;
    if (hasPhone) score += 8;
    if (hasCategory) score += 6;
    if (shopType === 'game_topup') {
      if (hasLogo) score += 4;
      if (hasBanner) score += 4;
    } else if (hasLogo) {
      score += 8;
    }
    if (hasProvince) score += 7;
    if (hasDistrict) score += 7;
    if (hasVillage) score += locationConfirmed ? 8 : 6;
    let docScore = 0;
    if (hasDocNumber) docScore += 3;
    if (hasDocFront) docScore += 4;
    if ((docType === 'id_card' && hasDocBack) || hasDocSelfie) docScore += 3;
    if (hasOwnerFace) docScore += 2;
    score += Math.min(12, docScore);
    if (hasBankName) score += 5;
    if (hasBankNumber) score += 5;
    if (hasValidEmail) score += 6;

    const formPercent = Math.min(100, Math.max(0, Math.round(score)));
    const isApproved = existingApplication?.status === 'approved';
    const percent =
      isApproved || modalStep === 'done'
        ? 100
        : modalStep === 'agreement'
        ? acceptedAgreement
          ? 100
          : Math.max(formPercent, 95)
        : modalStep === 'summary'
        ? Math.max(formPercent, 90)
        : formPercent;

    const sectionStatus: Record<
      'type' | 'info' | 'location' | 'docs' | 'bank',
      { done: boolean; partial: boolean }
    > = {
      type: { done: true, partial: true },
      info: {
        done: hasStoreName && hasOwnerName && hasPhone,
        partial:
          hasStoreName || hasOwnerName || hasPhone || hasCategory || hasLogo,
      },
      location: {
        done: hasProvince && hasDistrict && hasVillage,
        partial: hasProvince || hasDistrict || hasVillage,
      },
      docs: {
        done: hasDocFront && (hasDocSelfie || hasOwnerFace || hasDocBack),
        partial:
          hasDocNumber ||
          hasDocFront ||
          hasDocBack ||
          hasDocSelfie ||
          hasOwnerFace,
      },
      bank: {
        done: hasBankName && hasBankNumber && hasValidEmail,
        partial: hasBankName || hasBankNumber || hasValidEmail,
      },
    };

    return { percent, sectionStatus };
  }, [
    shopType,
    storeName,
    ownerFullName,
    phone,
    productCategoryText,
    logoUrl,
    bannerUrl,
    province,
    district,
    village,
    locationConfirmed,
    docType,
    docNumber,
    docFrontImageUrl,
    docBackImageUrl,
    docSelfieImageUrl,
    ownerFaceImageUrl,
    bankAccountName,
    bankAccountNumber,
    emailCheck.status,
    existingApplication?.status,
    modalStep,
    acceptedAgreement,
  ]);

  if (!isOpen) return null;

  const isPending = existingApplication?.status === 'pending';
  const isAlreadyApproved = existingApplication?.status === 'approved';

  const selectedBank =
    CUSTOMER_BANK_OPTIONS.find((b) => b.id === bankId) ||
    CUSTOMER_BANK_OPTIONS[0];

  const goToStep = (next: WizardStepNumber) => {
    setFormError(null);
    setModalStep('form');
    setWizardStep(next);
    cardTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const transparentPng = await convertLogoFileToTransparentPngDataUrl(
        file,
        480
      );
      setLogoUrl(transparentPng);
    } catch {
      try {
        const compressed = await compressImageFileToDataUrl(file, 480, 0.85);
        setLogoUrl(compressed);
      } catch {
        setFormError('ບໍ່ສາມາດອັບໂຫຼດໂລໂກ້ຮ້ານໄດ້ ກະລຸນາເລືອກໄຟລ໌ຮູບພາບອື່ນ');
      }
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, 1280, 0.82);
      setBannerUrl(compressed);
    } catch {
      setFormError('ບໍ່ສາມາດອັບໂຫຼດພາບພື້ນຫຼັງ/ແບນເນີໄດ້ ກະລຸນາເລືອກໄຟລ໌ອື່ນ');
    }
  };

  const handleCameraCaptured = (dataUrl: string) => {
    if (cameraStep === 'doc_front') {
      setDocFrontImageUrl(dataUrl);
      if (docType === 'id_card') {
        setCameraStep('doc_back');
        return;
      }
      setCameraStep(null);
      return;
    }
    if (cameraStep === 'doc_back') {
      setDocBackImageUrl(dataUrl);
      setCameraStep(null);
      return;
    }
    if (cameraStep === 'doc_selfie') {
      setDocSelfieImageUrl(dataUrl);
      setCameraStep(null);
      return;
    }
    if (cameraStep === 'owner_face') {
      setOwnerFaceImageUrl(dataUrl);
      setCameraStep(null);
    }
  };

  const validateBeforeSummary = (): {
    firstError: string | null;
    firstStep: WizardStepNumber | null;
    errors: Record<string, string>;
  } => {
    const errors: Record<string, string> = {};
    if (!storeName.trim()) {
      errors.storeName = 'ກະລຸນາປ້ອນຊື່ຮ້ານຄ້າ';
    } else if (containsProfanity(storeName)) {
      errors.storeName = 'ຊື່ຮ້ານມີຄຳຫຍາບຄາຍ ກະລຸນາປ່ຽນຊື່ຮ້ານໃໝ່';
    }
    if (!ownerFullName.trim()) {
      errors.ownerFullName = 'ກະລຸນາປ້ອນຊື່ ແລະ ນາມສະກຸນເຈົ້າຂອງຮ້ານ';
    }
    if (phone.replace(/\D/g, '').length < 6) {
      errors.phone = 'ກະລຸນາປ້ອນເບີໂທລະສັບໃຫ້ຖືກຕ້ອງ (ຢ່າງໜ້ອຍ 6 ຕົວເລກ)';
    }
    if (!province.trim()) {
      errors.province = 'ກະລຸນາເລືອກແຂວງທີ່ຕັ້ງຮ້ານ';
    }
    if (!district.trim()) {
      errors.district = 'ກະລຸນາເລືອກເມືອງທີ່ຕັ້ງຮ້ານ';
    }
    if (province && district && !village.trim()) {
      errors.village = 'ກະລຸນາປ້ອນຊື່ບ້ານທີ່ຕັ້ງຮ້ານ';
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'ຮູບແບບອີເມວບໍ່ຖືກຕ້ອງ ກະລຸນາກວດສອບຄືນ';
    }
    const keys = Object.keys(errors);
    let firstStep: WizardStepNumber | null = null;
    if (errors.storeName || errors.ownerFullName || errors.phone) {
      firstStep = 2;
    } else if (errors.province || errors.district || errors.village) {
      firstStep = 3;
    } else if (errors.email) {
      firstStep = 5;
    }
    return {
      firstError:
        keys.length > 0
          ? 'ກະລຸນາກວດສອບ ແລະ ປ້ອນຂໍ້ມູນໃຫ້ຄົບຖ້ວນໃນຊ່ອງທີ່ຂຶ້ນຂອບສີແດງ'
          : null,
      firstStep,
      errors,
    };
  };

  const handleNextWizardStep = () => {
    setFormError(null);
    if (wizardStep === 2) {
      const stepErrs: Record<string, string> = {};
      if (!storeName.trim()) {
        stepErrs.storeName = 'ກະລຸນາປ້ອນຊື່ຮ້ານຄ້າ';
      } else if (containsProfanity(storeName)) {
        stepErrs.storeName = 'ຊື່ຮ້ານມີຄຳຫຍາບຄາຍ ກະລຸນາປ່ຽນຊື່ຮ້ານໃໝ່';
      }
      if (!ownerFullName.trim()) {
        stepErrs.ownerFullName = 'ກະລຸນາປ້ອນຊື່ ແລະ ນາມສະກຸນເຈົ້າຂອງຮ້ານ';
      }
      if (phone.replace(/\D/g, '').length < 6) {
        stepErrs.phone = 'ກະລຸນາປ້ອນເບີໂທລະສັບໃຫ້ຖືກຕ້ອງ (ຢ່າງໜ້ອຍ 6 ຕົວເລກ)';
      }
      if (Object.keys(stepErrs).length > 0) {
        setFieldErrors((prev) => ({ ...prev, ...stepErrs }));
        setFormError(
          'ກະລຸນາກວດສອບ ແລະ ປ້ອນຂໍ້ມູນໃຫ້ຄົບຖ້ວນໃນຊ່ອງທີ່ຂຶ້ນຂອບສີແດງ'
        );
        return;
      }
    }
    if (wizardStep === 3) {
      const stepErrs: Record<string, string> = {};
      if (!province.trim()) {
        stepErrs.province = 'ກະລຸນາເລືອກແຂວງທີ່ຕັ້ງຮ້ານ';
      }
      if (!district.trim()) {
        stepErrs.district = 'ກະລຸນາເລືອກເມືອງທີ່ຕັ້ງຮ້ານ';
      }
      if (province && district && !village.trim()) {
        stepErrs.village = 'ກະລຸນາປ້ອນຊື່ບ້ານທີ່ຕັ້ງຮ້ານ';
      }
      if (Object.keys(stepErrs).length > 0) {
        setFieldErrors((prev) => ({ ...prev, ...stepErrs }));
        setFormError(
          'ກະລຸນາເລືອກແຂວງ, ເມືອງ ແລະ ປ້ອນຊື່ບ້ານທີ່ຕັ້ງຮ້ານໃຫ້ຄົບຖ້ວນ'
        );
        return;
      }
    }
    if (wizardStep < 5) {
      goToStep((wizardStep + 1) as WizardStepNumber);
    }
  };

  const handleProceedToSummary = (e: React.FormEvent) => {
    e.preventDefault();
    const { firstError, firstStep, errors } = validateBeforeSummary();
    setFieldErrors(errors);
    if (firstError) {
      setFormError(firstError);
      if (firstStep) setWizardStep(firstStep);
      return;
    }
    setFormError(null);
    setModalStep('summary');
  };

  const handleFinalSubmit = async () => {
    if (!acceptedAgreement) return;
    setIsSubmitting(true);
    setFormError(null);
    try {
      await onSubmitApplication({
        applicationId:
          existingApplication && existingApplication.status !== 'approved'
            ? existingApplication.id
            : undefined,
        shopType,
        storeName: storeName.trim(),
        ownerFullName: ownerFullName.trim(),
        productCategoryText:
          productCategoryText.trim() ||
          (shopType === 'game_topup' ? 'ເຕີມເກມ & ແພັກເກັດເກມ' : 'ສິນຄ້າທົ່ວໄປ'),
        phone: phone.trim(),
        logoUrl: logoUrl || undefined,
        bannerUrl: bannerUrl || undefined,
        province,
        district,
        village: village.trim(),
        docType,
        docNumber: docNumber.trim(),
        docFrontImageUrl,
        docBackImageUrl: docBackImageUrl || undefined,
        docSelfieImageUrl,
        ownerFaceImageUrl,
        bankId,
        bankName: selectedBank.shortName,
        bankAccountName: bankAccountName.trim(),
        bankAccountNumber: bankAccountNumber.replace(/\D/g, ''),
        email: email.trim().toLowerCase(),
      });
      setModalStep('done');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'ບໍ່ສາມາດສົ່ງແບບຟອມສະໝັກຮ້ານຄ້າໄດ້ ກະລຸນາລອງໃໝ່'
      );
      setModalStep('form');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderFieldRejection = (fieldKey: string) => {
    const reason = rejectedMap.get(fieldKey);
    if (!reason) return null;
    return (
      <p className="mt-1 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-300 text-[11px] font-bold text-rose-700 flex items-start gap-1.5">
        <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>ຈຸດທີ່ແອັດມິນແຈ້ງໃຫ້ແກ້ໄຂ: {reason}</span>
      </p>
    );
  };

  const cameraConfig = (() => {
    if (cameraStep === 'doc_front') {
      return {
        title:
          docType === 'id_card'
            ? 'ຖ່າຍຮູບດ້ານໜ້າບັດປະຈຳຕົວ'
            : 'ຖ່າຍຮູບເອກະສານປະຈຳຕົວ',
        instruction:
          docType === 'id_card'
            ? 'ກະລຸນາຖ່າຍດ້ານໜ້າບັດປະຈຳຕົວ'
            : 'ກະລຸນາຖ່າຍຮູບໃຫ້ຊັດເຈນ ແລະ ຢູ່ໃນກອບທີ່ກຳນົດ',
        guideType: 'card' as const,
        initialFacingMode: 'environment' as const,
        allowCameraSwitch: true,
      };
    }
    if (cameraStep === 'doc_back') {
      return {
        title: 'ຖ່າຍຮູບດ້ານຫຼັງບັດປະຈຳຕົວ',
        instruction: 'ກະລຸນາຖ່າຍດ້ານຫຼັງບັດປະຈຳຕົວ',
        guideType: 'card' as const,
        initialFacingMode: 'environment' as const,
        allowCameraSwitch: true,
      };
    }
    if (cameraStep === 'doc_selfie') {
      return {
        title: 'ຖ່າຍຮູບຄູ່ກັບເອກະສານ (ກ້ອງສົດ)',
        instruction: 'ກະລຸນາຖືເອກະສານໃຫ້ເຫັນຊັດເຈນຄູ່ກັບໃບໜ້າຂອງທ່ານ',
        guideType: 'card' as const,
        initialFacingMode: 'user' as const,
        allowCameraSwitch: true,
      };
    }
    return {
      title: 'ຖ່າຍຮູບໃບໜ້າເຈົ້າຂອງຮ້ານ (ກ້ອງສົດ)',
      instruction: 'ກະລຸນາວາງໃບໜ້າໃຫ້ຢູ່ກາງກອບ ແລະ ຢູ່ໃນບ່ອນມີແສງພຽງພໍ',
      guideType: 'face' as const,
      initialFacingMode: 'user' as const,
      allowCameraSwitch: false,
    };
  })();

  // Dynamic Stitch ambient background adapting seamlessly between General Merchant & Game Top-Up Store
  const pageAmbientStyle: React.CSSProperties = isDark
    ? isGameShop
      ? {
          background:
            'radial-gradient(58% 58% at 16% 24%, rgba(34,184,207,0.20) 0%, rgba(14,116,144,0.06) 54%, transparent 100%), radial-gradient(50% 54% at 84% 78%, rgba(124,58,237,0.22) 0%, transparent 100%), linear-gradient(180deg, #09182B 0%, #0A1228 100%)',
        }
      : {
          background:
            'radial-gradient(58% 58% at 16% 24%, rgba(34,184,207,0.20) 0%, rgba(14,116,144,0.06) 54%, transparent 100%), radial-gradient(50% 54% at 84% 78%, rgba(56,189,248,0.16) 0%, transparent 100%), linear-gradient(180deg, #07192D 0%, #051222 100%)',
        }
    : isGameShop
    ? {
        background:
          'radial-gradient(58% 58% at 16% 24%, rgba(117, 213, 227, 0.36) 0%, rgba(117, 213, 227, 0.08) 54%, rgba(245, 250, 251, 0) 100%), radial-gradient(50% 54% at 84% 78%, rgba(124, 58, 237, 0.14) 0%, rgba(117, 213, 227, 0) 100%), linear-gradient(180deg, #EAF8FA 0%, #F5FAFB 100%)',
      }
    : {
        background:
          'radial-gradient(58% 58% at 16% 24%, rgba(117, 213, 227, 0.36) 0%, rgba(117, 213, 227, 0.08) 54%, rgba(245, 250, 251, 0) 100%), radial-gradient(50% 54% at 84% 78%, rgba(117, 213, 227, 0.28) 0%, rgba(117, 213, 227, 0) 100%), linear-gradient(180deg, #EAF8FA 0%, #F5FAFB 100%)',
      };

  const inputClass = (hasError?: boolean, isValid?: boolean) =>
    `w-full rounded-xl border px-4 py-3 text-sm focus:outline-none focus:ring-2 transition-colors ${
      hasError
        ? 'border-rose-500 ring-2 ring-rose-200 bg-rose-50/40 text-rose-900'
        : isValid
        ? 'border-emerald-500 bg-emerald-50/30 text-emerald-950 focus:ring-emerald-200'
        : isDark
        ? 'border-slate-700 bg-slate-900/80 text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-cyan-400/25'
        : 'border-slate-200 bg-[#F5FAFB] text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:border-[#0E8AA6] focus:ring-[#75D5E3]/45'
    }`;

  return (
    <>
      <div
        data-admin-portal="true"
        role="dialog"
        aria-modal="true"
        aria-label={isGameShop ? 'ສະໝັກຮ້ານເຕີມເກມ' : 'ສະໝັກຮ້ານຄ້າ'}
        style={pageAmbientStyle}
        className={`fixed inset-0 z-50 overflow-y-auto overscroll-contain flex flex-col ${
          isDark ? 'text-slate-100' : 'text-[#0F172A]'
        }`}
      >
        {/* Top 4px Brand Accent Bar */}
        <div
          aria-hidden="true"
          className={`h-1 w-full shrink-0 relative z-20 ${
            isGameShop
              ? 'bg-gradient-to-r from-[#75D5E3] via-[#6366F1] to-[#0E7C94]'
              : 'bg-gradient-to-r from-[#9EE7ED] via-[#31B2C7] to-[#0E7C94]'
          }`}
        />

        {/* Isolated 60fps GPU-Only Animated Background Layer (Zero blur-3xl stutter) */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden select-none z-0"
          style={{ contain: 'strict', transform: 'translate3d(0,0,0)' }}
        >
          <div
            className="admin-reg-orb-a absolute -top-24 -left-24 w-[380px] h-[380px] lg:w-[500px] lg:h-[500px] rounded-full"
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(34,184,207,0.22) 0%, rgba(14,138,166,0.06) 50%, rgba(14,138,166,0) 74%)'
                : 'radial-gradient(circle, rgba(117,213,227,0.42) 0%, rgba(117,213,227,0.14) 50%, rgba(117,213,227,0) 74%)',
            }}
          />
          <div
            className="admin-reg-orb-b absolute -bottom-24 -right-24 w-[380px] h-[380px] lg:w-[520px] lg:h-[520px] rounded-full"
            style={{
              background: isGameShop
                ? isDark
                  ? 'radial-gradient(circle, rgba(139,92,246,0.26) 0%, rgba(99,102,241,0.08) 48%, rgba(99,102,241,0) 74%)'
                  : 'radial-gradient(circle, rgba(124,58,237,0.18) 0%, rgba(129,140,248,0.08) 48%, rgba(129,140,248,0) 74%)'
                : isDark
                ? 'radial-gradient(circle, rgba(56,189,248,0.20) 0%, rgba(14,116,144,0.06) 48%, rgba(14,116,144,0) 74%)'
                : 'radial-gradient(circle, rgba(117,213,227,0.34) 0%, rgba(158,231,237,0.12) 48%, rgba(158,231,237,0) 74%)',
            }}
          />
          <div className="admin-reg-ring-a absolute left-1/2 top-1/2 w-[620px] h-[620px] lg:w-[860px] lg:h-[860px] rounded-full border border-cyan-300/15 border-t-cyan-300/40" />
          <div
            className={`admin-reg-ring-b absolute left-1/2 top-1/2 w-[800px] h-[800px] lg:w-[1080px] lg:h-[1080px] rounded-full border ${
              isGameShop
                ? 'border-indigo-300/15 border-b-indigo-400/35'
                : 'border-cyan-200/15 border-b-cyan-300/35'
            }`}
          />
        </div>

        {/* Shared Crisp White Header (matches Admin Landing & Login screens) */}
        <header
          className={`w-full border-b shrink-0 relative z-20 ${
            isDark
              ? 'bg-[#07192D]/95 border-cyan-400/20'
              : 'bg-white/95 border-cyan-200/60'
          }`}
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-2.5 sm:gap-3 min-w-0 text-left cursor-pointer group"
              aria-label="ກັບສູ່ໜ້າຫຼັກ"
            >
              <img
                src={LOGO_ADMIN_MSHOP_URL}
                alt="Mini Shop Admin Logo"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-contain border-2 border-[#75D5E3] shrink-0 transition-transform group-hover:scale-105"
              />
              <div className="min-w-0 leading-tight">
                <div
                  className={`font-display text-sm sm:text-base font-extrabold truncate ${
                    isDark ? 'text-white' : 'text-[#0B2533]'
                  }`}
                >
                  Mini Shop Admin
                </div>
                <div
                  className={`font-mono-tabular text-[11px] font-semibold truncate ${
                    isDark ? 'text-cyan-300' : 'text-[#0E7C94]'
                  }`}
                >
                  admin.minishoplaos.net
                </div>
              </div>
            </button>

            <nav
              className="flex items-center gap-2 sm:gap-3 shrink-0"
              aria-label="Onboarding header navigation"
            >
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs lg:text-sm font-extrabold border whitespace-nowrap ${
                  isGameShop
                    ? isDark
                      ? 'bg-indigo-500/25 border-indigo-400/40 text-indigo-200'
                      : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                    : isDark
                    ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                    : 'bg-[#DFF5F9] border-[#75D5E3]/70 text-[#064A5B]'
                }`}
              >
                {isGameShop ? (
                  <Gamepad2 className="w-4 h-4 shrink-0" />
                ) : (
                  <Store className="w-4 h-4 shrink-0" />
                )}
                <span>{isGameShop ? 'ສະໝັກຮ້ານເຕີມເກມ' : 'ສະໝັກເປີດຮ້ານ'}</span>
              </span>

              <button
                type="button"
                onClick={onClose}
                className={`admin-shimmer-item hidden md:inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs lg:text-sm font-bold whitespace-nowrap cursor-pointer ${
                  isDark
                    ? 'bg-[#0C213D]/95 border-cyan-400/30 text-cyan-100 hover:bg-[#123052]'
                    : 'bg-[#F5FAFB] border-slate-200 text-[#0F172A] hover:bg-[#ECFAFC] hover:border-[#38BDD2]'
                }`}
              >
                <LogIn className="w-4 h-4 text-[#0E8AA6] shrink-0" />
                <span>ເຂົ້າສູ່ລະບົບ</span>
              </button>

              {onChangeLanguage && (
                <AdminLanguageDropdown
                  language={language}
                  onChangeLanguage={onChangeLanguage}
                  isDark={isDark}
                  compact
                />
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="ປິດໜ້າຕ່າງ"
                className={`admin-shimmer-item w-9 h-9 rounded-full border flex items-center justify-center shrink-0 cursor-pointer ${
                  isDark
                    ? 'bg-[#0C213D]/95 border-cyan-400/30 text-slate-200 hover:bg-slate-800'
                    : 'bg-white border-cyan-200 text-slate-600 hover:text-[#0E7C94] hover:border-[#38BDD2] shadow-xs'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </nav>
          </div>
        </header>

        {/* Main 2-Column 5-Step Stepped Wizard */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start relative z-10">
          {/* Left Column: Lively Heading + 5-Step Progress Card */}
          <aside className="lg:col-span-4 flex flex-col gap-4 lg:gap-5">
            <div className="flex flex-col gap-2">
              <div
                className={`admin-reg-badge-bob inline-flex items-center gap-2 self-start px-3 py-1 rounded-full border shadow-xs ${
                  isGameShop
                    ? isDark
                      ? 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200'
                      : 'bg-indigo-50 border-indigo-200/90 text-indigo-700'
                    : isDark
                    ? 'bg-[#0D2840]/90 border-cyan-400/30 text-cyan-200'
                    : 'bg-white border-[#75D5E3]/70 text-[#0E7C94]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full admin-gate-pulse-dot ${
                    isGameShop ? 'bg-indigo-500' : 'bg-emerald-500'
                  }`}
                />
                <span className="font-mono-tabular text-xs font-extrabold">
                  {liveShopCode}
                </span>
              </div>

              <h1
                className={`admin-reg-text-alive font-display text-2xl sm:text-3xl lg:text-[32px] font-extrabold leading-[1.2] tracking-tight ${
                  isDark ? 'text-white' : 'text-[#0F172A]'
                }`}
              >
                {isGameShop ? 'ສະໝັກຮ້ານເຕີມເກມ' : 'ສະໝັກຮ້ານຄ້າ'}
                <span
                  className={`block mt-0.5 ${
                    isGameShop
                      ? isDark
                        ? 'text-indigo-300'
                        : 'text-indigo-600'
                      : isDark
                      ? 'text-[#5FE3EE]'
                      : 'text-[#0E7C94]'
                  }`}
                >
                  {isGameShop ? 'Game Top-Up Store' : 'ຮ້ານຄ້າທົ່ວໄປ / ເຕີມເກມ'}
                </span>
              </h1>

              <p
                className={`admin-reg-subtext-alive text-xs sm:text-sm leading-relaxed ${
                  isDark ? 'text-slate-300' : 'text-[#475569]'
                }`}
              >
                {isGameShop
                  ? 'ສະເພາະເຕີມເກມ, ຂາຍເພັດ/ຄູປອງ ແລະ ແພັກເກັດເກມ · ລະບົບອອກລະຫັດຮ້ານອັດຕະໂນມັດ'
                  : 'ລະບົບອອກລະຫັດຮ້ານອັດຕະໂນມັດ ແລະ ແຈ້ງເຕືອນທັນທີ · ຕື່ມຂໍ້ມູນຕາມຂັ້ນຕອນງ່າຍໆ'}
              </p>
            </div>

            {/* Progress Card */}
            <div
              className={`rounded-2xl border p-4 sm:p-5 shadow-sm flex flex-col gap-3.5 ${
                isDark
                  ? 'bg-[#0B2038]/95 border-cyan-400/25'
                  : 'bg-white/95 border-[#75D5E3]/55'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-xs font-bold ${
                    isDark ? 'text-slate-300' : 'text-[#475569]'
                  }`}
                >
                  ຄວາມຄືບໜ້າການສະໝັກ
                </span>
                <span
                  className={`font-mono-tabular text-xs font-extrabold ${
                    isGameShop
                      ? isDark
                        ? 'text-indigo-300'
                        : 'text-indigo-600'
                      : isDark
                      ? 'text-cyan-300'
                      : 'text-[#0E7C94]'
                  }`}
                >
                  {registrationProgress.percent}%
                </span>
              </div>

              <div
                className={`w-full h-2 rounded-full overflow-hidden ${
                  isDark ? 'bg-slate-800' : 'bg-[#E2F2F5]'
                }`}
                role="progressbar"
                aria-valuenow={registrationProgress.percent}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out"
                  style={{
                    width: `${Math.max(6, registrationProgress.percent)}%`,
                    background: isGameShop
                      ? 'linear-gradient(90deg, #38BDD2 0%, #6366F1 100%)'
                      : 'linear-gradient(90deg, #75D5E3 0%, #0E8AA6 100%)',
                  }}
                />
              </div>

              {/* Desktop Vertical 5-Step Nav (matches Stitch) */}
              <div
                className="hidden lg:flex flex-col gap-2"
                role="tablist"
                aria-label="Registration steps"
              >
                {STEP_META.map((item) => {
                  const status = registrationProgress.sectionStatus[item.id];
                  const isActive = modalStep === 'form' && wizardStep === item.step;
                  const isDone = item.step > 1 && status.done;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => goToStep(item.step)}
                      className={`admin-shimmer-item w-full text-left px-3.5 py-2.5 rounded-xl border flex items-center gap-3 cursor-pointer ${
                        isActive
                          ? isGameShop
                            ? isDark
                              ? 'bg-indigo-500/20 border-indigo-400 text-white'
                              : 'bg-indigo-50/90 border-indigo-400 text-indigo-950'
                            : isDark
                            ? 'bg-cyan-500/20 border-cyan-400 text-white'
                            : 'bg-[#E5F7FA] border-[#75D5E3] text-[#064A5B]'
                          : isDark
                          ? 'bg-slate-900/55 border-transparent hover:border-slate-700 text-slate-300'
                          : 'bg-[#F5FAFB] border-transparent hover:border-cyan-200 text-[#0F172A]'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-full font-mono-tabular text-xs font-extrabold flex items-center justify-center shrink-0 ${
                          isActive
                            ? isGameShop
                              ? 'bg-indigo-600 text-white'
                              : 'bg-[#0E8AA6] text-white'
                            : isDone
                            ? 'bg-emerald-500 text-white'
                            : isDark
                            ? 'bg-slate-800 text-slate-300'
                            : 'bg-slate-200/80 text-slate-600'
                        }`}
                      >
                        {isDone && !isActive ? (
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        ) : (
                          item.step
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold leading-snug truncate">
                          {item.title}
                        </div>
                        <div
                          className={`text-[11px] truncate ${
                            isActive
                              ? isGameShop
                                ? isDark
                                  ? 'text-indigo-200'
                                  : 'text-indigo-700'
                                : isDark
                                ? 'text-cyan-200'
                                : 'text-[#0E7C94]'
                              : isDark
                              ? 'text-slate-400'
                              : 'text-[#64748B]'
                          }`}
                        >
                          {isGameShop ? item.gameSub : item.generalSub}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Mobile / Tablet Compact Clickable Step Pills */}
              <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {STEP_META.map((item) => {
                  const status = registrationProgress.sectionStatus[item.id];
                  const isActive = modalStep === 'form' && wizardStep === item.step;
                  const isDone = item.step > 1 && status.done;
                  return (
                    <button
                      key={`mob-${item.id}`}
                      type="button"
                      onClick={() => goToStep(item.step)}
                      className={`admin-shimmer-item inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 border cursor-pointer ${
                        isActive
                          ? isGameShop
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-[#0E8AA6] border-[#0E8AA6] text-white'
                          : isDone
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : isDark
                          ? 'bg-slate-900/70 border-slate-700 text-slate-300'
                          : 'bg-[#F5FAFB] border-slate-200 text-slate-700'
                      }`}
                    >
                      <span>{item.step}.</span>
                      <span>{item.shortLabel}</span>
                      {isDone && !isActive && (
                        <Check className="w-3 h-3 stroke-[3] text-emerald-600" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Right Column: Active Step Floating White Card */}
          <section
            ref={cardTopRef}
            className={`lg:col-span-8 rounded-2xl border shadow-lg p-5 sm:p-8 flex flex-col gap-5 ${
              isDark
                ? 'bg-[#0B2038]/96 border-cyan-400/25 shadow-[0_24px_60px_-20px_rgba(2,6,23,0.85)]'
                : 'bg-white border-[#75D5E3]/55 shadow-[0_22px_54px_-18px_rgba(14,116,144,0.20)]'
            }`}
          >
            {!currentCustomer && !allowPublicSubmission ? (
              <div className="p-6 rounded-2xl bg-sky-50 border border-sky-200 text-center space-y-3">
                <p className="text-sm font-bold text-slate-900">
                  ກະລຸນາເຂົ້າສູ່ລະບົບບັນຊີລູກຄ້າກ່ອນສະໝັກຮ້ານຄ້າ
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequireLogin();
                  }}
                  className="admin-aqua-cta px-6 py-2.5 rounded-full text-sm font-bold cursor-pointer"
                >
                  ເຂົ້າສູ່ລະບົບ / ລົງທະບຽນ
                </button>
              </div>
            ) : isAlreadyApproved && existingApplication ? (
              <div className="p-6 rounded-2xl bg-emerald-50 border-2 border-emerald-300 space-y-4 text-center">
                <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white mx-auto flex items-center justify-center shadow-sm">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-display text-lg font-extrabold text-emerald-950">
                    ຮ້ານຄ້າຂອງທ່ານໄດ້ຮັບການອະນຸມັດແລ້ວ!
                  </h3>
                  <p className="text-xs sm:text-sm text-emerald-800">
                    ຮ້ານ: <strong>{existingApplication.storeName}</strong> ·
                    ເຈົ້າຂອງ:{' '}
                    <strong>{existingApplication.ownerFullName}</strong>
                  </p>
                </div>
                <div className="max-w-md mx-auto p-4 rounded-2xl bg-white border border-emerald-200 text-left space-y-1.5 text-xs">
                  <p>
                    <span className="text-slate-500">ລະຫັດຮ້ານຄ້າ (Shop ID):</span>{' '}
                    <strong className="font-mono-tabular text-sm text-sky-700">
                      {existingApplication.approvedShopCode || '-'}
                    </strong>
                  </p>
                  <p>
                    <span className="text-slate-500">ເບີໂທເຂົ້າສູ່ລະບົບ:</span>{' '}
                    <strong className="font-mono-tabular text-slate-900">
                      {existingApplication.phone}
                    </strong>
                  </p>
                  <p className="text-[11px] text-emerald-700 pt-1">
                    ທ່ານສາມາດເຂົ້າສູ່ລະບົບຫຼັງບ້ານໃນໂໝດ &quot;ເຈົ້າຂອງຮ້ານ&quot;
                    ຜ່ານໜ້າໂປຣໄຟລ໌ ໂດຍໃຊ້ເບີໂທ, Shop ID ແລະ
                    ລະຫັດຜ່ານທີ່ແອັດມິນກຳນົດໃຫ້
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="admin-shimmer-item px-6 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
                >
                  ປິດໜ້າຕ່າງ
                </button>
              </div>
            ) : modalStep === 'done' ? (
              <div className="p-6 rounded-2xl bg-[#ECFAFC] border-2 border-[#75D5E3] text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-[#0E8AA6] text-white mx-auto flex items-center justify-center shadow-sm">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-display text-lg font-extrabold text-[#063847]">
                    ສົ່ງແບບຟອມສະໝັກຮ້ານຄ້າສຳເລັດແລ້ວ!
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                    ລະບົບໄດ້ສົ່ງຂໍ້ມູນ ແລະ ຫຼັກຖານຂອງທ່ານໄປຍັງແອັດມິນແລ້ວ
                    ກະລຸນາລໍຖ້າແອັດມິນກວດສອບ ແລະ ຕິດຕໍ່ກັບ.
                    ທ່ານຈະໄດ້ຮັບແຈ້ງເຕືອນທັນທີເມື່ອອະນຸມັດ.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="admin-aqua-cta px-6 py-2.5 rounded-full text-sm font-extrabold cursor-pointer"
                >
                  ກັບສູ່ໜ້າຫຼັກ
                </button>
              </div>
            ) : modalStep === 'summary' ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-[#ECFAFC] border border-[#75D5E3]/70">
                  <h3 className="font-display text-sm sm:text-base font-extrabold text-[#063847]">
                    ສະຫຼຸບຂໍ້ມູນການສະໝັກຮ້ານຄ້າ — ກະລຸນາກວດສອບກ່ອນຢືນຢັນ
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    ກວດສອບຄວາມຖືກຕ້ອງຂອງຂໍ້ມູນ ແລະ ຮູບພາບທັງໝົດ ກ່ອນກົດ
                    &quot;ຢືນຢັນ&quot;
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50/90 p-4 rounded-2xl border border-slate-200 text-slate-900">
                  <div>
                    <span className="text-slate-500 block">ປະເພດຮ້ານຄ້າ</span>
                    <strong className="text-[#0E7C94] text-sm">
                      {isGameShop
                        ? 'ຮ້ານເຕີມເກມ (GAMESHOP-XXXX)'
                        : 'ຮ້ານຄ້າທົ່ວໄປ (SHOP-XXXX)'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">ຊື່ຮ້ານຄ້າ</span>
                    <strong className="text-slate-900 text-sm">
                      {storeName}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">
                      ຊື່-ນາມສະກຸນເຈົ້າຂອງຮ້ານ
                    </span>
                    <strong className="text-slate-900 text-sm">
                      {ownerFullName}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">
                      {isGameShop ? 'ເກມທີ່ໃຫ້ບໍລິການ' : 'ປະເພດສິນຄ້າທີ່ຈະຂາຍ'}
                    </span>
                    <strong className="text-slate-900">
                      {productCategoryText ||
                        (isGameShop ? 'ເຕີມເກມ & ແພັກເກັດເກມ' : 'ສິນຄ້າທົ່ວໄປ')}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">ເບີໂທລະສັບ</span>
                    <strong className="font-mono-tabular text-slate-900">
                      {phone}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">ສະຖານທີ່ຕັ້ງຮ້ານ</span>
                    <strong className="text-slate-900">
                      {[village ? `ບ້ານ ${village}` : '', district, province]
                        .filter(Boolean)
                        .join(' · ') || '-'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">ເອກະສານປະຈຳຕົວ</span>
                    <strong className="text-slate-900">
                      {DOC_TYPE_OPTIONS.find((d) => d.id === docType)?.label}
                      {docNumber ? ` · ${docNumber}` : ''}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">ອີເມວຮ້ານຄ້າ</span>
                    <strong className="text-emerald-700">{email || '-'}</strong>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-500 block">
                      ບັນຊີທະນາຄານຮັບ-ຈ່າຍ
                    </span>
                    <strong className="text-slate-900">
                      {bankAccountName || bankAccountNumber
                        ? `${selectedBank.shortName} · ${bankAccountName || '-'} (${bankAccountNumber || '-'})`
                        : '-'}
                    </strong>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {docFrontImageUrl && (
                    <div className="p-2 rounded-xl border border-cyan-200 bg-white space-y-1">
                      <img
                        src={docFrontImageUrl}
                        alt="ເອກະສານດ້ານໜ້າ"
                        className="w-full h-24 object-cover rounded-lg"
                      />
                      <p className="text-[10px] font-bold text-slate-600 text-center">
                        ເອກະສານ (ດ້ານໜ້າ)
                      </p>
                    </div>
                  )}
                  {docType === 'id_card' && docBackImageUrl && (
                    <div className="p-2 rounded-xl border border-cyan-200 bg-white space-y-1">
                      <img
                        src={docBackImageUrl}
                        alt="ເອກະສານດ້ານຫຼັງ"
                        className="w-full h-24 object-cover rounded-lg"
                      />
                      <p className="text-[10px] font-bold text-slate-600 text-center">
                        ບັດປະຈຳຕົວ (ດ້ານຫຼັງ)
                      </p>
                    </div>
                  )}
                  {docSelfieImageUrl && (
                    <div className="p-2 rounded-xl border border-cyan-200 bg-white space-y-1">
                      <img
                        src={docSelfieImageUrl}
                        alt="ຮູບຄູ່ກັບເອກະສານ"
                        className="w-full h-24 object-cover rounded-lg"
                      />
                      <p className="text-[10px] font-bold text-slate-600 text-center">
                        ຮູບຄູ່ກັບເອກະສານ
                      </p>
                    </div>
                  )}
                  {ownerFaceImageUrl && (
                    <div className="p-2 rounded-xl border border-cyan-200 bg-white space-y-1">
                      <img
                        src={ownerFaceImageUrl}
                        alt="ຮູບເຈົ້າຂອງຮ້ານ"
                        className="w-full h-24 object-cover rounded-lg"
                      />
                      <p className="text-[10px] font-bold text-slate-600 text-center">
                        ຮູບໃບໜ້າເຈົ້າຂອງຮ້ານ
                      </p>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-cyan-100">
                  <button
                    type="button"
                    onClick={onClose}
                    className="admin-shimmer-item px-3 py-3 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    ຍົກເລີກ
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalStep('form')}
                    className="admin-shimmer-item px-3 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    ແກ້ໄຂ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAcceptedAgreement(false);
                      setModalStep('agreement');
                    }}
                    className="admin-shimmer-item px-3 py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold shadow-sm cursor-pointer"
                  >
                    ຢືນຢັນ
                  </button>
                </div>
              </div>
            ) : modalStep === 'agreement' ? (
              <div className="space-y-4">
                <div className="p-5 rounded-2xl bg-amber-50 border-2 border-amber-300 space-y-2.5">
                  <div className="flex items-center gap-2 text-amber-950 font-extrabold text-sm sm:text-base">
                    <ShieldCheck className="w-5 h-5 text-amber-600 shrink-0" />
                    <span>ຢືນຢັນຂໍ້ຕົກລົງກ່ອນສົ່ງແບບຟອມ</span>
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-amber-900 leading-relaxed">
                    ຫາກສົ່ງແບບຟອມລົງທະບຽນຮ້ານຄ້າແລ້ວ
                    ທ່ານຍອມຮັບໃຫ້ພະນັກງານຕິດຕໍ່ກັບ ແລະ
                    ດຳເນີນການເປີດຂາຍໃນເວັບໄຊນີ້ຫຼືບໍ່?
                  </p>
                </div>

                <label
                  className={`flex items-start gap-3 p-4 rounded-2xl border-2 transition-colors cursor-pointer select-none ${
                    acceptedAgreement
                      ? 'border-emerald-500 bg-emerald-50/70 text-emerald-950'
                      : 'border-cyan-200 bg-white hover:border-[#0E8AA6] text-slate-800'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={acceptedAgreement}
                    onChange={(e) => setAcceptedAgreement(e.target.checked)}
                    className="mt-0.5 w-5 h-5 rounded-md border-2 border-cyan-400 text-emerald-600 focus:ring-2 focus:ring-emerald-500 shrink-0 cursor-pointer"
                  />
                  <div className="space-y-1">
                    <span className="block text-sm font-extrabold">
                      ຂ້ອຍຍອມຮັບເງື່ອນໄຂ
                    </span>
                    <span className="block text-xs text-slate-600 leading-relaxed">
                      ຂ້ອຍໄດ້ກວດສອບຂໍ້ມູນທັງໝົດຖືກຕ້ອງແລ້ວ ແລະ
                      ຍອມຮັບໃຫ້ພະນັກງານຕິດຕໍ່ກັບ
                      ເພື່ອດຳເນີນການເປີດຮ້ານຄ້າໃນເວັບໄຊ MiniShop
                    </span>
                  </div>
                </label>

                {!acceptedAgreement && (
                  <p className="text-[11px] font-semibold text-amber-700 text-center">
                    ກະລຸນາຕິກຖືກໃນຊ່ອງ &quot;ຂ້ອຍຍອມຮັບເງື່ອນໄຂ&quot;
                    ກ່ອນກົດສົ່ງແບບຟອມ
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalStep('summary')}
                    className="admin-shimmer-item px-4 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    ກັບຄືນ
                  </button>
                  <button
                    type="button"
                    disabled={!acceptedAgreement || isSubmitting}
                    onClick={handleFinalSubmit}
                    className="admin-aqua-cta px-4 py-3 rounded-full disabled:opacity-50 disabled:cursor-not-allowed text-xs sm:text-sm font-extrabold shadow-sm cursor-pointer"
                  >
                    {isSubmitting
                      ? 'ກຳລັງສົ່ງຂໍ້ມູນ...'
                      : 'ຢືນຢັນສົ່ງແບບຟອມສະໝັກຮ້ານຄ້າ'}
                  </button>
                </div>
              </div>
            ) : (
              /* 5-STEP WIZARD FORM */
              <form
                onSubmit={handleProceedToSummary}
                noValidate
                className="flex flex-col gap-5"
              >
                {isPending && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border-2 border-amber-300 text-xs text-amber-900 font-semibold flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-extrabold text-amber-950">
                        ຄຳຂໍສະໝັກຮ້ານ &quot;{existingApplication?.storeName}&quot;
                        ຢູ່ລະຫວ່າງລໍຖ້າແອັດມິນກວດສອບອະນຸມັດ
                      </p>
                      <p className="mt-0.5">
                        ທ່ານສາມາດກວດສອບ ຫຼື
                        ແກ້ໄຂຂໍ້ມູນແລ້ວສົ່ງໃໝ່ໄດ້ຫາກຕ້ອງການປັບປຸງ
                      </p>
                    </div>
                  </div>
                )}

                {existingApplication?.status === 'rejected' && (
                  <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-300 text-xs text-rose-900 space-y-2">
                    <p className="font-extrabold text-rose-950 flex items-center gap-1.5 text-sm">
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>
                        ຄຳຂໍສະໝັກຮ້ານຄ້າຖືກປະຕິເສດ —
                        ກະລຸນາແກ້ໄຂຈຸດທີ່ແຈ້ງແລ້ວສົ່ງໃໝ່
                      </span>
                    </p>
                    {existingApplication.adminNote && (
                      <p className="font-semibold text-rose-800">
                        ໝາຍເຫດແອັດມິນ: {existingApplication.adminNote}
                      </p>
                    )}
                    {(existingApplication.rejectedFields || []).length > 0 && (
                      <ul className="list-disc list-inside space-y-0.5 text-rose-800 font-semibold">
                        {(existingApplication.rejectedFields || []).map((rf) => (
                          <li key={rf.fieldKey}>
                            <strong>{rf.fieldLabel}:</strong> {rf.reason}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {formError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-xs font-bold text-rose-800">
                    {formError}
                  </div>
                )}

                {/* STEP 1: Store Type */}
                {wizardStep === 1 && (
                  <div className="flex flex-col gap-5">
                    <div
                      className={`flex items-center justify-between gap-3 border-b pb-4 ${
                        isDark ? 'border-cyan-400/15' : 'border-cyan-100'
                      }`}
                    >
                      <div>
                        <span
                          className={`font-mono-tabular text-xs font-bold ${
                            isGameShop
                              ? isDark
                                ? 'text-indigo-300'
                                : 'text-indigo-600'
                              : isDark
                              ? 'text-cyan-300'
                              : 'text-[#0E7C94]'
                          }`}
                        >
                          ຂັ້ນຕອນ 1 / 5
                        </span>
                        <h2
                          className={`font-display text-lg sm:text-xl font-extrabold mt-0.5 ${
                            isDark ? 'text-white' : 'text-[#0F172A]'
                          }`}
                        >
                          ເລືອກປະເພດຮ້ານຄ້າທີ່ຕ້ອງການສະໝັກ *
                        </h2>
                      </div>
                      {isGameShop ? (
                        <Gamepad2 className="w-6 h-6 text-indigo-500 shrink-0" />
                      ) : (
                        <Store className="w-6 h-6 text-[#0E8AA6] shrink-0" />
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <button
                        type="button"
                        onClick={() => setShopType('general')}
                        className={`admin-shimmer-item text-left p-5 rounded-2xl border-2 flex flex-col gap-2.5 cursor-pointer ${
                          !isGameShop
                            ? isDark
                              ? 'border-cyan-400 bg-cyan-500/15 shadow-sm'
                              : 'border-[#0E8AA6] bg-[#ECFAFC] shadow-sm'
                            : isDark
                            ? 'border-slate-700 bg-slate-900/60 hover:border-cyan-400/50'
                            : 'border-slate-200 bg-[#F5FAFB] hover:border-[#38BDD2]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                              !isGameShop
                                ? 'bg-[#0E8AA6] text-white'
                                : 'bg-[#DFF5F9] text-[#0E7C94]'
                            }`}
                          >
                            <Store className="w-5 h-5" />
                          </span>
                          <span className="font-mono-tabular text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#DFF5F9] text-[#064A5B]">
                            SHOP-XXXX
                          </span>
                        </div>
                        <div
                          className={`font-display text-base font-extrabold ${
                            isDark ? 'text-white' : 'text-[#0F172A]'
                          }`}
                        >
                          ຮ້ານຄ້າທົ່ວໄປ
                        </div>
                        <p
                          className={`text-xs leading-relaxed ${
                            isDark ? 'text-slate-300' : 'text-[#475569]'
                          }`}
                        >
                          ຂາຍສິນຄ້າທົ່ວໄປ ເສື້ອຜ້າ, ກະເປົາ, ເຄື່ອງໃຊ້,
                          ອຸປະກອນໄອທີ ໃນໜ້າຮ້ານຄ້າຫຼັກ
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShopType('game_topup')}
                        className={`admin-shimmer-item text-left p-5 rounded-2xl border-2 flex flex-col gap-2.5 cursor-pointer ${
                          isGameShop
                            ? isDark
                              ? 'border-indigo-400 bg-indigo-500/20 shadow-sm'
                              : 'border-indigo-600 bg-indigo-50/90 shadow-sm'
                            : isDark
                            ? 'border-slate-700 bg-slate-900/60 hover:border-indigo-400/50'
                            : 'border-slate-200 bg-[#F5FAFB] hover:border-indigo-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                              isGameShop
                                ? 'bg-indigo-600 text-white'
                                : 'bg-indigo-100 text-indigo-700'
                            }`}
                          >
                            <Gamepad2 className="w-5 h-5" />
                          </span>
                          <span className="font-mono-tabular text-[11px] font-bold px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800">
                            GAMESHOP-XXXX
                          </span>
                        </div>
                        <div
                          className={`font-display text-base font-extrabold ${
                            isDark ? 'text-white' : 'text-[#0F172A]'
                          }`}
                        >
                          ຮ້ານເຕີມເກມ
                        </div>
                        <p
                          className={`text-xs leading-relaxed ${
                            isDark ? 'text-slate-300' : 'text-[#475569]'
                          }`}
                        >
                          ສະເພາະເຕີມເກມ, ຂາຍເພັດ/ຄູປອງ ແລະ ແພັກເກັດເກມ
                          ແຍກໝວດໝູ່ເຕີມເກມໂດຍສະເພາະ
                        </p>
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 2: Store & Owner Info */}
                {wizardStep === 2 && (
                  <div className="flex flex-col gap-5">
                    <div
                      className={`flex items-center justify-between gap-3 border-b pb-4 ${
                        isDark ? 'border-cyan-400/15' : 'border-cyan-100'
                      }`}
                    >
                      <div>
                        <span
                          className={`font-mono-tabular text-xs font-bold ${
                            isGameShop
                              ? isDark
                                ? 'text-indigo-300'
                                : 'text-indigo-600'
                              : isDark
                              ? 'text-cyan-300'
                              : 'text-[#0E7C94]'
                          }`}
                        >
                          ຂັ້ນຕອນ 2 / 5
                        </span>
                        <h2
                          className={`font-display text-lg sm:text-xl font-extrabold mt-0.5 ${
                            isDark ? 'text-white' : 'text-[#0F172A]'
                          }`}
                        >
                          {isGameShop
                            ? '1. ຂໍ້ມູນຮ້ານເຕີມເກມ ແລະ ເຈົ້າຂອງຮ້ານ'
                            : '1. ຂໍ້ມູນຮ້ານຄ້າ ແລະ ເຈົ້າຂອງຮ້ານ'}
                        </h2>
                      </div>
                      {isGameShop ? (
                        <Gamepad2 className="w-6 h-6 text-indigo-500 shrink-0" />
                      ) : (
                        <Store className="w-6 h-6 text-[#0E8AA6] shrink-0" />
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="flex flex-col gap-1.5">
                        <label
                          className={`text-xs sm:text-sm font-bold ${
                            isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                          }`}
                        >
                          ຊື່ຮ້ານ *
                        </label>
                        <input
                          type="text"
                          value={storeName}
                          onChange={(e) => {
                            setStoreName(e.target.value);
                            clearFieldError('storeName');
                          }}
                          placeholder={
                            isGameShop
                              ? 'ເຊັ່ນ: Lao Game TopUp Pro'
                              : 'ປ້ອນຊື່ຮ້ານຄ້າຂອງທ່ານ...'
                          }
                          className={inputClass(
                            Boolean(
                              fieldErrors.storeName ||
                                rejectedMap.has('storeName') ||
                                containsProfanity(storeName)
                            )
                          )}
                        />
                        {fieldErrors.storeName && (
                          <p className="text-[11px] font-bold text-rose-600">
                            {fieldErrors.storeName}
                          </p>
                        )}
                        {renderFieldRejection('storeName')}
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label
                          className={`text-xs sm:text-sm font-bold ${
                            isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                          }`}
                        >
                          ຊື່ ແລະ ນາມສະກຸນເຈົ້າຂອງຮ້ານ *
                        </label>
                        <input
                          type="text"
                          value={ownerFullName}
                          onChange={(e) => {
                            setOwnerFullName(e.target.value);
                            clearFieldError('ownerFullName');
                          }}
                          placeholder="ປ້ອນຊື່ ແລະ ນາມສະກຸນເຈົ້າຂອງຮ້ານ"
                          className={inputClass(
                            Boolean(
                              fieldErrors.ownerFullName ||
                                rejectedMap.has('ownerFullName')
                            )
                          )}
                        />
                        {fieldErrors.ownerFullName && (
                          <p className="text-[11px] font-bold text-rose-600">
                            {fieldErrors.ownerFullName}
                          </p>
                        )}
                        {renderFieldRejection('ownerFullName')}
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label
                          className={`text-xs sm:text-sm font-bold ${
                            isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                          }`}
                        >
                          {isGameShop
                            ? 'ເກມທີ່ໃຫ້ບໍລິການເຕີມ (ບໍ່ບັງຄັບ)'
                            : 'ປະເພດສິນຄ້າທີ່ຈະຂາຍ (ບໍ່ບັງຄັບ)'}
                        </label>
                        <input
                          type="text"
                          value={productCategoryText}
                          onChange={(e) =>
                            setProductCategoryText(e.target.value)
                          }
                          placeholder={
                            isGameShop
                              ? 'ເຊັ່ນ: PUBG Mobile, Mobile Legends, Free Fire'
                              : 'ເຊັ່ນ: ເສື້ອຜ້າແຟຊັ່ນ, ອຸປະກອນໄອທີ...'
                          }
                          className={inputClass(
                            rejectedMap.has('productCategoryText')
                          )}
                        />
                        {renderFieldRejection('productCategoryText')}
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label
                          className={`text-xs sm:text-sm font-bold ${
                            isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                          }`}
                        >
                          ເບີໂທລະສັບ *
                        </label>
                        <div className="relative">
                          <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="tel"
                            value={phone}
                            onChange={(e) => {
                              setPhone(e.target.value);
                              clearFieldError('phone');
                            }}
                            placeholder="020xxxxxxxx"
                            className={`${inputClass(
                              Boolean(
                                fieldErrors.phone || rejectedMap.has('phone')
                              )
                            )} pl-10 font-mono-tabular`}
                          />
                        </div>
                        {fieldErrors.phone && (
                          <p className="text-[11px] font-bold text-rose-600">
                            {fieldErrors.phone}
                          </p>
                        )}
                        {renderFieldRejection('phone')}
                      </div>
                    </div>

                    {/* Logo & Game Banner Upload Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                      <div className="flex flex-col gap-2">
                        <span
                          className={`text-xs sm:text-sm font-bold ${
                            isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                          }`}
                        >
                          ໂລໂກ້ຮ້ານ (ສະແດງຢູ່ໜ້າຮ້ານ &amp; ໜ້າແຊັດ)
                        </span>
                        <input
                          ref={logoFileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleLogoUpload}
                          className="hidden"
                        />
                        <div className="flex items-center gap-3">
                          <div className="w-15 h-15 rounded-2xl border-2 border-[#75D5E3] bg-[#ECFAFC] overflow-hidden flex items-center justify-center shrink-0">
                            {logoUrl ? (
                              <img
                                src={logoUrl}
                                alt="ໂລໂກ້ຮ້ານ"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Store className="w-6 h-6 text-[#0E8AA6]" />
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => logoFileInputRef.current?.click()}
                            className={`admin-shimmer-item inline-flex items-center gap-2 px-4 py-2.5 rounded-full border text-xs font-bold cursor-pointer ${
                              isDark
                                ? 'bg-slate-900 border-cyan-400/35 text-cyan-200 hover:bg-slate-800'
                                : 'bg-[#F5FAFB] border-slate-200 hover:border-[#0E8AA6] text-[#0F172A]'
                            }`}
                          >
                            <ImagePlus className="w-4 h-4 text-[#0E8AA6]" />
                            <span>
                              {logoUrl ? 'ປ່ຽນໂລໂກ້ຮ້ານ' : 'ອັບໂຫຼດໂລໂກ້ຮ້ານ'}
                            </span>
                          </button>
                        </div>
                        {renderFieldRejection('logoUrl')}
                      </div>

                      {isGameShop && (
                        <div className="flex flex-col gap-2">
                          <span
                            className={`text-xs sm:text-sm font-bold ${
                              isDark ? 'text-indigo-200' : 'text-[#0F172A]'
                            }`}
                          >
                            ພາບພື້ນຫຼັງ / ແບນເນີຮ້ານເຕີມເກມ
                          </span>
                          <input
                            ref={bannerFileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleBannerUpload}
                            className="hidden"
                          />
                          <div className="flex items-center gap-3">
                            <div className="w-20 h-15 rounded-2xl border-2 border-indigo-300 bg-indigo-50 overflow-hidden flex items-center justify-center shrink-0">
                              {bannerUrl ? (
                                <img
                                  src={bannerUrl}
                                  alt="ແບນເນີຮ້ານ"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Gamepad2 className="w-6 h-6 text-indigo-600" />
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => bannerFileInputRef.current?.click()}
                              className="admin-shimmer-item inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-indigo-50 border border-indigo-200 hover:border-indigo-500 text-xs font-bold text-indigo-700 cursor-pointer"
                            >
                              <ImagePlus className="w-4 h-4" />
                              <span>
                                {bannerUrl ? 'ປ່ຽນແບນເນີ' : 'ອັບໂຫຼດແບນເນີ'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* STEP 3: Location */}
                {wizardStep === 3 && (
                  <div className="flex flex-col gap-5">
                    <div
                      className={`flex items-center justify-between gap-3 border-b pb-4 ${
                        isDark ? 'border-cyan-400/15' : 'border-cyan-100'
                      }`}
                    >
                      <div>
                        <span
                          className={`font-mono-tabular text-xs font-bold ${
                            isDark ? 'text-cyan-300' : 'text-[#0E7C94]'
                          }`}
                        >
                          ຂັ້ນຕອນ 3 / 5
                        </span>
                        <h2
                          className={`font-display text-lg sm:text-xl font-extrabold mt-0.5 ${
                            isDark ? 'text-white' : 'text-[#0F172A]'
                          }`}
                        >
                          2. ສະຖານທີ່ຕັ້ງຮ້ານ (ແຂວງ → ເມືອງ → ຊື່ບ້ານ)
                        </h2>
                      </div>
                      <MapPin className="w-6 h-6 text-[#0E8AA6] shrink-0" />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="flex flex-col gap-1.5">
                        <label
                          className={`text-xs sm:text-sm font-bold ${
                            isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                          }`}
                        >
                          ແຂວງ *
                        </label>
                        <select
                          value={province}
                          onChange={(e) => {
                            setProvince(e.target.value);
                            setDistrict('');
                            setVillage('');
                            setLocationConfirmed(false);
                            clearFieldError('province');
                          }}
                          className={inputClass(Boolean(fieldErrors.province))}
                        >
                          <option value="">-- ເລືອກແຂວງ --</option>
                          {LAO_PROVINCE_DISTRICTS.map((p) => (
                            <option key={p.province} value={p.province}>
                              {p.province}
                            </option>
                          ))}
                        </select>
                        {fieldErrors.province && (
                          <p className="text-[11px] font-bold text-rose-600">
                            {fieldErrors.province}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label
                          className={`text-xs sm:text-sm font-bold ${
                            isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                          }`}
                        >
                          ເມືອງ *
                        </label>
                        <select
                          value={district}
                          disabled={!province}
                          onChange={(e) => {
                            setDistrict(e.target.value);
                            setLocationConfirmed(false);
                            clearFieldError('district');
                          }}
                          className={inputClass(Boolean(fieldErrors.district))}
                        >
                          <option value="">
                            {province
                              ? '-- ເລືອກເມືອງ --'
                              : '-- ເລືອກແຂວງກ່ອນ --'}
                          </option>
                          {districtsForProvince.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                        {fieldErrors.district && (
                          <p className="text-[11px] font-bold text-rose-600">
                            {fieldErrors.district}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <label
                        className={`text-xs sm:text-sm font-bold ${
                          isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                        }`}
                      >
                        ຊື່ບ້ານ *
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <input
                          type="text"
                          value={village}
                          onChange={(e) => {
                            setVillage(e.target.value);
                            setLocationConfirmed(false);
                            clearFieldError('village');
                          }}
                          placeholder="ປ້ອນຊື່ບ້ານທີ່ຕັ້ງຮ້ານ..."
                          className={`${inputClass(
                            Boolean(fieldErrors.village)
                          )} flex-1`}
                        />
                        <button
                          type="button"
                          disabled={!province || !district || !village.trim()}
                          onClick={() => setLocationConfirmed(true)}
                          className="admin-aqua-cta px-5 py-3 rounded-full disabled:opacity-45 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>ບັນທຶກທີ່ຕັ້ງ</span>
                        </button>
                      </div>
                      {fieldErrors.village && (
                        <p className="text-[11px] font-bold text-rose-600">
                          {fieldErrors.village}
                        </p>
                      )}
                      {locationConfirmed && (
                        <p className="text-xs font-bold text-emerald-600 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>
                            ບັນທຶກທີ່ຕັ້ງແລ້ວ: ບ້ານ {village}, {district},{' '}
                            {province}
                          </span>
                        </p>
                      )}
                    </div>
                    {renderFieldRejection('location')}
                  </div>
                )}

                {/* STEP 4: KYC Documents (Live Camera Only) */}
                {wizardStep === 4 && (
                  <div className="flex flex-col gap-5">
                    <div
                      className={`flex items-center justify-between gap-3 border-b pb-4 ${
                        isDark ? 'border-cyan-400/15' : 'border-cyan-100'
                      }`}
                    >
                      <div>
                        <span
                          className={`font-mono-tabular text-xs font-bold ${
                            isDark ? 'text-cyan-300' : 'text-[#0E7C94]'
                          }`}
                        >
                          ຂັ້ນຕອນ 4 / 5
                        </span>
                        <h2
                          className={`font-display text-lg sm:text-xl font-extrabold mt-0.5 ${
                            isDark ? 'text-white' : 'text-[#0F172A]'
                          }`}
                        >
                          3. ເອກະສານປະຈຳຕົວ
                        </h2>
                      </div>
                      <FileCheck2 className="w-6 h-6 text-[#0E8AA6] shrink-0" />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="flex flex-col gap-1.5">
                        <label
                          className={`text-xs sm:text-sm font-bold ${
                            isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                          }`}
                        >
                          ປະເພດເອກະສານປະຈຳຕົວ
                        </label>
                        <select
                          value={docType}
                          onChange={(e) =>
                            setDocType(e.target.value as KycDocumentType)
                          }
                          className={inputClass()}
                        >
                          {DOC_TYPE_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label
                          className={`text-xs sm:text-sm font-bold ${
                            isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                          }`}
                        >
                          ເລກທີເອກະສານ (ບໍ່ບັງຄັບ)
                        </label>
                        <input
                          type="text"
                          value={docNumber}
                          onChange={(e) => setDocNumber(e.target.value)}
                          placeholder="ປ້ອນເລກທີເອກະສານ (ຖ້າມີ)..."
                          className={`${inputClass(
                            rejectedMap.has('docNumber')
                          )} font-mono-tabular`}
                        />
                        {renderFieldRejection('docNumber')}
                      </div>
                    </div>

                    <div className="flex flex-col gap-3">
                      {/* Row 1: ID Front / Back */}
                      <div
                        className={`p-4 rounded-2xl border space-y-2.5 ${
                          isDark
                            ? 'bg-slate-900/60 border-slate-700'
                            : 'bg-[#F5FAFB] border-slate-200/80'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p
                              className={`text-xs sm:text-sm font-bold ${
                                isDark ? 'text-white' : 'text-[#0F172A]'
                              }`}
                            >
                              ຮູບເອກະສານ (
                              {
                                DOC_TYPE_OPTIONS.find((d) => d.id === docType)
                                  ?.label
                              }
                              )
                            </p>
                            <p
                              className={`text-[11px] ${
                                isDark ? 'text-slate-400' : 'text-[#64748B]'
                              }`}
                            >
                              ບັງຄັບເປີດກ້ອງຖ່າຍຮູບສົດເທົ່ານັ້ນ
                              (ປິດການອັບໂຫຼດຈາກອັນລະບັ້ມ)
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => setCameraStep('doc_front')}
                              className="admin-aqua-cta inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold cursor-pointer"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              <span>
                                {docFrontImageUrl
                                  ? 'ຖ່າຍດ້ານໜ້າໃໝ່'
                                  : 'ເປີດກ້ອງຖ່າຍດ້ານໜ້າ'}
                              </span>
                            </button>
                            {docType === 'id_card' && (
                              <button
                                type="button"
                                onClick={() => setCameraStep('doc_back')}
                                className="admin-shimmer-item inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#DFF5F9] border border-[#75D5E3] text-[#064A5B] text-xs font-bold cursor-pointer"
                              >
                                <Camera className="w-3.5 h-3.5" />
                                <span>
                                  {docBackImageUrl
                                    ? 'ຖ່າຍດ້ານຫຼັງໃໝ່'
                                    : 'ເປີດກ້ອງຖ່າຍດ້ານຫຼັງ'}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>

                        {(docFrontImageUrl || docBackImageUrl) && (
                          <div className="grid grid-cols-2 gap-2.5 pt-1">
                            {docFrontImageUrl && (
                              <div className="space-y-1">
                                <img
                                  src={docFrontImageUrl}
                                  alt="ດ້ານໜ້າເອກະສານ"
                                  className="w-full h-28 object-cover rounded-xl border border-emerald-300"
                                />
                                <p className="text-[11px] font-bold text-emerald-600 text-center">
                                  ✓ ດ້ານໜ້າ
                                </p>
                              </div>
                            )}
                            {docBackImageUrl && (
                              <div className="space-y-1">
                                <img
                                  src={docBackImageUrl}
                                  alt="ດ້ານຫຼັງບັດ"
                                  className="w-full h-28 object-cover rounded-xl border border-emerald-300"
                                />
                                <p className="text-[11px] font-bold text-emerald-600 text-center">
                                  ✓ ດ້ານຫຼັງ
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                        {renderFieldRejection('docFrontImageUrl')}
                        {renderFieldRejection('docBackImageUrl')}
                      </div>

                      {/* Row 2: Selfie with ID */}
                      <div
                        className={`p-4 rounded-2xl border space-y-2.5 ${
                          isDark
                            ? 'bg-slate-900/60 border-slate-700'
                            : 'bg-[#F5FAFB] border-slate-200/80'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p
                              className={`text-xs sm:text-sm font-bold ${
                                isDark ? 'text-white' : 'text-[#0F172A]'
                              }`}
                            >
                              ຮູບຄູ່ກັບເອກະສານ (ກ້ອງສົດ)
                            </p>
                            <p
                              className={`text-[11px] ${
                                isDark ? 'text-slate-400' : 'text-[#64748B]'
                              }`}
                            >
                              ບັງຄັບຖ່າຍພາບຈາກກ້ອງສົດເທົ່ານັ້ນ
                              (ບໍ່ຮອງຮັບການເລືອກຮູບຈາກເຄື່ອງ)
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setCameraStep('doc_selfie')}
                            className="admin-aqua-cta inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>
                              {docSelfieImageUrl
                                ? 'ຖ່າຍຮູບຄູ່ໃໝ່'
                                : 'ເປີດກ້ອງຖ່າຍຮູບ'}
                            </span>
                          </button>
                        </div>
                        {docSelfieImageUrl && (
                          <img
                            src={docSelfieImageUrl}
                            alt="ຮູບຄູ່ກັບເອກະສານ"
                            className="w-40 h-28 object-cover rounded-xl border border-emerald-300"
                          />
                        )}
                        {renderFieldRejection('docSelfieImageUrl')}
                      </div>

                      {/* Row 3: Live Face Selfie */}
                      <div
                        className={`p-4 rounded-2xl border space-y-2.5 ${
                          isDark
                            ? 'bg-slate-900/60 border-slate-700'
                            : 'bg-[#F5FAFB] border-slate-200/80'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p
                              className={`text-xs sm:text-sm font-bold flex items-center gap-1.5 ${
                                isDark ? 'text-white' : 'text-[#0F172A]'
                              }`}
                            >
                              <User className="w-4 h-4 text-[#0E8AA6]" />
                              <span>ຮູບໃບໜ້າເຈົ້າຂອງຮ້ານ (ກ້ອງສົດ)</span>
                            </p>
                            <p
                              className={`text-[11px] ${
                                isDark ? 'text-slate-400' : 'text-[#64748B]'
                              }`}
                            >
                              ບັງຄັບຖ່າຍພາບຈາກກ້ອງໜ້າແບບສົດເທົ່ານັ້ນ
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setCameraStep('owner_face')}
                            className="admin-shimmer-item inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#D1FAE5] hover:bg-emerald-200 text-[#065F46] text-xs font-extrabold cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>
                              {ownerFaceImageUrl
                                ? 'ຖ່າຍໃບໜ້າໃໝ່'
                                : 'ເປີດກ້ອງໜ້າຖ່າຍສົດ'}
                            </span>
                          </button>
                        </div>
                        {ownerFaceImageUrl && (
                          <img
                            src={ownerFaceImageUrl}
                            alt="ຮູບເຈົ້າຂອງຮ້ານ"
                            className="w-32 h-32 object-cover rounded-2xl border border-emerald-300"
                          />
                        )}
                        {renderFieldRejection('ownerFaceImageUrl')}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 5: Bank Account & Email */}
                {wizardStep === 5 && (
                  <div className="flex flex-col gap-5">
                    <div
                      className={`flex items-center justify-between gap-3 border-b pb-4 ${
                        isDark ? 'border-cyan-400/15' : 'border-cyan-100'
                      }`}
                    >
                      <div>
                        <span
                          className={`font-mono-tabular text-xs font-bold ${
                            isDark ? 'text-cyan-300' : 'text-[#0E7C94]'
                          }`}
                        >
                          ຂັ້ນຕອນ 5 / 5
                        </span>
                        <h2
                          className={`font-display text-lg sm:text-xl font-extrabold mt-0.5 ${
                            isDark ? 'text-white' : 'text-[#0F172A]'
                          }`}
                        >
                          4. ບັນຊີລາຍຮັບ-ລາຍຈ່າຍ ແລະ ອີເມວຮ້ານຄ້າ
                        </h2>
                      </div>
                      <Landmark className="w-6 h-6 text-[#0E8AA6] shrink-0" />
                    </div>

                    <div className="flex flex-col gap-2">
                      <span
                        className={`text-xs sm:text-sm font-bold ${
                          isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                        }`}
                      >
                        ເລືອກທະນາຄານ (4 ທະນາຄານຫຼັກໃນລາວ)
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {CUSTOMER_BANK_OPTIONS.map((bank) => {
                          const active = bankId === bank.id;
                          return (
                            <button
                              key={bank.id}
                              type="button"
                              onClick={() => setBankId(bank.id)}
                              className={`admin-shimmer-item p-3 rounded-xl border-2 text-left flex items-center gap-2 cursor-pointer ${
                                active
                                  ? isDark
                                    ? 'border-cyan-400 bg-cyan-500/20 text-white'
                                    : 'border-[#0E8AA6] bg-[#ECFAFC] text-[#064A5B]'
                                  : isDark
                                  ? 'border-slate-700 bg-slate-900/60 text-slate-200 hover:border-cyan-400/50'
                                  : 'border-slate-200 bg-[#F5FAFB] text-[#0F172A] hover:border-[#38BDD2]'
                              }`}
                            >
                              <BankLogo
                                bankId={bank.id}
                                className="w-7 h-7 shrink-0"
                              />
                              <span className="text-xs font-extrabold truncate">
                                {bank.shortName}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="flex flex-col gap-1.5">
                        <label
                          className={`text-xs sm:text-sm font-bold ${
                            isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                          }`}
                        >
                          ຊື່ບັນຊີທະນາຄານ (ໃສ່ຊື່ບັນຊີໃດກໍໄດ້)
                        </label>
                        <input
                          type="text"
                          value={bankAccountName}
                          onChange={(e) => setBankAccountName(e.target.value)}
                          placeholder="ປ້ອນຊື່ບັນຊີທະນາຄານສຳລັບຮັບເງິນ..."
                          className={inputClass(rejectedMap.has('bankAccount'))}
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label
                          className={`text-xs sm:text-sm font-bold ${
                            isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                          }`}
                        >
                          ເລກບັນຊີທະນາຄານ
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={bankAccountNumber}
                          onChange={(e) =>
                            setBankAccountNumber(
                              e.target.value.replace(/[^0-9\s-]/g, '')
                            )
                          }
                          placeholder="ປ້ອນເລກບັນຊີທະນາຄານ..."
                          className={`${inputClass(
                            rejectedMap.has('bankAccount')
                          )} font-mono-tabular`}
                        />
                      </div>
                    </div>
                    {renderFieldRejection('bankAccount')}

                    <div className="flex flex-col gap-1.5">
                      <label
                        className={`text-xs sm:text-sm font-bold ${
                          isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                        }`}
                      >
                        ອີເມວຮ້ານຄ້າ (ບໍ່ບັງຄັບ)
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            clearFieldError('email');
                          }}
                          placeholder="shopname@gmail.com (ຖ້າມີ)"
                          className={`${inputClass(
                            Boolean(
                              fieldErrors.email || rejectedMap.has('email')
                            ),
                            emailCheck.status === 'valid'
                          )} pl-10 pr-10`}
                        />
                        {emailCheck.status === 'valid' && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 absolute right-3.5 top-1/2 -translate-y-1/2" />
                        )}
                      </div>
                      {fieldErrors.email && (
                        <p className="text-[11px] font-bold text-rose-600">
                          {fieldErrors.email}
                        </p>
                      )}
                      {renderFieldRejection('email')}
                    </div>
                  </div>
                )}

                {/* Bottom Action Bar (matches Stitch Wizard) */}
                <div
                  className={`pt-4 border-t flex flex-wrap items-center justify-between gap-3 ${
                    isDark ? 'border-cyan-400/15' : 'border-cyan-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (wizardStep > 1) {
                        goToStep((wizardStep - 1) as WizardStepNumber);
                      } else {
                        onClose();
                      }
                    }}
                    className={`admin-shimmer-item inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full border text-xs sm:text-sm font-bold cursor-pointer ${
                      isDark
                        ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                        : 'bg-[#F5FAFB] border-slate-200 text-[#0F172A] hover:bg-slate-100'
                    }`}
                  >
                    <ArrowLeft className="w-4 h-4 shrink-0" />
                    <span>{wizardStep > 1 ? 'ກັບຄືນ' : 'ຍົກເລີກ'}</span>
                  </button>

                  {wizardStep < 5 ? (
                    <button
                      type="button"
                      onClick={handleNextWizardStep}
                      className="admin-aqua-cta inline-flex items-center gap-2 px-6 py-3 rounded-full text-xs sm:text-sm font-extrabold cursor-pointer"
                    >
                      <span>ດຳເນີນການຕໍ່</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="admin-aqua-cta inline-flex items-center gap-2 px-6 py-3 rounded-full text-xs sm:text-sm font-extrabold cursor-pointer"
                    >
                      <span>ກວດສອບຂໍ້ມູນ ແລະ ສົ່ງຟອມ</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  )}
                </div>
              </form>
            )}
          </section>
        </main>

        {/* Shared Footer */}
        <footer
          className={`w-full border-t shrink-0 relative z-10 ${
            isDark
              ? 'bg-[#07192D]/85 border-cyan-400/15 text-slate-400'
              : 'bg-white/75 border-cyan-200/50 text-[#64748B]'
          }`}
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold">
              © 2026 Mini Shop Laos ·{' '}
              {isGameShop ? 'Game Top-Up Onboarding' : 'Merchant Onboarding'}
            </span>
            <span
              className={`font-semibold font-mono-tabular ${
                isDark ? 'text-cyan-300' : 'text-[#0E7C94]'
              }`}
            >
              v2.5 · Aqua-Cyan Edition
            </span>
          </div>
        </footer>
      </div>

      {/* Live Camera Modal (Strictly No File Upload) */}
      <LiveCameraCaptureModal
        isOpen={cameraStep !== null}
        title={cameraConfig.title}
        instructionText={cameraConfig.instruction}
        guideType={cameraConfig.guideType}
        initialFacingMode={cameraConfig.initialFacingMode}
        allowCameraSwitch={cameraConfig.allowCameraSwitch}
        onCapture={handleCameraCaptured}
        onClose={() => setCameraStep(null)}
      />
    </>
  );
};
