import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Gamepad2,
  Headphones,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Moon,
  Phone,
  ReceiptText,
  ShieldCheck,
  Store,
  Sun,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppLanguage } from '../types/shop';
import { AppThemeMode } from './SettingsView';
import {
  AdminSessionState,
  loginAdminWithCredentials,
} from '../services/adminAuthService';
import { LOGO_ADMIN_MSHOP_URL } from '../data/brandLogos';
import { AdminLanguageDropdown } from './admin/AdminLanguageDropdown';

interface AdminPortalLoginScreenProps {
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  themeMode: AppThemeMode;
  onToggleThemeMode: () => void;
  onSuccess: (session: AdminSessionState) => void;
  onOpenShopRegistration: () => void;
  gameTopUpStoreCount?: number;
  wrongRoleSession?: AdminSessionState | null;
  onLogoutWrongRole?: () => Promise<void> | void;
}

interface FeatureStepItem {
  code: string;
  shortLabel: string;
  title: string;
  description: string;
  icon: 'receipt' | 'users' | 'sync';
}

const AMBIENT_LIGHT_STYLE: React.CSSProperties = {
  background:
    'radial-gradient(58% 62% at 18% 36%, rgba(117, 213, 227, 0.34) 0%, rgba(117, 213, 227, 0.08) 54%, rgba(245, 250, 251, 0) 100%), radial-gradient(46% 52% at 82% 72%, rgba(117, 213, 227, 0.24) 0%, rgba(117, 213, 227, 0) 100%), linear-gradient(180deg, #EAF8FA 0%, #F5FAFB 100%)',
};

const AMBIENT_DARK_STYLE: React.CSSProperties = {
  background:
    'radial-gradient(58% 62% at 18% 36%, rgba(34, 184, 207, 0.20) 0%, rgba(14, 116, 144, 0.06) 54%, rgba(6, 19, 34, 0) 100%), radial-gradient(46% 52% at 82% 72%, rgba(56, 189, 248, 0.16) 0%, rgba(6, 19, 34, 0) 100%), linear-gradient(180deg, #07192D 0%, #051222 100%)',
};

export const AdminPortalLoginScreen: React.FC<AdminPortalLoginScreenProps> = ({
  language,
  onChangeLanguage,
  themeMode,
  onToggleThemeMode,
  onSuccess,
  onOpenShopRegistration,
  gameTopUpStoreCount,
  wrongRoleSession,
  onLogoutWrongRole,
}) => {
  const [viewMode, setViewMode] = useState<'gate' | 'login'>('gate');
  const [activeFeature, setActiveFeature] = useState<number>(2);

  const [phone, setPhone] = useState('');
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loggingOutWrongRole, setLoggingOutWrongRole] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDark = themeMode === 'dark';
  const ambientStyle = isDark ? AMBIENT_DARK_STYLE : AMBIENT_LIGHT_STYLE;

  const gameChipLabel =
    typeof gameTopUpStoreCount === 'number' && gameTopUpStoreCount > 0
      ? language === 'th'
        ? `${gameTopUpStoreCount} ร้านเติมเกม`
        : language === 'en'
        ? `${gameTopUpStoreCount} Game Stores`
        : language === 'zh'
        ? `${gameTopUpStoreCount} 家充值店`
        : `${gameTopUpStoreCount} ຮ້ານເຕີມເກມ`
      : language === 'th'
      ? 'ร้านเติมเกม & ร้านค้า'
      : language === 'en'
      ? 'Game & Retail Stores'
      : language === 'zh'
      ? '游戏充值与商家'
      : 'ຮ້ານເຕີມເກມ & ຮ້ານຄ້າ';

  const copy =
    language === 'th'
      ? {
          brandName: 'Mini Shop Admin',
          domain: 'admin.minishoplaos.net',
          navRegister: 'สมัครเปิดร้าน',
          navLogin: 'เข้าสู่ระบบ',
          backHome: 'กลับหน้าแรก',
          statusPill: 'ตรวจสอบความปลอดภัยแบบ Real-time',
          heroPrefix: 'เข้าสู่ระบบ',
          heroBrand: 'Mini Shop Admin',
          heroSubtitle:
            'สำหรับ Super Admin และแอดมินที่ได้รับสิทธิ์ — ตรวจสอบออเดอร์ อนุมัติสลิปโอนเงิน และจัดการร้านเติมเกมได้ในหน้าเดียว',
          mobileSubtitle:
            'ศูนย์ควบคุมออเดอร์ อนุมัติสลิป และจัดการร้านเติมเกมแบบ Real-time',
          primaryCta: 'เข้าสู่ระบบแอดมิน',
          secondaryCta: 'สมัครสมาชิก / เปิดร้าน',
          mobileSecondaryCta: 'ส่งฟอร์มสมัครเปิดร้านค้า / ร้านเติมเกม',
          trustNote: 'เลือก "เข้าสู่ระบบแอดมิน" หรือ "สมัครเปิดร้าน" เพื่อป้อนข้อมูลอย่างปลอดภัย',
          secureChip: 'Real-time Secure',
          onlinePill: 'Online',
          cardTitle: 'ศูนย์ควบคุม Mini Shop Admin',
          cardSubtitle: 'จัดการออเดอร์ อนุมัติบิล และแชตลูกค้า 24/7',
          loginHeroLine1: 'เข้าสู่ระบบ',
          loginHeroLine2: 'หลังบ้านแอดมิน',
          loginHeroDesc:
            'สำหรับ Super Admin และแอดมินที่ได้รับอนุมัติสิทธิ์เท่านั้น — จัดการออเดอร์ อนุมัติสลิป และควบคุมร้านค้าแบบ Real-time',
          securityEncrypted: 'เข้ารหัสปลอดภัย',
          securityRemember: 'จดจำสถานะ 7 วัน',
          loginCardTitle: 'ยืนยันตัวตนแอดมิน',
          loginCardSubtitle: 'กรอกข้อมูลบัญชีเพื่อเข้าสู่ระบบหลังบ้าน',
          loginBadge: 'ADMIN',
          phoneLabel: 'เบอร์โทรศัพท์แอดมิน (Phone Number) *',
          idLabel: 'รหัสแอดมิน (Admin ID) *',
          passLabel: 'รหัสผ่าน (Password) *',
          idPlaceholder: 'เช่น Admin-2005',
          passPlaceholder: 'กรอกรหัสผ่านของคุณ',
          submit: 'เข้าสู่ระบบแอดมิน',
          submitting: 'กำลังตรวจสอบสิทธิ์แอดมิน...',
          shopRegBtn: 'ส่งฟอร์มสมัครเปิดร้านค้า / ร้านเติมเกม',
          shopRegSub: 'สมัครเปิดร้านค้าทั่วไปหรือร้านเติมเกมส่งตรงถึงแอดมิน',
          footerLeft: '© 2026 Mini Shop Laos · Admin System',
          footerRight: 'v2.5 · Aqua-Cyan Edition',
          footerNote:
            'เฉพาะ Super Admin / Admin · จดจำสถานะการเข้าสู่ระบบอัตโนมัติ 7 วัน',
          wrongRoleTitle: 'บัญชีปัจจุบันเป็นสิทธิ์เจ้าของร้าน (Shop Owner)',
          wrongRoleDesc:
            'พอร์ทัล admin.minishoplaos.net สงวนไว้สำหรับ Super Admin และ Admin เท่านั้น กรุณาออกจากระบบก่อนเพื่อเข้าสู่ระบบด้วยบัญชีแอดมิน',
          wrongRoleLogout: 'ออกจากบัญชีร้านค้าเพื่อล็อกอินแอดมิน',
          wrongRoleRejected:
            'บัญชีนี้เป็นสิทธิ์เจ้าของร้าน (Shop Owner) ไม่สามารถเข้าใช้งานพอร์ทัลแอดมินได้',
          features: [
            {
              code: '01 · ออเดอร์ & ตรวจสอบสลิป',
              shortLabel: '01 สลิป',
              title: 'อนุมัติยอดโอน BCEL One, LDB, JDB',
              description: 'แจ้งเตือนทันทีเมื่อลูกค้าเปิด QR ชำระเงินหรือแนบสลิป',
              icon: 'receipt',
            },
            {
              code: '02 · สมาชิก, ร้านค้า & KYC',
              shortLabel: '02 ร้าน & KYC',
              title: 'จัดการแพ็กเกจเกม และบัญชีผู้ใช้',
              description: 'ตรวจสอบเอกสาร KYC ร้านค้า และกำหนดสิทธิ์ Super Admin',
              icon: 'users',
            },
            {
              code: '03 · Sheets & Gmail Auto Sync',
              shortLabel: '03 Sync',
              title: 'สำรองข้อมูล และแชต Real-time',
              description: 'บันทึกประวัติการเข้าสู่ระบบ ซิงก์ข้อมูลและรายงานอัตโนมัติ',
              icon: 'sync',
            },
          ] as FeatureStepItem[],
        }
      : language === 'en'
      ? {
          brandName: 'Mini Shop Admin',
          domain: 'admin.minishoplaos.net',
          navRegister: 'Open Shop',
          navLogin: 'Sign In',
          backHome: 'Back to Home',
          statusPill: 'Real-time Security Monitoring',
          heroPrefix: 'Welcome to',
          heroBrand: 'Mini Shop Admin',
          heroSubtitle:
            'For Super Admin & authorized administrators — verify orders, approve transfer slips, and manage game top-up stores in one place.',
          mobileSubtitle:
            'Real-time control center for orders, slips, and game top-up stores',
          primaryCta: 'Admin Sign In',
          secondaryCta: 'Register / Open Shop',
          mobileSecondaryCta: 'Apply to Open Shop / Game Top-Up',
          trustNote: 'Choose "Admin Sign In" or "Open Shop" to continue securely',
          secureChip: 'Real-time Secure',
          onlinePill: 'Online',
          cardTitle: 'Mini Shop Admin Control Center',
          cardSubtitle: 'Manage orders, approvals & customer chats 24/7',
          loginHeroLine1: 'Sign in to',
          loginHeroLine2: 'Admin Backend',
          loginHeroDesc:
            'Restricted to Super Admin and authorized administrators — manage orders, approve payment slips, and control stores in real time.',
          securityEncrypted: 'Encrypted & Secure',
          securityRemember: 'Remembered 7 days',
          loginCardTitle: 'Admin Identity Verification',
          loginCardSubtitle: 'Enter your credentials to access the backend',
          loginBadge: 'ADMIN',
          phoneLabel: 'Admin Phone Number *',
          idLabel: 'Admin ID *',
          passLabel: 'Password *',
          idPlaceholder: 'e.g. Admin-2005',
          passPlaceholder: 'Enter your password',
          submit: 'Sign In to Admin Portal',
          submitting: 'Verifying admin credentials...',
          shopRegBtn: 'Apply to Open Shop / Game Top-Up Store',
          shopRegSub: 'Submit your general store or game top-up application directly',
          footerLeft: '© 2026 Mini Shop Laos · Admin System',
          footerRight: 'v2.5 · Aqua-Cyan Edition',
          footerNote:
            'Super Admin & Admin only · Session remembered securely for 7 days',
          wrongRoleTitle: 'Currently Signed In as Shop Owner',
          wrongRoleDesc:
            'admin.minishoplaos.net is restricted to Super Admin and Admin roles. Please sign out first to sign in with an Admin account.',
          wrongRoleLogout: 'Sign Out & Switch to Admin Login',
          wrongRoleRejected:
            'Shop Owner accounts cannot access the Admin Portal.',
          features: [
            {
              code: '01 · Orders & Slip Verification',
              shortLabel: '01 Slips',
              title: 'Approve BCEL One, LDB & JDB transfers',
              description: 'Instant alerts whenever a customer opens QR or submits a slip',
              icon: 'receipt',
            },
            {
              code: '02 · Members, Stores & KYC',
              shortLabel: '02 Stores',
              title: 'Manage game packages & user accounts',
              description: 'Verify merchant KYC documents and assign Super Admin roles',
              icon: 'users',
            },
            {
              code: '03 · Sheets & Gmail Auto Sync',
              shortLabel: '03 Sync',
              title: 'Automated backups & Real-time chat',
              description: 'Track audit history with instant cloud sync and reporting',
              icon: 'sync',
            },
          ] as FeatureStepItem[],
        }
      : language === 'zh'
      ? {
          brandName: 'Mini Shop Admin',
          domain: 'admin.minishoplaos.net',
          navRegister: '申请开店',
          navLogin: '登录',
          backHome: '返回首页',
          statusPill: '实时安全监控保护中',
          heroPrefix: '登录系统',
          heroBrand: 'Mini Shop Admin',
          heroSubtitle:
            '仅限超级管理员及授权管理员使用 — 一站式审核订单、核验转账凭证并管理游戏充值店铺。',
          mobileSubtitle: '订单、凭证审核与游戏充值店铺实时管理中心',
          primaryCta: '管理员登录',
          secondaryCta: '注册 / 申请开店',
          mobileSecondaryCta: '提交开店 / 游戏充值店申请表',
          trustNote: '请选择“管理员登录”或“申请开店”以安全提交信息',
          secureChip: 'Real-time Secure',
          onlinePill: 'Online',
          cardTitle: 'Mini Shop Admin 控制中心',
          cardSubtitle: '全天候管理订单、审批账单与客服对话 24/7',
          loginHeroLine1: '登录系统',
          loginHeroLine2: '管理员后台',
          loginHeroDesc:
            '仅限超级管理员及已授权管理员访问 — 实时管理订单、审批转账凭证并管控店铺。',
          securityEncrypted: '加密安全保护',
          securityRemember: '保持登录 7 天',
          loginCardTitle: '管理员身份验证',
          loginCardSubtitle: '输入您的管理员账号信息以进入后台',
          loginBadge: 'ADMIN',
          phoneLabel: '管理员手机号 (Phone Number) *',
          idLabel: '管理员 ID (Admin ID) *',
          passLabel: '登录密码 (Password) *',
          idPlaceholder: '例如 Admin-2005',
          passPlaceholder: '请输入登录密码',
          submit: '登录管理员后台',
          submitting: '正在验证管理员权限...',
          shopRegBtn: '提交开店 / 游戏充值店申请表',
          shopRegSub: '提交普通店铺或游戏充值店入驻申请直达管理员审核',
          footerLeft: '© 2026 Mini Shop Laos · Admin System',
          footerRight: 'v2.5 · Aqua-Cyan Edition',
          footerNote: '仅限 Super Admin / Admin · 安全保持登录状态 7 天',
          wrongRoleTitle: '当前已登录为商家账号 (Shop Owner)',
          wrongRoleDesc:
            'admin.minishoplaos.net 仅限管理员登录，请先退出当前商家账号再使用管理员账号登录。',
          wrongRoleLogout: '退出商家账号并切换管理员登录',
          wrongRoleRejected: '商家账号无权访问管理员专用后台。',
          features: [
            {
              code: '01 · 订单与凭证核验',
              shortLabel: '01 凭证',
              title: '审批 BCEL One、LDB、JDB 转账',
              description: '顾客打开付款码或上传转账凭证时立即提醒',
              icon: 'receipt',
            },
            {
              code: '02 · 会员、店铺与 KYC',
              shortLabel: '02 店铺',
              title: '管理游戏充值套餐与用户账号',
              description: '审核商家 KYC 资料并分配超级管理员权限',
              icon: 'users',
            },
            {
              code: '03 · Sheets & Gmail Auto Sync',
              shortLabel: '03 同步',
              title: '自动备份与实时客服消息',
              description: '记录登录审计日志并自动同步数据与报表',
              icon: 'sync',
            },
          ] as FeatureStepItem[],
        }
      : {
          brandName: 'Mini Shop Admin',
          domain: 'admin.minishoplaos.net',
          navRegister: 'ສະໝັກເປີດຮ້ານ',
          navLogin: 'ເຂົ້າສູ່ລະບົບ',
          backHome: 'ກັບໜ້າຫຼັກ',
          statusPill: 'ກວດສອບຄວາມປອດໄພແບບ Real-time',
          heroPrefix: 'ເຂົ້າສູ່ລະບົບ',
          heroBrand: 'Mini Shop Admin',
          heroSubtitle:
            'ສຳລັບ Super Admin ແລະ ແອັດມິນທີ່ໄດ້ຮັບສິດ — ກວດສອບອໍເດີ, ອະນຸມັດສະລິບໂອນເງິນ ແລະ ຈັດການຮ້ານເຕີມເກມໄດ້ໃນໜ້າດຽວ.',
          mobileSubtitle:
            'ສູນຄວບຄຸມອໍເດີ, ອະນຸມັດສະລິບ ແລະ ຮ້ານເຕີມເກມແບບ Real-time',
          primaryCta: 'ເຂົ້າສູ່ລະບົບແອັດມິນ',
          secondaryCta: 'ສະໝັກສະມາຊິກ / ເປີດຮ້ານ',
          mobileSecondaryCta: 'ສົ່ງຟອມສະໝັກເປີດຮ້ານຄ້າ / ຮ້ານເຕີມເກມ',
          trustNote: 'ເລືອກ "ເຂົ້າສູ່ລະບົບແອັດມິນ" ຫຼື "ສະໝັກເປີດຮ້ານ" ເພື່ອປ້ອນຂໍ້ມູນຢ່າງປອດໄພ',
          secureChip: 'Real-time Secure',
          onlinePill: 'Online',
          cardTitle: 'ສູນຄວບຄຸມ Mini Shop Admin',
          cardSubtitle: 'ຈັດການອໍເດີ, ອະນຸມັດບິນ ແລະ ແຊັດລູກຄ້າ 24/7',
          loginHeroLine1: 'ເຂົ້າສູ່ລະບົບ',
          loginHeroLine2: 'ຫຼັງບ້ານແອັດມິນ',
          loginHeroDesc:
            'ສຳລັບແອັດມິນຫຼັກ (Super Admin) ແລະ ແອັດມິນທີ່ໄດ້ຮັບອະນຸມັດສິດເທົ່ານັ້ນ — ຈັດການອໍເດີ, ອະນຸມັດສະລິບ ແລະ ຄວບຄຸມຮ້ານຄ້າແບບ Real-time.',
          securityEncrypted: 'ເຂົ້າລະຫັດປອດໄພ',
          securityRemember: 'ຈື່ສະຖານະ 7 ວັນ',
          loginCardTitle: 'ຢືນຢັນຕົວຕົນແອັດມິນ',
          loginCardSubtitle: 'ປ້ອນຂໍ້ມູນບັນຊີເພື່ອເຂົ້າສູ່ລະບົບຫຼັງບ້ານ',
          loginBadge: 'ADMIN',
          phoneLabel: 'ເບີໂທລະສັບແອັດມິນ (Phone Number) *',
          idLabel: 'ລະຫັດແອັດມິນ (Admin ID) *',
          passLabel: 'ລະຫັດຜ່ານ (Password) *',
          idPlaceholder: 'ເຊັ່ນ Admin-2005',
          passPlaceholder: 'ປ້ອນລະຫັດຜ່ານຂອງທ່ານ',
          submit: 'ເຂົ້າສູ່ລະບົບແອັດມິນ',
          submitting: 'ກຳລັງກວດສອບສິດແອັດມິນ...',
          shopRegBtn: 'ສົ່ງຟອມສະໝັກເປີດຮ້ານຄ້າ / ຮ້ານເຕີມເກມ',
          shopRegSub: 'ສະໝັກເປີດຮ້ານຄ້າທົ່ວໄປ ຫຼື ຮ້ານເຕີມເກມສົ່ງຕົງເຖິງແອັດມິນ',
          footerLeft: '© 2026 Mini Shop Laos · Admin System',
          footerRight: 'v2.5 · Aqua-Cyan Edition',
          footerNote:
            'ສະເພາະ Super Admin / Admin · ຈື່ສະຖານະການເຂົ້າລະບົບອັດຕະໂນມັດ 7 ວັນ',
          wrongRoleTitle: 'ບັນຊີປັດຈຸບັນເປັນສິດເຈົ້າຂອງຮ້ານ (Shop Owner)',
          wrongRoleDesc:
            'ພໍທັລ admin.minishoplaos.net ສະຫງວນໄວ້ສຳລັບ Super Admin ແລະ Admin ເທົ່ານັ້ນ ກະລຸນາອອກຈາກລະບົບກ່ອນເພື່ອເຂົ້າສູ່ລະບົບແອັດມິນ',
          wrongRoleLogout: 'ອອກຈາກບັນຊີຮ້ານຄ້າເພື່ອເຂົ້າລະບົບແອັດມິນ',
          wrongRoleRejected:
            'ບັນຊີເຈົ້າຂອງຮ້ານບໍ່ສາມາດເຂົ້າໃຊ້ງານພໍທັລແອັດມິນໄດ້',
          features: [
            {
              code: '01 · ອໍເດີ & ກວດສອບສະລິບ',
              shortLabel: '01 ສະລິບ',
              title: 'ອະນຸມັດຍອດໂອນ BCEL One, LDB, JDB',
              description: 'ແຈ້ງເຕືອນທັນທີເມື່ອລູກຄ້າແນບສະລິບ ຫຼື ເປີດ QR ຊຳລະເງິນ',
              icon: 'receipt',
            },
            {
              code: '02 · ສະມາຊິກ, ຮ້ານຄ້າ & KYC',
              shortLabel: '02 ຮ້ານ & KYC',
              title: 'ຈັດການແພັກເກັດເກມ ແລະ ບັນຊີຜູ້ໃຊ້',
              description: 'ກວດສອບເອກະສານ ແລະ ກຳນົດສິດ Super Admin',
              icon: 'users',
            },
            {
              code: '03 · Sheets & Gmail Auto Sync',
              shortLabel: '03 Sync',
              title: 'ສຳຮອງຂໍ້ມູນ ແລະ ແຊັດ Real-time',
              description: 'ບັນທຶກປະຫວັດການເຂົ້າລະບົບ ແລະ ລາຍງານອັດຕະໂນມັດ',
              icon: 'sync',
            },
          ] as FeatureStepItem[],
        };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const session = await loginAdminWithCredentials({
        phone: phone.trim(),
        adminId: adminId.trim(),
        password: password.trim(),
        loginMode: 'admin',
      });
      if (session.role === 'shop_owner') {
        setError(copy.wrongRoleRejected);
        return;
      }
      // Silently connect Firebase Auth in background so Firestore onSnapshot listeners
      // (orders, QR payments, KYC, riders) stream live in <300ms without manual refresh
      void Promise.all([
        import('firebase/auth'),
        import('../services/firebaseAuth'),
      ])
        .then(
          async ([
            { signInWithEmailAndPassword },
            { auth, phoneToAuthEmail },
          ]) => {
            const synthEmail = phoneToAuthEmail(phone.trim());
            if (synthEmail && !auth.currentUser) {
              await signInWithEmailAndPassword(
                auth,
                synthEmail,
                password.trim()
              ).catch(() => {});
            }
          }
        )
        .catch(() => {});
      setPhone('');
      setAdminId('');
      setPassword('');
      onSuccess(session);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ຂໍ້ມູນບໍ່ຖືກຕ້ອງ — ກະລຸນາກວດສອບເບີໂທລະສັບ, ID ແລະ ລະຫັດຜ່ານໃຫ້ຖືກຕ້ອງ'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogoutWrongRole = async () => {
    if (!onLogoutWrongRole) return;
    setLoggingOutWrongRole(true);
    try {
      await onLogoutWrongRole();
    } finally {
      setLoggingOutWrongRole(false);
    }
  };

  const renderFeatureIcon = (icon: FeatureStepItem['icon']) => {
    if (icon === 'receipt') return <ReceiptText className="w-5 h-5 shrink-0" />;
    if (icon === 'users') return <Users className="w-5 h-5 shrink-0" />;
    return <FileSpreadsheet className="w-5 h-5 shrink-0" />;
  };

  const activeFeatureObj = copy.features[activeFeature] || copy.features[0];

  const wrongRoleBanner =
    wrongRoleSession?.authenticated && wrongRoleSession.role === 'shop_owner' ? (
      <div
        className={`p-3.5 rounded-2xl border space-y-2.5 ${
          isDark
            ? 'bg-amber-950/55 border-amber-500/40 text-amber-100'
            : 'bg-amber-50 border-amber-200 text-amber-950'
        }`}
      >
        <div className="flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <p className="font-bold">{copy.wrongRoleTitle}</p>
            <p className="opacity-90 leading-relaxed">{copy.wrongRoleDesc}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleLogoutWrongRole()}
          disabled={loggingOutWrongRole}
          className="admin-shimmer-item w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>{copy.wrongRoleLogout}</span>
        </button>
      </div>
    ) : null;

  // =========================================================================
  // VIEW 1: ADMIN PORTAL HOME / WELCOME LANDING (Aqua-Cyan Edition)
  // Desktop & iPad (md+) match reference · Mobile (<md) has its own UI
  // =========================================================================
  if (viewMode === 'gate') {
    return (
      <div
        data-admin-portal="true"
        style={ambientStyle}
        className={`relative w-full min-h-[100dvh] flex flex-col overflow-x-clip ${
          isDark ? 'text-slate-100' : 'text-[#0F172A]'
        }`}
      >
        {/* Top 4px Aqua-Cyan Brand Accent Strip */}
        <div
          aria-hidden="true"
          className="w-full h-1 bg-gradient-to-r from-[#9EE7ED] via-[#31B2C7] to-[#0E7C94] admin-accent-bar-shimmer shrink-0 relative z-40"
        />

        {/* Isolated 60fps GPU-Only Radial Ambient Layer */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
          style={{ contain: 'strict', transform: 'translate3d(0,0,0)' }}
        >
          <div
            className="admin-gate-ambient-a absolute -top-28 -left-24 w-[380px] h-[380px] lg:w-[540px] lg:h-[540px] rounded-full"
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(34,184,207,0.18) 0%, rgba(14,138,166,0.06) 48%, rgba(14,138,166,0) 74%)'
                : 'radial-gradient(circle, rgba(158,231,237,0.52) 0%, rgba(158,231,237,0.18) 48%, rgba(158,231,237,0) 74%)',
            }}
          />
          <div
            className="admin-gate-ambient-b absolute top-[28%] -right-28 w-[360px] h-[360px] lg:w-[520px] lg:h-[520px] rounded-full"
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(56,189,248,0.15) 0%, rgba(14,116,144,0.05) 46%, rgba(14,116,144,0) 74%)'
                : 'radial-gradient(circle, rgba(72,199,219,0.24) 0%, rgba(158,231,237,0.12) 46%, rgba(158,231,237,0) 74%)',
            }}
          />
          <span
            className="admin-sparkle-star absolute top-[12%] left-[9%]"
            style={{ width: '13px', height: '13px', animationDelay: '0s', animationDuration: '3.6s' }}
          />
          <span
            className="admin-sparkle-star absolute top-[18%] right-[11%]"
            style={{ width: '11px', height: '11px', animationDelay: '1.1s', animationDuration: '4.2s' }}
          />
          <span
            className="admin-sparkle-star absolute bottom-[22%] left-[7%]"
            style={{ width: '10px', height: '10px', animationDelay: '0.6s', animationDuration: '3.4s' }}
          />
          <span
            className="admin-sparkle-star absolute bottom-[14%] right-[14%]"
            style={{ width: '14px', height: '14px', animationDelay: '1.9s', animationDuration: '4.6s' }}
          />
        </div>

        {/* -----------------------------------------------------------------
            DESKTOP & IPAD LAYOUT (md+)
            ----------------------------------------------------------------- */}
        <div className="hidden md:flex flex-col flex-1 relative z-10 min-h-[calc(100dvh-4px)]">
          {/* Top Navigation Bar */}
          <header
            className={`w-full border-b ${
              isDark
                ? 'bg-[#07192D]/90 border-cyan-400/15'
                : 'bg-white/95 border-cyan-200/60'
            }`}
          >
            <div className="w-full max-w-6xl mx-auto px-6 lg:px-8 h-[72px] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0 shrink-0">
                <img
                  src={LOGO_ADMIN_MSHOP_URL}
                  alt="Mini Shop Admin"
                  className="w-10 h-10 object-contain shrink-0 rounded-full border-2 border-[#75D5E3]"
                />
                <div className="min-w-0 leading-tight">
                  <p
                    className={`font-display text-base font-extrabold truncate ${
                      isDark ? 'text-white' : 'text-[#0B2533]'
                    }`}
                  >
                    {copy.brandName}
                  </p>
                  <p
                    className={`text-[11px] font-semibold font-mono-tabular truncate ${
                      isDark ? 'text-cyan-300' : 'text-[#0E7C94]'
                    }`}
                  >
                    {copy.domain}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onOpenShopRegistration}
                  className={`admin-shimmer-item px-4 py-2 rounded-full text-xs lg:text-sm font-bold whitespace-nowrap cursor-pointer ${
                    isDark
                      ? 'text-cyan-100 hover:bg-white/10'
                      : 'text-[#0F3342] hover:bg-[#ECFAFC]'
                  }`}
                >
                  {copy.navRegister}
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode('login')}
                  className="admin-aqua-cta inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs lg:text-sm font-extrabold whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>{copy.navLogin}</span>
                </button>

                <AdminLanguageDropdown
                  language={language}
                  onChangeLanguage={onChangeLanguage}
                  isDark={isDark}
                />

                <button
                  type="button"
                  onClick={onToggleThemeMode}
                  aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  title={isDark ? 'Light Mode' : 'Dark Mode'}
                  className={`admin-shimmer-item w-9 h-9 rounded-full flex items-center justify-center border cursor-pointer shrink-0 ${
                    isDark
                      ? 'bg-[#0C213D]/95 border-cyan-400/35 text-amber-300 hover:bg-[#123052]'
                      : 'bg-white/95 border-cyan-200/90 text-[#0E7C94] hover:border-[#38BDD2] shadow-xs'
                  }`}
                >
                  {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </header>

          {/* Main 2-Column Split Hero */}
          <main className="flex-1 w-full flex items-center">
            <div className="w-full max-w-6xl mx-auto px-6 lg:px-8 py-10 lg:py-14">
              <div className="grid grid-cols-12 gap-8 lg:gap-12 items-center">
                {/* Left Column: Hero Heading & Pill CTAs */}
                <section className="col-span-6 space-y-5">
                  <div
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-bold ${
                      isDark
                        ? 'bg-[#0D2840]/90 border-cyan-400/30 text-cyan-200'
                        : 'bg-white border-[#75D5E3]/70 text-[#0E7C94] shadow-xs'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-500 admin-gate-pulse-dot shrink-0" />
                    <span>{copy.statusPill}</span>
                  </div>

                  <div>
                    <h1
                      className={`font-display text-4xl lg:text-[50px] font-extrabold leading-[1.18] tracking-tight ${
                        isDark ? 'text-white' : 'text-[#0F172A]'
                      }`}
                    >
                      <span className="block">{copy.heroPrefix}</span>
                      <span
                        className={`inline-block mt-1 ${
                          isDark ? 'text-[#5FE3EE]' : 'text-[#0E7C94]'
                        }`}
                      >
                        {copy.heroBrand}
                      </span>
                    </h1>
                    <div
                      aria-hidden="true"
                      className="mt-2 h-1 w-52 lg:w-64 rounded-full bg-gradient-to-r from-[#5EC6D8] via-[#2EB3C9] to-[#0E8AA6]"
                    />
                  </div>

                  <p
                    className={`text-sm lg:text-[15px] leading-relaxed max-w-lg ${
                      isDark ? 'text-slate-300' : 'text-[#475569]'
                    }`}
                  >
                    {copy.heroSubtitle}
                  </p>

                  {wrongRoleBanner}

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setViewMode('login')}
                      className="admin-aqua-cta inline-flex items-center justify-center gap-2 min-h-[50px] px-7 py-3 rounded-full text-sm font-extrabold whitespace-nowrap cursor-pointer"
                    >
                      <LogIn className="w-4 h-4 shrink-0" />
                      <span>{copy.primaryCta}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onOpenShopRegistration}
                      className={`admin-shimmer-item inline-flex items-center justify-center gap-2 min-h-[50px] px-6 py-3 rounded-full border text-sm font-bold whitespace-nowrap cursor-pointer ${
                        isDark
                          ? 'bg-[#0C213D]/90 border-cyan-400/30 text-white hover:border-cyan-300'
                          : 'bg-white border-slate-200/95 text-[#0F172A] hover:border-[#38BDD2] shadow-[0_8px_20px_-10px_rgba(15,23,42,0.16)]'
                      }`}
                    >
                      <UserPlus className="w-4 h-4 text-[#0E8AA6] shrink-0" />
                      <span>{copy.secondaryCta}</span>
                    </button>
                  </div>

                  <div
                    className={`flex items-center gap-2.5 text-xs font-medium pt-1 ${
                      isDark ? 'text-slate-300' : 'text-[#475569]'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 ${
                        isDark
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-[#D1FAE5] text-[#059669]'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                    </span>
                    <span>{copy.trustNote}</span>
                  </div>
                </section>

                {/* Right Column: Elevated Control Center Card + Floating Chips */}
                <section className="col-span-6">
                  <div className="relative pt-5 pb-6">
                    {/* Floating Top-Left Chip */}
                    <div className="admin-gate-float-a absolute top-0 left-3 z-20">
                      <div
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full border shadow-[0_12px_28px_-10px_rgba(15,23,42,0.18)] ${
                          isDark
                            ? 'bg-[#0E2842] border-cyan-400/25 text-white'
                            : 'bg-white border-slate-200/90 text-[#0F172A]'
                        }`}
                      >
                        <span className="w-6 h-6 rounded-full bg-[#F3E8FF] text-[#7E22CE] inline-flex items-center justify-center shrink-0">
                          <Gamepad2 className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-xs font-bold whitespace-nowrap">
                          {gameChipLabel}
                        </span>
                      </div>
                    </div>

                    {/* Main Control Center Card */}
                    <div
                      className={`relative z-10 rounded-[28px] border p-5 lg:p-6 ${
                        isDark
                          ? 'bg-[#0C213A]/95 border-cyan-400/25 shadow-[0_26px_60px_-20px_rgba(2,6,23,0.85)]'
                          : 'bg-white/97 border-[#75D5E3]/45 shadow-[0_24px_60px_-20px_rgba(14,116,144,0.22),0_4px_14px_-4px_rgba(15,23,42,0.06)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 mb-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                              isDark
                                ? 'bg-cyan-500/20 text-cyan-300'
                                : 'bg-[#E3F8FB] text-[#0E7C94]'
                            }`}
                          >
                            <Headphones className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <h2
                              className={`text-sm lg:text-base font-extrabold leading-tight truncate ${
                                isDark ? 'text-white' : 'text-[#0F172A]'
                              }`}
                            >
                              {copy.cardTitle}
                            </h2>
                            <p
                              className={`text-[11px] lg:text-xs mt-0.5 truncate ${
                                isDark ? 'text-slate-300' : 'text-[#64748B]'
                              }`}
                            >
                              {copy.cardSubtitle}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                            isDark
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-[#E6F8FB] text-[#0E7C94]'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 admin-gate-pulse-dot" />
                          <span>{copy.onlinePill}</span>
                        </span>
                      </div>

                      <div className="space-y-3">
                        {copy.features.map((feat, idx) => {
                          const isActive = activeFeature === idx;
                          return (
                            <button
                              key={feat.code}
                              type="button"
                              aria-pressed={isActive}
                              onClick={() => setActiveFeature(idx)}
                              className={`admin-shimmer-item w-full text-left flex items-center gap-3.5 p-3.5 lg:p-4 rounded-2xl border-[1.5px] cursor-pointer ${
                                isActive
                                  ? isDark
                                    ? 'border-cyan-400 bg-cyan-500/15 shadow-[0_12px_28px_-14px_rgba(34,184,207,0.5)]'
                                    : 'border-[#39BCD1] bg-[#ECF9FC] shadow-[0_10px_24px_-14px_rgba(14,138,166,0.34)]'
                                  : isDark
                                  ? 'border-slate-700/70 bg-slate-900/55 hover:border-cyan-400/45'
                                  : 'border-slate-200/75 bg-[#F8FAFC] hover:bg-white hover:border-cyan-200'
                              }`}
                            >
                              <div
                                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                  isActive
                                    ? 'bg-gradient-to-br from-[#55C8DB] to-[#0E8AA6] text-white shadow-sm'
                                    : isDark
                                    ? 'bg-slate-800 text-cyan-300'
                                    : 'bg-[#E6F5F8] text-[#0E7C94]'
                                }`}
                              >
                                {renderFeatureIcon(feat.icon)}
                              </div>

                              <div className="min-w-0 flex-1">
                                <p
                                  className={`text-[11px] font-bold truncate ${
                                    isDark ? 'text-cyan-300' : 'text-[#0E7C94]'
                                  }`}
                                >
                                  {feat.code}
                                </p>
                                <p
                                  className={`text-xs lg:text-sm font-extrabold mt-0.5 leading-snug ${
                                    isDark ? 'text-white' : 'text-[#0F172A]'
                                  }`}
                                >
                                  {feat.title}
                                </p>
                                <p
                                  className={`text-[11px] mt-0.5 leading-snug ${
                                    isDark ? 'text-slate-300' : 'text-[#64748B]'
                                  }`}
                                >
                                  {feat.description}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Floating Bottom-Right Chip */}
                    <div className="admin-gate-float-b absolute bottom-0 right-3 z-20">
                      <div
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full border shadow-[0_12px_28px_-10px_rgba(15,23,42,0.18)] ${
                          isDark
                            ? 'bg-[#0E2842] border-emerald-400/25 text-white'
                            : 'bg-white border-slate-200/90 text-[#0F172A]'
                        }`}
                      >
                        <span className="w-6 h-6 rounded-full bg-[#D1FAE5] text-[#059669] inline-flex items-center justify-center shrink-0">
                          <ShieldCheck className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-xs font-bold whitespace-nowrap">
                          {copy.secureChip}
                        </span>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </main>

          {/* Footer */}
          <footer
            className={`w-full border-t py-4 ${
              isDark
                ? 'bg-[#07192D]/80 border-cyan-400/15 text-slate-400'
                : 'bg-white/70 border-cyan-200/50 text-[#64748B]'
            }`}
          >
            <div className="w-full max-w-6xl mx-auto px-6 lg:px-8 flex items-center justify-between gap-4 text-xs">
              <span className="font-semibold">{copy.footerLeft}</span>
              <span
                className={`font-semibold font-mono-tabular ${
                  isDark ? 'text-cyan-300' : 'text-[#0E7C94]'
                }`}
              >
                {copy.footerRight}
              </span>
            </div>
          </footer>
        </div>

        {/* -----------------------------------------------------------------
            DEDICATED MOBILE-FIRST LAYOUT (<md): Designed Separately for Phones
            ----------------------------------------------------------------- */}
        <div className="flex md:hidden flex-col flex-1 relative z-10 min-h-[calc(100dvh-4px)]">
          {/* Compact Mobile Header */}
          <header className="w-full px-4 pt-3.5 pb-2 flex items-center justify-between gap-2">
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-bold min-w-0 ${
                isDark
                  ? 'bg-[#0C213D]/95 border-cyan-400/30 text-cyan-200'
                  : 'bg-white/95 border-cyan-200 text-[#0E7C94] shadow-xs'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 admin-gate-pulse-dot shrink-0" />
              <span className="truncate font-mono-tabular">{copy.domain}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <AdminLanguageDropdown
                language={language}
                onChangeLanguage={onChangeLanguage}
                isDark={isDark}
                compact
              />
              <button
                type="button"
                onClick={onToggleThemeMode}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className={`admin-shimmer-item w-9 h-9 rounded-full flex items-center justify-center border cursor-pointer ${
                  isDark
                    ? 'bg-[#0C213D]/95 border-cyan-400/30 text-amber-300'
                    : 'bg-white/95 border-cyan-200 text-[#0E7C94] shadow-xs'
                }`}
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </header>

          {/* Centered Mobile Hero Stack */}
          <main className="flex-1 w-full px-4 py-4 flex flex-col justify-center gap-4 max-w-md mx-auto">
            <div
              className={`rounded-[28px] border p-5 text-center space-y-3 ${
                isDark
                  ? 'bg-[#0C213A]/95 border-cyan-400/25 shadow-[0_18px_42px_-16px_rgba(2,6,23,0.85)]'
                  : 'bg-white/95 border-[#75D5E3]/45 shadow-[0_18px_42px_-16px_rgba(14,116,144,0.22)]'
              }`}
            >
              <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
                <div
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(158,231,237,0.55) 0%, rgba(158,231,237,0) 72%)',
                  }}
                />
                <img
                  src={LOGO_ADMIN_MSHOP_URL}
                  alt="Mini Shop Admin"
                  className="admin-gate-logo-float relative z-10 w-18 h-18 object-contain"
                />
              </div>

              <div className="flex items-center justify-center gap-2 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    isDark
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-[#D1FAE5] text-[#047857]'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 admin-gate-pulse-dot" />
                  <span>{copy.onlinePill} · {copy.secureChip}</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    isDark
                      ? 'bg-purple-500/20 text-purple-200'
                      : 'bg-[#F3E8FF] text-[#7E22CE]'
                  }`}
                >
                  <Gamepad2 className="w-3 h-3" />
                  <span>{gameChipLabel}</span>
                </span>
              </div>

              <div>
                <h1
                  className={`font-display text-2xl font-extrabold leading-tight ${
                    isDark ? 'text-white' : 'text-[#0B2533]'
                  }`}
                >
                  {copy.heroBrand}
                </h1>
                <div
                  aria-hidden="true"
                  className="mx-auto mt-1.5 h-1 w-28 rounded-full bg-gradient-to-r from-[#5EC6D8] to-[#0E8AA6]"
                />
                <p
                  className={`text-xs mt-2.5 leading-relaxed ${
                    isDark ? 'text-slate-300' : 'text-[#475569]'
                  }`}
                >
                  {copy.mobileSubtitle}
                </p>
              </div>
            </div>

            {wrongRoleBanner}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setViewMode('login')}
                className="admin-aqua-cta w-full min-h-[52px] px-5 py-3.5 rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4.5 h-4.5 shrink-0" />
                <span>{copy.primaryCta}</span>
              </button>

              <button
                type="button"
                onClick={onOpenShopRegistration}
                className={`admin-shimmer-item w-full min-h-[50px] px-4 py-3 rounded-2xl border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer ${
                  isDark
                    ? 'bg-[#0C213D]/95 border-cyan-400/35 text-cyan-100'
                    : 'bg-white border-cyan-200/95 text-[#0B2533] shadow-xs'
                }`}
              >
                <Store className="w-4 h-4 text-[#0E8AA6] shrink-0" />
                <span>{copy.mobileSecondaryCta}</span>
              </button>
            </div>

            <div
              className={`rounded-2xl border p-3.5 space-y-3 ${
                isDark
                  ? 'bg-[#0C213A]/90 border-cyan-400/20'
                  : 'bg-white/90 border-cyan-100 shadow-xs'
              }`}
            >
              <div className="grid grid-cols-3 gap-1.5">
                {copy.features.map((feat, idx) => {
                  const isActive = activeFeature === idx;
                  return (
                    <button
                      key={`mob-${feat.code}`}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setActiveFeature(idx)}
                      className={`admin-shimmer-item py-2 px-2 rounded-xl text-[11px] font-bold text-center cursor-pointer truncate ${
                        isActive
                          ? 'bg-gradient-to-r from-[#4AC3D6] to-[#0E8AA6] text-white shadow-xs'
                          : isDark
                          ? 'bg-slate-900/70 text-slate-300'
                          : 'bg-[#F0FAFC] text-[#0E7C94]'
                      }`}
                    >
                      {feat.shortLabel}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#55C8DB] to-[#0E8AA6] text-white flex items-center justify-center shrink-0">
                  {renderFeatureIcon(activeFeatureObj.icon)}
                </div>
                <div className="min-w-0">
                  <p
                    className={`text-[10px] font-bold ${
                      isDark ? 'text-cyan-300' : 'text-[#0E7C94]'
                    }`}
                  >
                    {activeFeatureObj.code}
                  </p>
                  <p
                    className={`text-xs font-extrabold mt-0.5 leading-snug ${
                      isDark ? 'text-white' : 'text-[#0F172A]'
                    }`}
                  >
                    {activeFeatureObj.title}
                  </p>
                  <p
                    className={`text-[11px] mt-0.5 leading-snug ${
                      isDark ? 'text-slate-300' : 'text-[#64748B]'
                    }`}
                  >
                    {activeFeatureObj.description}
                  </p>
                </div>
              </div>
            </div>
          </main>

          <footer
            className={`w-full px-4 py-3 text-center text-[11px] font-medium ${
              isDark ? 'text-slate-400' : 'text-[#64748B]'
            }`}
          >
            {copy.footerLeft} · {copy.footerRight}
          </footer>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: STITCH AQUA-CYAN PASSWORD LOGIN SCREEN (Clean Floating Card,
  // No Orbital Backdrop, No Dark Header Box, Open Left Column + Flag Dropdown)
  // =========================================================================
  return (
    <div
      data-admin-portal="true"
      style={ambientStyle}
      className={`relative min-h-[100dvh] flex flex-col overflow-x-clip ${
        isDark ? 'text-slate-100' : 'text-[#0F172A]'
      }`}
    >
      {/* Subtle GPU-only peripheral crystal sparkle layer (keeps Stitch card clean) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
        style={{ contain: 'strict', transform: 'translate3d(0,0,0)' }}
      >
        <span
          className="admin-sparkle-star absolute top-[14%] left-[8%]"
          style={{ width: '13px', height: '13px', animationDelay: '0.1s', animationDuration: '3.7s' }}
        />
        <span
          className="admin-sparkle-star absolute top-[20%] right-[10%]"
          style={{ width: '11px', height: '11px', animationDelay: '1.2s', animationDuration: '4.3s' }}
        />
        <span
          className="admin-sparkle-star absolute bottom-[20%] left-[11%]"
          style={{ width: '10px', height: '10px', animationDelay: '0.7s', animationDuration: '3.5s' }}
        />
        <span
          className="admin-sparkle-star absolute bottom-[12%] right-[12%]"
          style={{ width: '14px', height: '14px', animationDelay: '1.8s', animationDuration: '4.6s' }}
        />
      </div>

      {/* Top 4px Brand Accent Bar */}
      <div
        aria-hidden="true"
        className="relative z-10 h-1 w-full bg-gradient-to-r from-[#9EE7ED] via-[#31B2C7] to-[#0E7C94] admin-accent-bar-shimmer shrink-0"
      />

      {/* Shared Crisp White Header (matches Stitch design & Admin Landing Gate) */}
      <header
        className={`relative z-20 w-full border-b shrink-0 ${
          isDark
            ? 'bg-[#07192D]/95 border-cyan-400/20'
            : 'bg-white/95 border-cyan-200/60'
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setViewMode('gate');
            }}
            className="flex items-center gap-2.5 sm:gap-3 min-w-0 text-left cursor-pointer group"
            aria-label={copy.backHome}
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
                {copy.brandName}
              </div>
              <div
                className={`font-mono-tabular text-[11px] font-semibold truncate ${
                  isDark ? 'text-cyan-300' : 'text-[#0E7C94]'
                }`}
              >
                {copy.domain}
              </div>
            </div>
          </button>

          <nav
            className="flex items-center gap-2 sm:gap-3 shrink-0"
            aria-label="Admin login header navigation"
          >
            <button
              type="button"
              onClick={onOpenShopRegistration}
              className={`admin-shimmer-item hidden sm:inline-flex items-center px-3.5 py-2 rounded-full text-xs lg:text-sm font-bold whitespace-nowrap cursor-pointer ${
                isDark
                  ? 'text-cyan-100 hover:bg-white/10'
                  : 'text-[#0F3342] hover:bg-[#ECFAFC]'
              }`}
            >
              {copy.navRegister}
            </button>

            <span
              className={`hidden md:inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs lg:text-sm font-extrabold border whitespace-nowrap ${
                isDark
                  ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                  : 'bg-[#DFF5F9] border-[#75D5E3]/70 text-[#064A5B]'
              }`}
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>{copy.navLogin}</span>
            </span>

            <AdminLanguageDropdown
              language={language}
              onChangeLanguage={onChangeLanguage}
              isDark={isDark}
              compact
            />

            <button
              type="button"
              onClick={onToggleThemeMode}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Light Mode' : 'Dark Mode'}
              className={`admin-shimmer-item w-9 h-9 rounded-full flex items-center justify-center border cursor-pointer shrink-0 ${
                isDark
                  ? 'bg-[#0C213D]/95 border-cyan-400/35 text-amber-300 hover:bg-[#123052]'
                  : 'bg-white border-cyan-200/90 text-[#0E7C94] hover:border-[#38BDD2] shadow-xs'
              }`}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </nav>
        </div>
      </header>

      {/* Main 2-Column Split Content (Mobile shows Login Card first for instant sign-in) */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 md:py-12 grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 lg:gap-12 items-center">
        {/* Left Column: Open on Ambient Background (No Heavy Box) */}
        <section className="md:col-span-6 order-2 md:order-1 flex flex-col items-start gap-4 sm:gap-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setViewMode('gate');
              }}
              className={`admin-shimmer-item inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold cursor-pointer ${
                isDark
                  ? 'bg-[#0C213D]/90 border-cyan-400/30 text-cyan-200 hover:bg-[#123052]'
                  : 'bg-white border-cyan-200 text-[#0E7C94] hover:bg-[#ECFAFC] shadow-xs'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>{copy.backHome}</span>
            </button>

            <div
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-bold ${
                isDark
                  ? 'bg-[#0D2840]/90 border-cyan-400/30 text-cyan-200'
                  : 'bg-white border-[#75D5E3]/65 text-[#0E7C94] shadow-xs'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 admin-gate-pulse-dot shrink-0" />
              <span>{copy.statusPill}</span>
            </div>
          </div>

          <div className="hidden md:flex flex-col gap-2">
            <h1
              className={`font-display text-4xl lg:text-[46px] font-extrabold leading-[1.18] tracking-tight ${
                isDark ? 'text-white' : 'text-[#0F172A]'
              }`}
            >
              {copy.loginHeroLine1}
              <span
                className={`block mt-1 ${
                  isDark ? 'text-[#5FE3EE]' : 'text-[#0E7C94]'
                }`}
              >
                {copy.loginHeroLine2}
              </span>
            </h1>
            <div className="w-40 h-1 rounded-full bg-[#75D5E3]" />
          </div>

          <p
            className={`hidden md:block text-sm lg:text-[15px] leading-relaxed max-w-prose ${
              isDark ? 'text-slate-300' : 'text-[#475569]'
            }`}
          >
            {copy.loginHeroDesc}
          </p>

          {/* Lightweight Security Highlights */}
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <div
              className={`inline-flex items-center gap-2 text-xs sm:text-sm font-semibold ${
                isDark ? 'text-slate-200' : 'text-[#334155]'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 ${
                  isDark
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-[#D1FAE5] text-[#059669]'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
              </span>
              <span>{copy.securityEncrypted}</span>
            </div>

            <div
              className={`inline-flex items-center gap-2 text-xs sm:text-sm font-semibold ${
                isDark ? 'text-slate-200' : 'text-[#334155]'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 ${
                  isDark
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'bg-[#E0F6FA] text-[#0E7C94]'
                }`}
              >
                <Clock className="w-4 h-4" />
              </span>
              <span>{copy.securityRemember}</span>
            </div>
          </div>

          {/* Secondary Action: Store / Game Top-Up Application */}
          <button
            type="button"
            onClick={onOpenShopRegistration}
            className={`admin-shimmer-item w-full max-w-md mt-1 p-4 rounded-2xl border text-left flex items-center justify-between gap-3 cursor-pointer ${
              isDark
                ? 'bg-[#0C213D]/90 border-cyan-400/30 hover:border-cyan-300 text-white shadow-md'
                : 'bg-white/95 border-[#75D5E3]/65 hover:border-[#0E8AA6] text-[#0F172A] shadow-sm'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isDark
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'bg-[#DFF5F9] text-[#0E7C94]'
                }`}
              >
                <Store className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold leading-snug">
                  {copy.shopRegBtn}
                </div>
                <div
                  className={`text-[11px] sm:text-xs mt-0.5 leading-snug ${
                    isDark ? 'text-slate-300' : 'text-[#64748B]'
                  }`}
                >
                  {copy.shopRegSub}
                </div>
              </div>
            </div>
            <ArrowRight
              className={`w-4.5 h-4.5 shrink-0 ${
                isDark ? 'text-cyan-300' : 'text-[#0E7C94]'
              }`}
            />
          </button>
        </section>

        {/* Right Column: Clean Floating White Login Card (No Dark Header Box) */}
        <section className="md:col-span-6 order-1 md:order-2 flex justify-center md:justify-end">
          <div
            className={`w-full max-w-lg rounded-2xl border p-5 sm:p-8 flex flex-col gap-5 ${
              isDark
                ? 'bg-[#0B2038]/96 border-cyan-400/30 shadow-[0_24px_60px_-20px_rgba(2,6,23,0.85)]'
                : 'bg-white border-[#75D5E3]/55 shadow-[0_22px_54px_-18px_rgba(14,116,144,0.22)]'
            }`}
          >
            {/* Airy Card Header blending cleanly into the card */}
            <div
              className={`flex items-center justify-between gap-3 pb-4 border-b ${
                isDark ? 'border-cyan-400/15' : 'border-cyan-100'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={LOGO_ADMIN_MSHOP_URL}
                  alt="Admin Shield"
                  className="w-11 h-11 rounded-full object-contain border-2 border-[#75D5E3] shrink-0"
                />
                <div className="min-w-0">
                  <h2
                    className={`font-display text-base sm:text-xl font-extrabold leading-tight truncate ${
                      isDark ? 'text-white' : 'text-[#0B2533]'
                    }`}
                  >
                    {copy.loginCardTitle}
                  </h2>
                  <p
                    className={`text-[11px] sm:text-xs mt-0.5 leading-snug ${
                      isDark ? 'text-slate-300' : 'text-[#64748B]'
                    }`}
                  >
                    {copy.loginCardSubtitle}
                  </p>
                </div>
              </div>
              <span
                className={`font-mono-tabular text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
                  isDark
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
                    : 'bg-[#E0F6FA] text-[#0E7C94]'
                }`}
              >
                {copy.loginBadge}
              </span>
            </div>

            {wrongRoleBanner}

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {/* Phone Number */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="admin-portal-phone"
                  className={`flex items-center gap-1.5 text-xs sm:text-sm font-bold ${
                    isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                  }`}
                >
                  <Phone className="w-4 h-4 text-[#0E8AA6] shrink-0" />
                  <span>{copy.phoneLabel}</span>
                </label>
                <input
                  id="admin-portal-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="020xxxxxxxx"
                  className={`w-full rounded-xl border px-4 py-3 text-sm font-mono-tabular focus:outline-none focus:ring-2 transition-colors ${
                    isDark
                      ? 'bg-slate-900/80 border-slate-700 text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-cyan-400/25'
                      : 'bg-[#F5FAFB] border-slate-200 text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:border-[#0E8AA6] focus:ring-[#75D5E3]/45'
                  }`}
                />
              </div>

              {/* Admin ID */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="admin-portal-id"
                  className={`flex items-center gap-1.5 text-xs sm:text-sm font-bold ${
                    isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                  }`}
                >
                  <KeyRound className="w-4 h-4 text-[#0E8AA6] shrink-0" />
                  <span>{copy.idLabel}</span>
                </label>
                <input
                  id="admin-portal-id"
                  type="text"
                  required
                  autoComplete="username"
                  value={adminId}
                  onChange={(e) => setAdminId(e.target.value)}
                  placeholder={copy.idPlaceholder}
                  className={`w-full rounded-xl border px-4 py-3 text-sm font-mono-tabular focus:outline-none focus:ring-2 transition-colors ${
                    isDark
                      ? 'bg-slate-900/80 border-slate-700 text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-cyan-400/25'
                      : 'bg-[#F5FAFB] border-slate-200 text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:border-[#0E8AA6] focus:ring-[#75D5E3]/45'
                  }`}
                />
              </div>

              {/* Password */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="admin-portal-password"
                  className={`flex items-center gap-1.5 text-xs sm:text-sm font-bold ${
                    isDark ? 'text-cyan-100' : 'text-[#0F172A]'
                  }`}
                >
                  <Lock className="w-4 h-4 text-[#0E8AA6] shrink-0" />
                  <span>{copy.passLabel}</span>
                </label>
                <div className="relative">
                  <input
                    id="admin-portal-password"
                    type={showPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={copy.passPlaceholder}
                    className={`w-full rounded-xl border pl-4 pr-11 py-3 text-sm font-mono-tabular focus:outline-none focus:ring-2 transition-colors ${
                      isDark
                        ? 'bg-slate-900/80 border-slate-700 text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-cyan-400/25'
                        : 'bg-[#F5FAFB] border-slate-200 text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:border-[#0E8AA6] focus:ring-[#75D5E3]/45'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((prev) => !prev)}
                    aria-label="Toggle password visibility"
                    className={`absolute inset-y-0 right-3 flex items-center transition-colors cursor-pointer ${
                      isDark
                        ? 'text-slate-400 hover:text-cyan-300'
                        : 'text-slate-400 hover:text-[#0E7C94]'
                    }`}
                  >
                    {showPass ? (
                      <EyeOff className="w-4.5 h-4.5" />
                    ) : (
                      <Eye className="w-4.5 h-4.5" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-start gap-2 ${
                    isDark
                      ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                  <span>{error}</span>
                </div>
              )}

              {/* Primary CTA Pill */}
              <button
                type="submit"
                disabled={
                  submitting ||
                  !phone.trim() ||
                  !adminId.trim() ||
                  !password.trim()
                }
                className="admin-aqua-cta w-full mt-1 py-3.5 px-6 rounded-full text-sm font-extrabold disabled:opacity-55 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{submitting ? copy.submitting : copy.submit}</span>
                {!submitting && <ArrowRight className="w-4.5 h-4.5 shrink-0" />}
              </button>
            </form>

            {/* Footnote */}
            <div
              className={`pt-1 text-center text-[11px] sm:text-xs leading-relaxed ${
                isDark ? 'text-slate-400' : 'text-[#64748B]'
              }`}
            >
              {copy.footerNote}
            </div>
          </div>
        </section>
      </main>

      {/* Shared Footer */}
      <footer
        className={`relative z-10 w-full border-t shrink-0 ${
          isDark
            ? 'bg-[#07192D]/85 border-cyan-400/15 text-slate-400'
            : 'bg-white/75 border-cyan-200/50 text-[#64748B]'
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold">{copy.footerLeft}</span>
          <span
            className={`font-semibold font-mono-tabular ${
              isDark ? 'text-cyan-300' : 'text-[#0E7C94]'
            }`}
          >
            {copy.footerRight}
          </span>
        </div>
      </footer>
    </div>
  );
};
