import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bike,
  Camera,
  Car,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  KeyRound,
  Lock,
  MapPin,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  Truck,
  User,
  UserPlus,
} from 'lucide-react';
import {
  AppLanguage,
  KycDocumentType,
  RiderAccountProfile,
  RiderSessionState,
  RiderVehicleType,
} from '../types/shop';
import { AppThemeMode } from './SettingsView';
import { LiveCameraCaptureModal } from './LiveCameraCaptureModal';
import { LAO_PROVINCE_DISTRICTS } from '../data/laoShipping';
import {
  loginRiderWithCredentials,
  registerRiderApplication,
} from '../services/riderAuthService';
import {
  getAdminPortalUrl,
  getCustomerStorefrontUrl,
  getShopPortalUrl,
} from '../utils/portalMode';

interface RiderPortalLoginScreenProps {
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  themeMode: AppThemeMode;
  onToggleThemeMode: () => void;
  onSuccess: (session: RiderSessionState) => void;
}

const LANG_OPTIONS: Array<{ code: AppLanguage; label: string }> = [
  { code: 'lo', label: 'ລາວ' },
  { code: 'th', label: 'ไทย' },
  { code: 'en', label: 'EN' },
  { code: 'zh', label: '中文' },
];

type RiderCaptureTarget = 'docFront' | 'face' | 'vehicle';

export const RiderPortalLoginScreen: React.FC<RiderPortalLoginScreenProps> = ({
  language,
  onChangeLanguage,
  themeMode,
  onToggleThemeMode,
  onSuccess,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Login form state
  const [phone, setPhone] = useState('');
  const [riderId, setRiderId] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Register form state (persisted permanently to Firebase Auth + Cloud Firestore)
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [regVehicle, setRegVehicle] = useState<RiderVehicleType>('motorcycle');
  const [regPlate, setRegPlate] = useState('');
  const [regProvince, setRegProvince] = useState(
    LAO_PROVINCE_DISTRICTS[0]?.province || ''
  );
  const [regDocType, setRegDocType] = useState<KycDocumentType>('driver_license');
  const [regDocNumber, setRegDocNumber] = useState('');
  const [regDocFrontUrl, setRegDocFrontUrl] = useState('');
  const [regFaceUrl, setRegFaceUrl] = useState('');
  const [regVehiclePhotoUrl, setRegVehiclePhotoUrl] = useState('');
  const [activeCameraTarget, setActiveCameraTarget] =
    useState<RiderCaptureTarget | null>(null);

  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regSubmitted, setRegSubmitted] = useState(false);
  const [regResult, setRegResult] = useState<{
    rider: RiderAccountProfile;
    message: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const isDark = themeMode === 'dark';
  const storefrontUrl = getCustomerStorefrontUrl();
  const adminPortalUrl = getAdminPortalUrl();
  const shopPortalUrl = getShopPortalUrl();

  const vehicleOptions = useMemo<
    Array<{ value: RiderVehicleType; label: string; icon: React.ReactNode }>
  >(() => {
    if (language === 'th') {
      return [
        { value: 'motorcycle', label: 'มอเตอร์ไซค์', icon: <Bike className="w-4 h-4" /> },
        { value: 'tuk_tuk', label: 'สามล้อ / ตุ๊กตุ๊ก', icon: <Truck className="w-4 h-4" /> },
        { value: 'car', label: 'รถยนต์ / กระบะ', icon: <Car className="w-4 h-4" /> },
        { value: 'van', label: 'รถตู้ขนส่ง', icon: <Truck className="w-4 h-4" /> },
      ];
    }
    if (language === 'en') {
      return [
        { value: 'motorcycle', label: 'Motorcycle', icon: <Bike className="w-4 h-4" /> },
        { value: 'tuk_tuk', label: 'Tuk-Tuk', icon: <Truck className="w-4 h-4" /> },
        { value: 'car', label: 'Car / Pickup', icon: <Car className="w-4 h-4" /> },
        { value: 'van', label: 'Delivery Van', icon: <Truck className="w-4 h-4" /> },
      ];
    }
    if (language === 'zh') {
      return [
        { value: 'motorcycle', label: '摩托车', icon: <Bike className="w-4 h-4" /> },
        { value: 'tuk_tuk', label: '三轮车', icon: <Truck className="w-4 h-4" /> },
        { value: 'car', label: '汽车/皮卡', icon: <Car className="w-4 h-4" /> },
        { value: 'van', label: '配送厢式车', icon: <Truck className="w-4 h-4" /> },
      ];
    }
    return [
      { value: 'motorcycle', label: 'ລົດຈັກ', icon: <Bike className="w-4 h-4" /> },
      { value: 'tuk_tuk', label: 'ລົດຕຸກໆ', icon: <Truck className="w-4 h-4" /> },
      { value: 'car', label: 'ລົດໃຫຍ່ / ກະບະ', icon: <Car className="w-4 h-4" /> },
      { value: 'van', label: 'ລົດຕູ້ຂົນສົ່ງ', icon: <Truck className="w-4 h-4" /> },
    ];
  }, [language]);

  const docTypeOptions = useMemo<Array<{ value: KycDocumentType; label: string }>>(() => {
    if (language === 'th') {
      return [
        { value: 'driver_license', label: 'ใบขับขี่' },
        { value: 'id_card', label: 'บัตรประจำตัวประชาชน' },
        { value: 'passport', label: 'หนังสือเดินทาง (Passport)' },
        { value: 'family_book', label: 'สำเนาทะเบียนบ้าน' },
      ];
    }
    if (language === 'en') {
      return [
        { value: 'driver_license', label: 'Driver License' },
        { value: 'id_card', label: 'National ID Card' },
        { value: 'passport', label: 'Passport' },
        { value: 'family_book', label: 'Family Book' },
      ];
    }
    if (language === 'zh') {
      return [
        { value: 'driver_license', label: '驾驶证' },
        { value: 'id_card', label: '身份证' },
        { value: 'passport', label: '护照' },
        { value: 'family_book', label: '户口本' },
      ];
    }
    return [
      { value: 'driver_license', label: 'ໃບຂັບຂີ່' },
      { value: 'id_card', label: 'ບັດປະຈຳຕົວ' },
      { value: 'passport', label: 'ໜັງສືຜ່ານແດນ (Passport)' },
      { value: 'family_book', label: 'ປຶ້ມສຳມະໂນຄົວ' },
    ];
  }, [language]);

  const copy =
    language === 'th'
      ? {
          badge: 'RIDER EXPRESS PORTAL · rider.minishoplaos.net',
          title: 'เข้าสู่ระบบไรเดอร์จัดส่ง',
          subtitle:
            'รับงานจัดส่ง โทร/นำทางหาลูกค้า และถ่ายรูปยืนยันการส่งสินค้าด้วยกล้องสดแบบ Real-time',
          tabLogin: 'เข้าสู่ระบบไรเดอร์',
          tabRegister: 'สมัครเป็นไรเดอร์',
          phoneLabel: 'เบอร์โทรศัพท์ไรเดอร์ (Phone Number) *',
          idLabel: 'รหัสประจำตัวไรเดอร์ (Rider ID) *',
          passLabel: 'รหัสผ่าน (Password) *',
          regPassLabel: 'รหัสผ่าน (อย่างน้อย 6 ตัวอักษร) *',
          idPlaceholder: 'เช่น RIDER-1024',
          submit: 'เข้าสู่ระบบรับงานไรเดอร์',
          submitting: 'กำลังตรวจสอบสิทธิ์ไรเดอร์...',
          regNameLabel: 'ชื่อ-นามสกุลไรเดอร์ *',
          regNamePlaceholder: 'ระบุชื่อ-นามสกุลจริง',
          regVehicleLabel: 'ประเภทยานพาหนะ *',
          regPlateLabel: 'ทะเบียนรถ *',
          regPlatePlaceholder: 'เช่น กข 1234',
          regProvinceLabel: 'แขวง/พื้นที่ให้บริการ',
          kycSectionTitle: 'ยืนยันตัวตนด้วยกล้องสดเท่านั้น (บันทึกถาวรบน Cloud)',
          docTypeLabel: 'ประเภทเอกสารยืนยันตัวตน *',
          docNumberLabel: 'เลขที่บัตร / ใบขับขี่ *',
          docNumberPlaceholder: 'ระบุเลขที่เอกสาร',
          photoDocBtn: '1. ถ่ายรูปเอกสาร (กล้องหลัง)',
          photoFaceBtn: '2. ถ่ายใบหน้าไรเดอร์ (กล้องหน้า)',
          photoVehicleBtn: '3. ถ่ายรูปรถและป้ายทะเบียน',
          retake: 'ถ่ายใหม่',
          captured: 'ถ่ายแล้ว',
          missingPhotosErr:
            'กรุณากรอกเลขเอกสาร ทะเบียนรถ และถ่ายรูปยืนยันด้วยกล้องสดให้ครบทั้ง 3 รูป (เอกสาร, ใบหน้า, รถ)',
          regSubmit: 'ส่งคำขอสมัครไรเดอร์ (บันทึกถาวร)',
          regSubmitting: 'กำลังบันทึกข้อมูลลง Cloud...',
          regSavedBtn: 'ส่งคำขอสมัครแล้ว (รออนุมัติ)',
          regSuccessTitle: 'ส่งคำขอสมัครไรเดอร์สำเร็จแล้ว!',
          regIdHint: 'บันทึกรหัสไรเดอร์ของคุณไว้ใช้เข้าสู่ระบบหลังแอดมินอนุมัติ:',
          copyBtn: 'คัดลอก',
          copiedBtn: 'คัดลอกแล้ว',
          goLoginWithId: 'นำรหัสนี้ไปหน้าเข้าสู่ระบบ',
          footerNote:
            'บัญชีไรเดอร์บันทึกถาวรบน Cloud Firestore · จดจำสถานะการเข้าสู่ระบบ 7 วัน',
          openStorefront: 'หน้าร้านค้าลูกค้า',
          openAdmin: 'พอร์ทัลแอดมิน',
          openShop: 'พอร์ทัลร้านค้า',
        }
      : language === 'en'
      ? {
          badge: 'RIDER EXPRESS PORTAL · rider.minishoplaos.net',
          title: 'Rider Delivery Sign In',
          subtitle:
            'Accept delivery jobs, call & navigate to customers, and capture mandatory live-camera proof of delivery in real time',
          tabLogin: 'Rider Sign In',
          tabRegister: 'Become a Rider',
          phoneLabel: 'Rider Phone Number *',
          idLabel: 'Rider ID *',
          passLabel: 'Password *',
          regPassLabel: 'Password (min 6 characters) *',
          idPlaceholder: 'e.g. RIDER-1024',
          submit: 'Sign In to Rider Portal',
          submitting: 'Verifying rider credentials...',
          regNameLabel: 'Rider Full Name *',
          regNamePlaceholder: 'Enter full name',
          regVehicleLabel: 'Vehicle Type *',
          regPlateLabel: 'License Plate *',
          regPlatePlaceholder: 'e.g. ກຂ 1234',
          regProvinceLabel: 'Service Province',
          kycSectionTitle: 'Live-Camera-Only KYC (Permanent Cloud Storage)',
          docTypeLabel: 'ID Document Type *',
          docNumberLabel: 'Document Number *',
          docNumberPlaceholder: 'Enter ID / License number',
          photoDocBtn: '1. Capture ID / License (Rear)',
          photoFaceBtn: '2. Live Selfie (Front)',
          photoVehicleBtn: '3. Capture Vehicle & Plate',
          retake: 'Retake',
          captured: 'Captured',
          missingPhotosErr:
            'Please fill in license plate, document number, and capture all 3 live-camera photos (ID, Selfie, Vehicle).',
          regSubmit: 'Submit Permanent Rider Application',
          regSubmitting: 'Saving to Cloud Firestore...',
          regSavedBtn: 'Application Submitted (Pending Approval)',
          regSuccessTitle: 'Rider Application Submitted!',
          regIdHint: 'Save your Rider ID to sign in once approved by Admin:',
          copyBtn: 'Copy',
          copiedBtn: 'Copied',
          goLoginWithId: 'Use This ID to Sign In',
          footerNote:
            'Permanent Cloud Firestore Rider Accounts · Session stays signed in for 7 days',
          openStorefront: 'Customer Store',
          openAdmin: 'Admin Portal',
          openShop: 'Shop Portal',
        }
      : language === 'zh'
      ? {
          badge: 'RIDER EXPRESS PORTAL · rider.minishoplaos.net',
          title: '骑手配送登录',
          subtitle: '实时接单、一键致电与导航客户，并使用实时相机拍摄送达凭证',
          tabLogin: '骑手登录',
          tabRegister: '申请成为骑手',
          phoneLabel: '骑手手机号 (Phone Number) *',
          idLabel: '骑手编号 (Rider ID) *',
          passLabel: '登录密码 (Password) *',
          regPassLabel: '登录密码（至少 6 位）*',
          idPlaceholder: '例如 RIDER-1024',
          submit: '登录骑手端接单',
          submitting: '正在验证骑手权限...',
          regNameLabel: '骑手姓名 *',
          regNamePlaceholder: '请输入真实姓名',
          regVehicleLabel: '配送车辆类型 *',
          regPlateLabel: '车牌号 *',
          regPlatePlaceholder: '例如 ກຂ 1234',
          regProvinceLabel: '服务省份',
          kycSectionTitle: '仅限实时相机实名认证（永久保存至云端）',
          docTypeLabel: '证件类型 *',
          docNumberLabel: '证件号码 *',
          docNumberPlaceholder: '输入证件或驾驶证号',
          photoDocBtn: '1. 拍摄证件照（后置）',
          photoFaceBtn: '2. 骑手人脸自拍（前置）',
          photoVehicleBtn: '3. 拍摄车辆与车牌',
          retake: '重拍',
          captured: '已拍摄',
          missingPhotosErr: '请填写车牌号、证件号并完成全部 3 张实时相机照片（证件、人脸、车辆）。',
          regSubmit: '提交骑手申请（云端永久保存）',
          regSubmitting: '正在保存至云端...',
          regSavedBtn: '已提交申请（待审核）',
          regSuccessTitle: '骑手申请提交成功！',
          regIdHint: '请保存您的骑手编号，管理员审核通过后即可登录：',
          copyBtn: '复制',
          copiedBtn: '已复制',
          goLoginWithId: '使用此编号去登录',
          footerNote: '骑手账号永久保存于 Cloud Firestore · 安全保持登录状态 7 天',
          openStorefront: '客户商城',
          openAdmin: '管理员后台',
          openShop: '商家后台',
        }
      : {
          badge: 'RIDER EXPRESS PORTAL · rider.minishoplaos.net',
          title: 'ເຂົ້າສູ່ລະບົບໄຣເດີ້ຈັດສົ່ງ',
          subtitle:
            'ຮັບງານຈັດສົ່ງ, ໂທ/ນຳທາງຫາລູກຄ້າ ແລະ ຖ່າຍຮູບຫຼັກຖານການສົ່ງສິນຄ້າດ້ວຍກ້ອງສົດແບບ Real-time',
          tabLogin: 'ເຂົ້າສູ່ລະບົບໄຣເດີ້',
          tabRegister: 'ສະໝັກເປັນໄຣເດີ້',
          phoneLabel: 'ເບີໂທລະສັບໄຣເດີ້ (Phone Number) *',
          idLabel: 'ລະຫັດປະຈຳຕົວໄຣເດີ້ (Rider ID) *',
          passLabel: 'ລະຫັດຜ່ານ (Password) *',
          regPassLabel: 'ລະຫັດຜ່ານ (ຢ່າງໜ້ອຍ 6 ຕົວອັກສອນ) *',
          idPlaceholder: 'ເຊັ່ນ RIDER-1024',
          submit: 'ເຂົ້າສູ່ລະບົບຮັບງານໄຣເດີ້',
          submitting: 'ກຳລັງກວດສອບສິດໄຣເດີ້...',
          regNameLabel: 'ຊື່-ນາມສະກຸນໄຣເດີ້ *',
          regNamePlaceholder: 'ປ້ອນຊື່-ນາມສະກຸນແທ້',
          regVehicleLabel: 'ປະເພດພາຫະນະຈັດສົ່ງ *',
          regPlateLabel: 'ປ້າຍທະບຽນລົດ *',
          regPlatePlaceholder: 'ເຊັ່ນ ກຂ 1234',
          regProvinceLabel: 'ແຂວງ / ພື້ນທີ່ໃຫ້ບໍລິການ',
          kycSectionTitle: 'ຢືນຢັນຕົວຕົນດ້ວຍກ້ອງສົດເທົ່ານັ້ນ (ບັນທຶກຖາວອນເທິງ Cloud)',
          docTypeLabel: 'ປະເພດເອກະສານຢືນຢັນຕົວຕົນ *',
          docNumberLabel: 'ເລກທີ່ບັດ / ໃບຂັບຂີ່ *',
          docNumberPlaceholder: 'ປ້ອນເລກທີ່ເອກະສານ',
          photoDocBtn: '1. ຖ່າຍຮູບເອກະສານ (ກ້ອງຫຼັງ)',
          photoFaceBtn: '2. ຖ່າຍໃບໜ້າໄຣເດີ້ສົດ (ກ້ອງໜ້າ)',
          photoVehicleBtn: '3. ຖ່າຍຮູບລົດ ແລະ ປ້າຍທະບຽນ',
          retake: 'ຖ່າຍໃໝ່',
          captured: 'ຖ່າຍແລ້ວ',
          missingPhotosErr:
            'ກະລຸນາປ້ອນປ້າຍທະບຽນ, ເລກເອກະສານ ແລະ ຖ່າຍຮູບກ້ອງສົດໃຫ້ຄົບທັງ 3 ຮູບ (ເອກະສານ, ໃບໜ້າ, ລົດ)',
          regSubmit: 'ສົ່ງຄຳຂໍສະໝັກໄຣເດີ້ (ບັນທຶກຖາວອນ)',
          regSubmitting: 'ກຳລັງບັນທຶກຂໍ້ມູນລົງ Cloud...',
          regSavedBtn: 'ສົ່ງຄຳຂໍສະໝັກແລ້ວ (ລໍຖ້າອະນຸມັດ)',
          regSuccessTitle: 'ສົ່ງຄຳຂໍສະໝັກໄຣເດີ້ສຳເລັດແລ້ວ!',
          regIdHint:
            'ກະລຸນາບັນທຶກລະຫັດໄຣເດີ້ຂອງທ່ານໄວ້ໃຊ້ເຂົ້າສູ່ລະບົບຫຼັງແອັດມິນອະນຸມັດ:',
          copyBtn: 'ຄັດລອກ',
          copiedBtn: 'ຄັດລອກແລ້ວ',
          goLoginWithId: 'ນຳລະຫັດນີ້ໄປໜ້າເຂົ້າສູ່ລະບົບ',
          footerNote:
            'ບັນຊີໄຣເດີ້ບັນທຶກຖາວອນເທິງ Cloud Firestore · ຈື່ສະຖານະການເຂົ້າລະບົບ 7 ວັນ',
          openStorefront: 'ໜ້າຮ້ານຄ້າລູກຄ້າ',
          openAdmin: 'ພໍທັລແອັດມິນ',
          openShop: 'ພໍທັລຮ້ານຄ້າ',
        };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const session = await loginRiderWithCredentials({
        phone: phone.trim(),
        riderId: riderId.trim(),
        password: password.trim(),
      });
      setPhone('');
      setRiderId('');
      setPassword('');
      onSuccess(session);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ຂໍ້ມູນບໍ່ຖືກຕ້ອງ — ກະລຸນາກວດສອບເບີໂທລະສັບ, ລະຫັດໄຣເດີ້ ແລະ ລະຫັດຜ່ານ'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (regSubmitted || regSubmitting) return;
    setError(null);

    if (
      !regPlate.trim() ||
      !regDocNumber.trim() ||
      !regDocFrontUrl ||
      !regFaceUrl ||
      !regVehiclePhotoUrl
    ) {
      setError(copy.missingPhotosErr);
      return;
    }

    setRegSubmitting(true);
    try {
      const res = await registerRiderApplication({
        displayName: regName.trim(),
        phone: regPhone.trim(),
        password: regPassword.trim(),
        vehicleType: regVehicle,
        plateNumber: regPlate.trim(),
        serviceProvince: regProvince,
        docType: regDocType,
        docNumber: regDocNumber.trim(),
        docFrontImageUrl: regDocFrontUrl,
        riderFaceImageUrl: regFaceUrl,
        vehiclePhotoUrl: regVehiclePhotoUrl,
      });
      setRegResult(res);
      setRegSubmitted(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ບໍ່ສາມາດສົ່ງຄຳຂໍສະໝັກໄຣເດີ້ໄດ້ ກະລຸນາລອງໃໝ່'
      );
    } finally {
      setRegSubmitting(false);
    }
  };

  const markRegDirty = () => {
    if (regSubmitted) setRegSubmitted(false);
  };

  const handleCopyRiderId = async () => {
    if (!regResult?.rider.riderId) return;
    try {
      await navigator.clipboard.writeText(regResult.rider.riderId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const cameraMeta = useMemo(() => {
    if (activeCameraTarget === 'docFront') {
      return {
        title: copy.photoDocBtn,
        instruction:
          language === 'th'
            ? 'วางบัตรประชาชนหรือใบขับขี่ให้อยู่ในกรอบให้เห็นตัวหนังสือชัดเจน (กล้องสดเท่านั้น)'
            : 'ວາງບັດປະຈຳຕົວ ຫຼື ໃບຂັບຂີ່ໃຫ້ຢູ່ໃນກອບເຫັນຕົວໜັງສືຊັດເຈນ (ກ້ອງສົດເທົ່ານັ້ນ)',
        guideType: 'card' as const,
        facing: 'environment' as const,
      };
    }
    if (activeCameraTarget === 'face') {
      return {
        title: copy.photoFaceBtn,
        instruction:
          language === 'th'
            ? 'มองตรงกล้องหน้าในที่สว่าง ให้ใบหน้าอยู่ในกรอบวงรีชัดเจน (กล้องสดเท่านั้น)'
            : 'ເບິ່ງກ້ອງໜ້າໃນບ່ອນແຈ້ງ ໃຫ້ໃບໜ້າຢູ່ໃນກອບວົງມົນຊັດເຈນ (ກ້ອງສົດເທົ່ານັ້ນ)',
        guideType: 'face' as const,
        facing: 'user' as const,
      };
    }
    return {
      title: copy.photoVehicleBtn,
      instruction:
        language === 'th'
          ? 'ถ่ายภาพรถที่ใช้จัดส่งให้เห็นตัวรถและป้ายทะเบียนชัดเจน (กล้องสดเท่านั้น)'
          : 'ຖ່າຍຮູບລົດທີ່ໃຊ້ຈັດສົ່ງໃຫ້ເຫັນຕົວລົດ ແລະ ປ້າຍທະບຽນຊັດເຈນ (ກ້ອງສົດເທົ່ານັ້ນ)',
      guideType: 'proof' as const,
      facing: 'environment' as const,
    };
  }, [activeCameraTarget, copy.photoDocBtn, copy.photoFaceBtn, copy.photoVehicleBtn, language]);

  return (
    <div
      className={`min-h-[100dvh] w-full flex flex-col justify-between transition-colors ${
        isDark
          ? 'bg-gradient-to-br from-[#021A14] via-[#062C22] to-[#02120E] text-emerald-50'
          : 'bg-gradient-to-br from-[#ECFDF5] via-[#F0FDF4] to-[#D1FAE5] text-[#064E3B]'
      }`}
    >
      {/* Top Bar */}
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-11 h-11 shrink-0 flex items-center justify-center overflow-visible">
            <img
              src="/assets/clean/minishop_logo_2027.png?v=2027b"
              alt="Mini Shop 2027"
              className="w-11 h-11 object-contain drop-shadow-[0_2px_8px_rgba(5,150,105,0.32)]"
            />
          </div>
          <div className="min-w-0">
            <p
              className={`font-display text-sm sm:text-base font-extrabold leading-tight truncate ${
                isDark ? 'text-white' : 'text-[#064E3B]'
              }`}
            >
              Mini Shop Rider
            </p>
            <p
              className={`text-[11px] font-medium truncate ${
                isDark ? 'text-emerald-300/85' : 'text-[#047857]'
              }`}
            >
              rider.minishoplaos.net
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Language Switcher */}
          <div
            className={`inline-flex items-center gap-0.5 p-1 rounded-full border ${
              isDark
                ? 'bg-emerald-950/85 border-emerald-500/30'
                : 'bg-white/90 border-emerald-200 shadow-xs'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-emerald-500 ml-1.5 mr-0.5 hidden sm:block" />
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => onChangeLanguage(opt.code)}
                className={`px-2 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                  language === opt.code
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : isDark
                    ? 'text-emerald-200/80 hover:text-white'
                    : 'text-emerald-900/75 hover:text-emerald-950'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={onToggleThemeMode}
            title={isDark ? 'Light Mode' : 'Dark Mode'}
            aria-label={isDark ? 'Light Mode' : 'Dark Mode'}
            className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all active:scale-[0.95] cursor-pointer ${
              isDark
                ? 'bg-emerald-950/90 border-emerald-500/35 text-emerald-300 hover:bg-emerald-900'
                : 'bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-50 shadow-xs'
            }`}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Center Auth Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div
          className={`w-full ${
            mode === 'register' ? 'max-w-lg' : 'max-w-md'
          } rounded-3xl border shadow-2xl overflow-hidden transition-all ${
            isDark
              ? 'bg-[#07231B]/95 border-emerald-500/30 shadow-black/60'
              : 'bg-white/96 border-emerald-200/90 shadow-emerald-900/12'
          }`}
        >
          {/* Card Header Banner */}
          <div className="px-6 pt-6 pb-5 bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-900 text-white text-center relative overflow-hidden">
            <div className="relative z-10 flex flex-col items-center">
              <div className="w-16 h-16 rounded-2xl bg-white/15 backdrop-blur-xs border border-white/25 flex items-center justify-center p-2 mb-3 shadow-lg">
                <img
                  src="/assets/clean/logo_rider_portal.png?v=2027rider1"
                  alt="Mini Shop Rider Logo"
                  className="w-full h-full object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.3)]"
                />
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[10px] font-bold tracking-wide uppercase mb-2">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-200" />
                {copy.badge}
              </span>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight">
                {copy.title}
              </h1>
              <p className="text-xs text-emerald-100/90 mt-1.5 leading-relaxed max-w-sm">
                {copy.subtitle}
              </p>
            </div>
          </div>

          {/* Mode Tabs */}
          <div
            className={`grid grid-cols-2 p-1.5 m-5 mb-0 rounded-2xl border ${
              isDark
                ? 'bg-emerald-950/80 border-emerald-500/25'
                : 'bg-emerald-50/90 border-emerald-200/80'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                mode === 'login'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : isDark
                  ? 'text-emerald-200/80 hover:text-white'
                  : 'text-emerald-900/75 hover:text-emerald-950'
              }`}
            >
              <Bike className="w-4 h-4" />
              <span>{copy.tabLogin}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                mode === 'register'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : isDark
                  ? 'text-emerald-200/80 hover:text-white'
                  : 'text-emerald-900/75 hover:text-emerald-950'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>{copy.tabRegister}</span>
            </button>
          </div>

          {/* Card Body */}
          <div className="p-5 sm:p-6">
            {error && (
              <div
                role="alert"
                className={`mb-4 p-3.5 rounded-2xl border text-xs sm:text-sm flex items-start gap-2.5 ${
                  isDark
                    ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                <span className="leading-relaxed font-medium">{error}</span>
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label
                    className={`block text-xs font-bold mb-1.5 ${
                      isDark ? 'text-emerald-100' : 'text-[#064E3B]'
                    }`}
                  >
                    {copy.phoneLabel}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="020XXXXXXXX"
                      className={`w-full pl-10 pr-4 py-3 rounded-xl border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                        isDark
                          ? 'bg-emerald-950/70 border-emerald-500/30 text-white placeholder:text-emerald-400/50'
                          : 'bg-white border-emerald-200 text-slate-900 placeholder:text-slate-400'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label
                    className={`block text-xs font-bold mb-1.5 ${
                      isDark ? 'text-emerald-100' : 'text-[#064E3B]'
                    }`}
                  >
                    {copy.idLabel}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      autoComplete="username"
                      required
                      value={riderId}
                      onChange={(e) => setRiderId(e.target.value)}
                      placeholder={copy.idPlaceholder}
                      className={`w-full pl-10 pr-4 py-3 rounded-xl border text-sm font-mono font-bold uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                        isDark
                          ? 'bg-emerald-950/70 border-emerald-500/30 text-white placeholder:text-emerald-400/50'
                          : 'bg-white border-emerald-200 text-slate-900 placeholder:text-slate-400'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label
                    className={`block text-xs font-bold mb-1.5 ${
                      isDark ? 'text-emerald-100' : 'text-[#064E3B]'
                    }`}
                  >
                    {copy.passLabel}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className={`w-full pl-10 pr-11 py-3 rounded-xl border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                        isDark
                          ? 'bg-emerald-950/70 border-emerald-500/30 text-white placeholder:text-emerald-400/50'
                          : 'bg-white border-emerald-200 text-slate-900 placeholder:text-slate-400'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-emerald-500 hover:text-emerald-400 cursor-pointer"
                    >
                      {showPass ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:from-slate-400 disabled:to-slate-400 disabled:cursor-not-allowed text-white text-sm font-extrabold shadow-lg shadow-emerald-600/25 transition-all active:scale-[0.98] cursor-pointer"
                >
                  {submitting ? copy.submitting : copy.submit}
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                {regResult && (
                  <div
                    className={`p-4 rounded-2xl border space-y-2.5 ${
                      isDark
                        ? 'bg-emerald-950/80 border-emerald-400/40 text-emerald-100'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-extrabold text-sm text-emerald-600 dark:text-emerald-300">
                      <CheckCircle2 className="w-5 h-5 shrink-0" />
                      <span>{copy.regSuccessTitle}</span>
                    </div>
                    <p className="text-xs leading-relaxed opacity-90">
                      {copy.regIdHint}
                    </p>
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-600/15 border border-emerald-500/30">
                      <span className="font-mono text-base font-extrabold tracking-wider">
                        {regResult.rider.riderId}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyRiderId()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                      >
                        {copiedId ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId ? copy.copiedBtn : copy.copyBtn}</span>
                      </button>
                    </div>
                    <p className="text-[11px] leading-relaxed opacity-85">
                      {regResult.message}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setPhone(regResult.rider.phone);
                        setRiderId(regResult.rider.riderId);
                        setMode('login');
                        setError(null);
                      }}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      {copy.goLoginWithId}
                    </button>
                  </div>
                )}

                <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                  <div>
                    <label
                      className={`block text-xs font-bold mb-1 ${
                        isDark ? 'text-emerald-100' : 'text-[#064E3B]'
                      }`}
                    >
                      {copy.regNameLabel}
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={regName}
                        onChange={(e) => {
                          setRegName(e.target.value);
                          markRegDirty();
                        }}
                        placeholder={copy.regNamePlaceholder}
                        className={`w-full pl-10 pr-4 py-2.5 rounded-xl border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                          isDark
                            ? 'bg-emerald-950/70 border-emerald-500/30 text-white placeholder:text-emerald-400/50'
                            : 'bg-white border-emerald-200 text-slate-900 placeholder:text-slate-400'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        className={`block text-xs font-bold mb-1 ${
                          isDark ? 'text-emerald-100' : 'text-[#064E3B]'
                        }`}
                      >
                        {copy.phoneLabel}
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="tel"
                          inputMode="tel"
                          required
                          value={regPhone}
                          onChange={(e) => {
                            setRegPhone(e.target.value);
                            markRegDirty();
                          }}
                          placeholder="020XXXXXXXX"
                          className={`w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                            isDark
                              ? 'bg-emerald-950/70 border-emerald-500/30 text-white placeholder:text-emerald-400/50'
                              : 'bg-white border-emerald-200 text-slate-900 placeholder:text-slate-400'
                          }`}
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        className={`block text-xs font-bold mb-1 ${
                          isDark ? 'text-emerald-100' : 'text-[#064E3B]'
                        }`}
                      >
                        {copy.regPassLabel}
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showRegPass ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={regPassword}
                          onChange={(e) => {
                            setRegPassword(e.target.value);
                            markRegDirty();
                          }}
                          placeholder="••••••"
                          className={`w-full pl-9 pr-10 py-2.5 rounded-xl border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                            isDark
                              ? 'bg-emerald-950/70 border-emerald-500/30 text-white placeholder:text-emerald-400/50'
                              : 'bg-white border-emerald-200 text-slate-900 placeholder:text-slate-400'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPass((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-emerald-500 cursor-pointer"
                        >
                          {showRegPass ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      className={`block text-xs font-bold mb-1.5 ${
                        isDark ? 'text-emerald-100' : 'text-[#064E3B]'
                      }`}
                    >
                      {copy.regVehicleLabel}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {vehicleOptions.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setRegVehicle(opt.value);
                            markRegDirty();
                          }}
                          className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            regVehicle === opt.value
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                              : isDark
                              ? 'bg-emerald-950/60 border-emerald-500/25 text-emerald-100 hover:bg-emerald-900/70'
                              : 'bg-white border-emerald-200 text-emerald-900 hover:bg-emerald-50'
                          }`}
                        >
                          {opt.icon}
                          <span className="truncate">{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        className={`block text-xs font-bold mb-1 ${
                          isDark ? 'text-emerald-100' : 'text-[#064E3B]'
                        }`}
                      >
                        {copy.regPlateLabel}
                      </label>
                      <input
                        type="text"
                        required
                        value={regPlate}
                        onChange={(e) => {
                          setRegPlate(e.target.value);
                          markRegDirty();
                        }}
                        placeholder={copy.regPlatePlaceholder}
                        className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                          isDark
                            ? 'bg-emerald-950/70 border-emerald-500/30 text-white placeholder:text-emerald-400/50'
                            : 'bg-white border-emerald-200 text-slate-900 placeholder:text-slate-400'
                        }`}
                      />
                    </div>

                    <div>
                      <label
                        className={`block text-xs font-bold mb-1 ${
                          isDark ? 'text-emerald-100' : 'text-[#064E3B]'
                        }`}
                      >
                        {copy.regProvinceLabel}
                      </label>
                      <div className="relative">
                        <MapPin className="w-4 h-4 text-emerald-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                          value={regProvince}
                          onChange={(e) => {
                            setRegProvince(e.target.value);
                            markRegDirty();
                          }}
                          className={`w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                            isDark
                              ? 'bg-emerald-950/90 border-emerald-500/30 text-white'
                              : 'bg-white border-emerald-200 text-slate-900'
                          }`}
                        >
                          {LAO_PROVINCE_DISTRICTS.map((p) => (
                            <option key={p.province} value={p.province}>
                              {p.province}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Live-Camera-Only KYC Section */}
                  <div
                    className={`p-3.5 rounded-2xl border space-y-3 ${
                      isDark
                        ? 'bg-emerald-950/55 border-emerald-500/25'
                        : 'bg-emerald-50/70 border-emerald-200'
                    }`}
                  >
                    <p className="text-xs font-extrabold flex items-center gap-1.5 text-emerald-600 dark:text-emerald-300">
                      <Camera className="w-4 h-4 shrink-0" />
                      <span>{copy.kycSectionTitle}</span>
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold mb-1 opacity-90">
                          {copy.docTypeLabel}
                        </label>
                        <select
                          value={regDocType}
                          onChange={(e) => {
                            setRegDocType(e.target.value as KycDocumentType);
                            markRegDirty();
                          }}
                          className={`w-full px-3 py-2 rounded-xl border text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/40 ${
                            isDark
                              ? 'bg-emerald-950 border-emerald-500/30 text-white'
                              : 'bg-white border-emerald-200 text-slate-900'
                          }`}
                        >
                          {docTypeOptions.map((d) => (
                            <option key={d.value} value={d.value}>
                              {d.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold mb-1 opacity-90">
                          {copy.docNumberLabel}
                        </label>
                        <div className="relative">
                          <FileText className="w-3.5 h-3.5 text-emerald-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            required
                            value={regDocNumber}
                            onChange={(e) => {
                              setRegDocNumber(e.target.value);
                              markRegDirty();
                            }}
                            placeholder={copy.docNumberPlaceholder}
                            className={`w-full pl-8 pr-3 py-2 rounded-xl border text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/40 ${
                              isDark
                                ? 'bg-emerald-950 border-emerald-500/30 text-white placeholder:text-emerald-400/50'
                                : 'bg-white border-emerald-200 text-slate-900 placeholder:text-slate-400'
                            }`}
                          />
                        </div>
                      </div>
                    </div>

                    {/* 3 Live-Camera-Only Capture Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          {
                            key: 'docFront' as const,
                            label: copy.photoDocBtn,
                            url: regDocFrontUrl,
                          },
                          {
                            key: 'face' as const,
                            label: copy.photoFaceBtn,
                            url: regFaceUrl,
                          },
                          {
                            key: 'vehicle' as const,
                            label: copy.photoVehicleBtn,
                            url: regVehiclePhotoUrl,
                          },
                        ] as const
                      ).map((slot) => (
                        <button
                          key={slot.key}
                          type="button"
                          onClick={() => setActiveCameraTarget(slot.key)}
                          className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                            slot.url
                              ? isDark
                                ? 'bg-emerald-900/50 border-emerald-400/60'
                                : 'bg-white border-emerald-400 shadow-xs'
                              : isDark
                              ? 'bg-emerald-950/80 border-dashed border-emerald-500/40 hover:border-emerald-400'
                              : 'bg-white/85 border-dashed border-emerald-300 hover:border-emerald-500'
                          }`}
                        >
                          {slot.url ? (
                            <img
                              src={slot.url}
                              alt={slot.label}
                              className="w-full h-20 object-cover rounded-lg border border-emerald-500/30"
                            />
                          ) : (
                            <div className="w-full h-20 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                              <Camera className="w-6 h-6" />
                            </div>
                          )}
                          <div>
                            <p className="text-[11px] font-bold leading-snug line-clamp-2">
                              {slot.label}
                            </p>
                            <p
                              className={`text-[10px] font-extrabold mt-0.5 ${
                                slot.url ? 'text-emerald-500' : 'opacity-70'
                              }`}
                            >
                              {slot.url ? `✓ ${copy.captured} · ${copy.retake}` : 'Camera Only'}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={regSubmitting || regSubmitted}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:from-slate-400 disabled:to-slate-400 disabled:cursor-not-allowed text-white text-sm font-extrabold shadow-lg shadow-emerald-600/20 transition-all cursor-pointer"
                  >
                    {regSubmitting
                      ? copy.regSubmitting
                      : regSubmitted
                      ? copy.regSavedBtn
                      : copy.regSubmit}
                  </button>
                </form>
              </div>
            )}

            <p
              className={`mt-5 text-[11px] text-center leading-relaxed ${
                isDark ? 'text-emerald-200/70' : 'text-emerald-800/75'
              }`}
            >
              {copy.footerNote}
            </p>
          </div>
        </div>
      </main>

      {/* Footer Portal Links */}
      <footer className="w-full max-w-5xl mx-auto px-4 pb-5 flex flex-wrap items-center justify-center gap-3 text-xs font-bold">
        <a
          href={storefrontUrl}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-colors ${
            isDark
              ? 'bg-emerald-950/70 border-emerald-500/30 text-emerald-200 hover:bg-emerald-900'
              : 'bg-white/90 border-emerald-200 text-emerald-900 hover:bg-white'
          }`}
        >
          <ExternalLink className="w-3.5 h-3.5 text-emerald-500" />
          <span>{copy.openStorefront}</span>
        </a>
        <a
          href={shopPortalUrl}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-colors ${
            isDark
              ? 'bg-emerald-950/70 border-emerald-500/30 text-emerald-200 hover:bg-emerald-900'
              : 'bg-white/90 border-emerald-200 text-emerald-900 hover:bg-white'
          }`}
        >
          <ExternalLink className="w-3.5 h-3.5 text-amber-500" />
          <span>{copy.openShop}</span>
        </a>
        <a
          href={adminPortalUrl}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-colors ${
            isDark
              ? 'bg-emerald-950/70 border-emerald-500/30 text-emerald-200 hover:bg-emerald-900'
              : 'bg-white/90 border-emerald-200 text-emerald-900 hover:bg-white'
          }`}
        >
          <ExternalLink className="w-3.5 h-3.5 text-sky-500" />
          <span>{copy.openAdmin}</span>
        </a>
      </footer>

      {/* Strictly Live-Camera-Only KYC Capture Modal (allowFileUpload={false}) */}
      <LiveCameraCaptureModal
        isOpen={Boolean(activeCameraTarget)}
        title={cameraMeta.title}
        instructionText={cameraMeta.instruction}
        guideType={cameraMeta.guideType}
        initialFacingMode={cameraMeta.facing}
        allowCameraSwitch={activeCameraTarget !== 'face'}
        allowFileUpload={false}
        onCapture={(dataUrl) => {
          if (activeCameraTarget === 'docFront') setRegDocFrontUrl(dataUrl);
          else if (activeCameraTarget === 'face') setRegFaceUrl(dataUrl);
          else if (activeCameraTarget === 'vehicle') setRegVehiclePhotoUrl(dataUrl);
          markRegDirty();
          setActiveCameraTarget(null);
        }}
        onClose={() => setActiveCameraTarget(null)}
      />
    </div>
  );
};
