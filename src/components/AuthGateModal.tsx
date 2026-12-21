import React, { useState, useEffect, useRef } from 'react';
import {
  LogIn,
  UserPlus,
  Smartphone,
  Lock,
  ArrowLeft,
  X,
  Camera,
  User,
  Loader2,
  Eye,
  EyeOff,
  ShieldCheck,
  KeyRound,
  CheckCircle2,
  MessageSquare,
} from 'lucide-react';
import { AppLanguage, CustomerProfile } from '../types/shop';
import { STORE_LOGO_URL } from '../data/products';
import { normalizePhoneForAuth } from '../services/firebaseAuth';
import {
  sendSmsOtpOnServer,
  verifySmsOtpOnServer,
  confirmForgotPasswordOnServer,
} from '../services/accountSyncService';
import { showLocalDeviceNotification } from '../services/webPushService';
import { playIphoneNotificationSound } from '../utils/iphoneSound';
import { CustomerLanguageDropdown } from './CustomerLanguageDropdown';

interface AuthGateModalProps {
  open: boolean;
  initialMode?: 'choice' | 'login' | 'register' | 'forgot';
  language?: AppLanguage;
  onChangeLanguage?: (lang: AppLanguage) => void;
  registeredCustomers: CustomerProfile[];
  onLoginSuccess: (customer: CustomerProfile) => void;
  onLoginWithCredentials?: (phone: string, password: string) => Promise<void>;
  onCompleteRegistration: (data: {
    fullName: string;
    phone: string;
    password: string;
    avatarUrl?: string;
  }) => void | Promise<void>;
  onGoogleCustomerSignIn?: () => Promise<void>;
  getKnownRegisteredPhoneProfile?: (phone: string) => Partial<CustomerProfile> | null;
  onForgotPasswordResetSuccess?: (profile: CustomerProfile, newPassword: string) => void;
  blockedNotice?: string | null;
  onClearBlockedNotice?: () => void;
  onClose: () => void;
}

interface AuthCopy {
  welcome: string;
  loginSubtitle: string;
  registerSubtitle: string;
  forgotSubtitle: string;
  choiceHint: string;
  loginExisting: string;
  registerNew: string;
  back: string;
  backToLogin: string;
  phoneLabel: string;
  passwordLabel: string;
  passwordPlaceholder: string;
  loginBtn: string;
  forgotPasswordBtn: string;
  forgotErrorLink: string;
  noAccount: string;
  registerLink: string;
  hasAccount: string;
  loginLink: string;
  avatarTitle: string;
  changeAvatar: string;
  uploadAvatar: string;
  fullNameLabel: string;
  fullNamePlaceholder: string;
  regPhoneLabel: string;
  forgotPhoneLabel: string;
  forgotCalloutBefore: string;
  forgotCalloutStrong: string;
  forgotCalloutAfter: string;
  sendOtpBtn: string;
  sendingOtpBtn: string;
  resendOtpBtn: (sec: number) => string;
  otpLabel: string;
  otpPlaceholder: string;
  otpPreviewTitle: string;
  autoFillBtn: string;
  autoFillVerifyBtn: string;
  verifyOtpBtn: string;
  verifyingOtpBtn: string;
  otpVerifiedBadge: string;
  otpVerifiedMsg: string;
  otpNotifRegTitle: string;
  otpNotifForgotTitle: string;
  otpNotifBody: (code: string) => string;
  setPasswordLabel: string;
  setPasswordPlaceholder: string;
  confirmPasswordLabel: string;
  confirmPasswordPlaceholder: string;
  forgotNewPassLabel: string;
  forgotConfirmPassLabel: string;
  forgotConfirmPassPlaceholder: string;
  confirmResetBtn: string;
  resetSuccessMsg: string;
  finishRegisterBtn: string;
  regOtpReminder: string;
  blockedTitle: string;
  closeAria: string;
  dismissAlertAria: string;
  showPasswordAria: string;
  hidePasswordAria: string;
  errInvalidLogin: string;
  errNameOrPhone: string;
  errPhoneInvalid: string;
  errDuplicatePhone: string;
  errPasswordShort: string;
  errPasswordMismatch: string;
  errOtpRequired: string;
  errOtpSendFirst: string;
  errOtpSendFailed: string;
  errOtpInvalid: string;
  loadingText: string;
}

const AUTH_COPY_BY_LANG: Record<AppLanguage, AuthCopy> = {
  lo: {
    welcome: 'ຍິນດີຕ້ອນຮັບສູ່ Mini Shop',
    loginSubtitle: 'ໃສ່ເບີໂທ ແລະ ລະຫັດຜ່ານທີ່ສະໝັກໄວ້',
    registerSubtitle: 'ສະໝັກບັນຊີໃໝ່ດ້ວຍເບີໂທ ແລະ SMS OTP',
    forgotSubtitle: 'ຕັ້ງລະຫັດຜ່ານໃໝ່ຜ່ານລະຫັດ SMS',
    choiceHint:
      'ມີບັນຊີແລ້ວກົດເຂົ້າລະບົບໄດ້ເລີຍ ຫຼື ສະໝັກໃໝ່ດ້ວຍເບີໂທ — ຂໍ້ມູນກະຕ່າ ແລະ ອໍເດີ້ຈະຕາມໄປທຸກເຄື່ອງ.',
    loginExisting: 'ເຂົ້າສູ່ລະບົບ (ມີບັນຊີແລ້ວ)',
    registerNew: 'ສະໝັກສະມາຊິກໃໝ່',
    back: 'ກັບຄືນ',
    backToLogin: 'ກັບຄືນໜ້າເຂົ້າສູ່ລະບົບ',
    phoneLabel: 'ເບີໂທລະສັບ *',
    passwordLabel: 'ລະຫັດຜ່ານ *',
    passwordPlaceholder: 'ປ້ອນລະຫັດຜ່ານຂອງທ່ານ',
    loginBtn: 'ເຂົ້າສູ່ລະບົບ',
    forgotPasswordBtn: 'ລືມລະຫັດຜ່ານ?',
    forgotErrorLink: 'ລືມລະຫັດຜ່ານ? ກົດທີ່ນີ້ເພື່ອຕັ້ງລະຫັດຜ່ານໃໝ່ຜ່ານ SMS OTP',
    noAccount: 'ຍັງບໍ່ມີບັນຊີ?',
    registerLink: 'ສະໝັກໃໝ່',
    hasAccount: 'ມີບັນຊີແລ້ວ?',
    loginLink: 'ເຂົ້າສູ່ລະບົບ',
    avatarTitle: 'ຮູບໂປຣໄຟລ໌ (ໃສ່ພາຍຫຼັງກໍໄດ້)',
    changeAvatar: 'ປ່ຽນຮູບໂປຣໄຟລ໌',
    uploadAvatar: 'ເລືອກຮູບໂປຣໄຟລ໌',
    fullNameLabel: 'ຊື່-ນາມສະກຸນ *',
    fullNamePlaceholder: 'ເຊັ່ນ ຄຳຫຼ້າ ວົງສະຫວັນ',
    regPhoneLabel: 'ເບີໂທລະສັບ (ຮັບລະຫັດ OTP) *',
    forgotPhoneLabel: 'ເບີໂທລະສັບທີ່ລົງທະບຽນໄວ້ *',
    forgotCalloutBefore: 'ປ້ອນເບີໂທລະສັບທີ່ລົງທະບຽນໄວ້ ແລ້ວກົດ ',
    forgotCalloutStrong: 'ສົ່ງລະຫັດ OTP',
    forgotCalloutAfter: ' ເພື່ອຢືນຢັນຕົວຕົນ ແລະ ຕັ້ງລະຫັດຜ່ານໃໝ່ທັນທີ',
    sendOtpBtn: 'ສົ່ງລະຫັດ OTP',
    sendingOtpBtn: 'ກຳລັງສົ່ງ...',
    resendOtpBtn: (sec) => `ສົ່ງໃໝ່ (${sec}ວິ)`,
    otpLabel: 'ລະຫັດ OTP 6 ຕົວເລກ *',
    otpPlaceholder: 'ປ້ອນລະຫັດ OTP 6 ຕົວເລກ',
    otpPreviewTitle: 'ລະຫັດ OTP ຂອງທ່ານ:',
    autoFillBtn: 'ປ້ອນອັດຕະໂນມັດ',
    autoFillVerifyBtn: 'ປ້ອນ & ຢືນຢັນທັນທີ',
    verifyOtpBtn: 'ຢືນຢັນ OTP',
    verifyingOtpBtn: 'ກຳລັງກວດ...',
    otpVerifiedBadge: 'ຢືນຢັນເບີໂທລະສັບດ້ວຍລະຫັດ OTP ສຳເລັດແລ້ວ',
    otpVerifiedMsg: 'ຢືນຢັນລະຫັດ OTP ສຳເລັດແລ້ວ',
    otpNotifRegTitle: '🔐 ລະຫັດ OTP ລົງທະບຽນ Mini Shop',
    otpNotifForgotTitle: '🔐 ລະຫັດ OTP ປ່ຽນລະຫັດຜ່ານ Mini Shop',
    otpNotifBody: (code) => `ລະຫັດຢືນຢັນ OTP ຂອງທ່ານແມ່ນ: ${code}`,
    setPasswordLabel: 'ຕັ້ງລະຫັດຜ່ານ *',
    setPasswordPlaceholder: 'ຢ່າງໜ້ອຍ 6 ຕົວອັກສອນ',
    confirmPasswordLabel: 'ຢືນຢັນລະຫັດຜ່ານອີກຄັ້ງ *',
    confirmPasswordPlaceholder: 'ພິມລະຫັດຜ່ານຄືນອີກເທື່ອ',
    forgotNewPassLabel: 'ຕັ້ງລະຫັດຜ່ານໃໝ່ *',
    forgotConfirmPassLabel: 'ຢືນຢັນລະຫັດຜ່ານໃໝ່ອີກຄັ້ງ *',
    forgotConfirmPassPlaceholder: 'ປ້ອນລະຫັດຜ່ານໃໝ່ອີກຄັ້ງ',
    confirmResetBtn: 'ຢືນຢັນປ່ຽນລະຫັດຜ່ານໃໝ່',
    resetSuccessMsg: 'ປ່ຽນລະຫັດຜ່ານໃໝ່ສຳເລັດແລ້ວ ກະລຸນາເຂົ້າສູ່ລະບົບດ້ວຍລະຫັດຜ່ານໃໝ່',
    finishRegisterBtn: 'ສ້າງບັນຊີສະມາຊິກ',
    regOtpReminder:
      '* ກະລຸນາກົດ "ສົ່ງລະຫັດ OTP" ແລະ ຢືນຢັນລະຫັດ 6 ຕົວເລກໃຫ້ສຳເລັດກ່ອນກົດລົງທະບຽນ',
    blockedTitle: 'ບັນຊີຖືກບລັອກຊົ່ວຄາວ',
    closeAria: 'ປິດໜ້າຕ່າງ',
    dismissAlertAria: 'ປິດແຈ້ງເຕືອນ',
    showPasswordAria: 'ສະແດງລະຫັດຜ່ານ',
    hidePasswordAria: 'ເຊື່ອງລະຫັດຜ່ານ',
    errInvalidLogin:
      'ເບີໂທ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກ ລອງກວດຄືນ ຫຼື ກົດ "ລືມລະຫັດຜ່ານ?"',
    errNameOrPhone: 'ກະລຸນາໃສ່ຊື່ ແລະ ເບີໂທໃຫ້ຄົບ (ຢ່າງໜ້ອຍ 8 ຕົວເລກ)',
    errPhoneInvalid: 'ກະລຸນາໃສ່ເບີໂທໃຫ້ຖືກຕ້ອງ (ຢ່າງໜ້ອຍ 8 ຕົວເລກ)',
    errDuplicatePhone: 'ເບີໂທນີ້ສະໝັກໄວ້ແລ້ວ ກົດເຂົ້າສູ່ລະບົບໄດ້ເລີຍ',
    errPasswordShort: 'ຕັ້ງລະຫັດຜ່ານຢ່າງໜ້ອຍ 6 ຕົວອັກສອນ',
    errPasswordMismatch: 'ລະຫັດຜ່ານທັງ 2 ຊ່ອງຍັງບໍ່ຕົງກັນ',
    errOtpRequired: 'ກົດຂໍລະຫັດ OTP ແລ້ວຢືນຢັນກ່ອນສະໝັກເດີ້',
    errOtpSendFirst: 'ກະລຸນາກົດ "ສົ່ງລະຫັດ OTP" ກ່ອນ',
    errOtpSendFailed: 'ບໍ່ສາມາດສົ່ງລະຫັດ OTP ໄດ້ ກະລຸນາລອງໃໝ່',
    errOtpInvalid: 'ລະຫັດ OTP ບໍ່ຖືກຕ້ອງ',
    loadingText: 'ກຳລັງດຳເນີນການ...',
  },
  th: {
    welcome: 'ยินดีต้อนรับสู่ Mini Shop',
    loginSubtitle: 'กรอกเบอร์โทรและรหัสผ่านที่สมัครไว้',
    registerSubtitle: 'สมัครบัญชีใหม่ด้วยเบอร์โทรและ SMS OTP',
    forgotSubtitle: 'ตั้งรหัสผ่านใหม่ผ่านรหัส SMS',
    choiceHint:
      'มีบัญชีแล้วกดเข้าสู่ระบบได้เลย หรือสมัครใหม่ด้วยเบอร์โทร — ข้อมูลตะกร้าและคำสั่งซื้อจะซิงค์ทุกเครื่อง',
    loginExisting: 'เข้าสู่ระบบ (มีบัญชีแล้ว)',
    registerNew: 'สมัครสมาชิกใหม่',
    back: 'ย้อนกลับ',
    backToLogin: 'กลับไปหน้าเข้าสู่ระบบ',
    phoneLabel: 'เบอร์โทรศัพท์ *',
    passwordLabel: 'รหัสผ่าน *',
    passwordPlaceholder: 'กรอกรหัสผ่านของคุณ',
    loginBtn: 'เข้าสู่ระบบ',
    forgotPasswordBtn: 'ลืมรหัสผ่าน?',
    forgotErrorLink: 'ลืมรหัสผ่าน? กดที่นี่เพื่อตั้งรหัสผ่านใหม่ผ่าน SMS OTP',
    noAccount: 'ยังไม่มีบัญชี?',
    registerLink: 'สมัครใหม่',
    hasAccount: 'มีบัญชีแล้ว?',
    loginLink: 'เข้าสู่ระบบ',
    avatarTitle: 'รูปโปรไฟล์ (ใส่ภายหลังได้)',
    changeAvatar: 'เปลี่ยนรูปโปรไฟล์',
    uploadAvatar: 'เลือกรูปโปรไฟล์',
    fullNameLabel: 'ชื่อ-นามสกุล *',
    fullNamePlaceholder: 'เช่น สมชาย ใจดี',
    regPhoneLabel: 'เบอร์โทรศัพท์ (รับรหัส OTP) *',
    forgotPhoneLabel: 'เบอร์โทรศัพท์ที่ลงทะเบียนไว้ *',
    forgotCalloutBefore: 'กรอกเบอร์โทรศัพท์ที่ลงทะเบียนไว้ แล้วกด ',
    forgotCalloutStrong: 'ส่งรหัส OTP',
    forgotCalloutAfter: ' เพื่อยืนยันตัวตนและตั้งรหัสผ่านใหม่ได้ทันที',
    sendOtpBtn: 'ส่งรหัส OTP',
    sendingOtpBtn: 'กำลังส่ง...',
    resendOtpBtn: (sec) => `ส่งใหม่ (${sec}วิ)`,
    otpLabel: 'รหัส OTP 6 หลัก *',
    otpPlaceholder: 'กรอกรหัส OTP 6 หลัก',
    otpPreviewTitle: 'รหัส OTP ของคุณ:',
    autoFillBtn: 'กรอกอัตโนมัติ',
    autoFillVerifyBtn: 'กรอก & ยืนยันทันที',
    verifyOtpBtn: 'ยืนยัน OTP',
    verifyingOtpBtn: 'กำลังตรวจ...',
    otpVerifiedBadge: 'ยืนยันเบอร์โทรศัพท์ด้วยรหัส OTP สำเร็จแล้ว',
    otpVerifiedMsg: 'ยืนยันรหัส OTP สำเร็จแล้ว',
    otpNotifRegTitle: '🔐 รหัส OTP ลงทะเบียน Mini Shop',
    otpNotifForgotTitle: '🔐 รหัส OTP เปลี่ยนรหัสผ่าน Mini Shop',
    otpNotifBody: (code) => `รหัสยืนยัน OTP ของคุณคือ: ${code}`,
    setPasswordLabel: 'ตั้งรหัสผ่าน *',
    setPasswordPlaceholder: 'อย่างน้อย 6 ตัวอักษร',
    confirmPasswordLabel: 'ยืนยันรหัสผ่านอีกครั้ง *',
    confirmPasswordPlaceholder: 'พิมพ์รหัสผ่านซ้ำอีกครั้ง',
    forgotNewPassLabel: 'ตั้งรหัสผ่านใหม่ *',
    forgotConfirmPassLabel: 'ยืนยันรหัสผ่านใหม่อีกครั้ง *',
    forgotConfirmPassPlaceholder: 'กรอกรหัสผ่านใหม่อีกครั้ง',
    confirmResetBtn: 'ยืนยันเปลี่ยนรหัสผ่านใหม่',
    resetSuccessMsg: 'เปลี่ยนรหัสผ่านใหม่สำเร็จแล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่',
    finishRegisterBtn: 'สร้างบัญชีสมาชิก',
    regOtpReminder:
      '* กรุณากด "ส่งรหัส OTP" และยืนยันรหัส 6 หลักให้สำเร็จก่อนกดลงทะเบียน',
    blockedTitle: 'บัญชีถูกระงับชั่วคราว',
    closeAria: 'ปิดหน้าต่าง',
    dismissAlertAria: 'ปิดการแจ้งเตือน',
    showPasswordAria: 'แสดงรหัสผ่าน',
    hidePasswordAria: 'ซ่อนรหัสผ่าน',
    errInvalidLogin: 'เบอร์โทรหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบหรือกด "ลืมรหัสผ่าน?"',
    errNameOrPhone: 'กรุณากรอกชื่อและเบอร์โทรให้ครบ (อย่างน้อย 8 หลัก)',
    errPhoneInvalid: 'กรุณากรอกเบอร์โทรให้ถูกต้อง (อย่างน้อย 8 หลัก)',
    errDuplicatePhone: 'เบอร์โทรนี้สมัครไว้แล้ว กดเข้าสู่ระบบได้เลย',
    errPasswordShort: 'ตั้งรหัสผ่านอย่างน้อย 6 ตัวอักษร',
    errPasswordMismatch: 'รหัสผ่านทั้ง 2 ช่องยังไม่ตรงกัน',
    errOtpRequired: 'กรุณากดขอรหัส OTP และยืนยันก่อนสมัคร',
    errOtpSendFirst: 'กรุณากด "ส่งรหัส OTP" ก่อน',
    errOtpSendFailed: 'ไม่สามารถส่งรหัส OTP ได้ กรุณาลองใหม่',
    errOtpInvalid: 'รหัส OTP ไม่ถูกต้อง',
    loadingText: 'กำลังดำเนินการ...',
  },
  en: {
    welcome: 'Welcome to Mini Shop',
    loginSubtitle: 'Enter your registered phone & password',
    registerSubtitle: 'Create an account with phone & SMS OTP',
    forgotSubtitle: 'Reset your password via SMS code',
    choiceHint:
      'Already have an account? Sign in now, or register with your phone — your cart and orders stay synced across devices.',
    loginExisting: 'Sign In (Existing Account)',
    registerNew: 'Create New Account',
    back: 'Back',
    backToLogin: 'Back to Sign In',
    phoneLabel: 'Phone Number *',
    passwordLabel: 'Password *',
    passwordPlaceholder: 'Enter your password',
    loginBtn: 'Sign In',
    forgotPasswordBtn: 'Forgot password?',
    forgotErrorLink: 'Forgot password? Tap here to reset via SMS OTP',
    noAccount: "Don't have an account?",
    registerLink: 'Sign Up',
    hasAccount: 'Already have an account?',
    loginLink: 'Sign In',
    avatarTitle: 'Profile Photo (optional)',
    changeAvatar: 'Change Photo',
    uploadAvatar: 'Choose Photo',
    fullNameLabel: 'Full Name *',
    fullNamePlaceholder: 'e.g. Khamla Vongsavanh',
    regPhoneLabel: 'Phone Number (for OTP) *',
    forgotPhoneLabel: 'Registered Phone Number *',
    forgotCalloutBefore: 'Enter your registered phone number and tap ',
    forgotCalloutStrong: 'Send OTP',
    forgotCalloutAfter: ' to verify your identity and set a new password.',
    sendOtpBtn: 'Send OTP',
    sendingOtpBtn: 'Sending...',
    resendOtpBtn: (sec) => `Resend (${sec}s)`,
    otpLabel: '6-Digit OTP Code *',
    otpPlaceholder: 'Enter 6-digit OTP code',
    otpPreviewTitle: 'Your OTP code:',
    autoFillBtn: 'Auto-fill',
    autoFillVerifyBtn: 'Fill & Verify',
    verifyOtpBtn: 'Verify OTP',
    verifyingOtpBtn: 'Checking...',
    otpVerifiedBadge: 'Phone number verified with OTP',
    otpVerifiedMsg: 'OTP verified successfully',
    otpNotifRegTitle: '🔐 Mini Shop Registration OTP',
    otpNotifForgotTitle: '🔐 Mini Shop Password Reset OTP',
    otpNotifBody: (code) => `Your OTP verification code is: ${code}`,
    setPasswordLabel: 'Set Password *',
    setPasswordPlaceholder: 'At least 6 characters',
    confirmPasswordLabel: 'Confirm Password *',
    confirmPasswordPlaceholder: 'Re-enter your password',
    forgotNewPassLabel: 'New Password *',
    forgotConfirmPassLabel: 'Confirm New Password *',
    forgotConfirmPassPlaceholder: 'Re-enter new password',
    confirmResetBtn: 'Confirm Password Reset',
    resetSuccessMsg: 'Password updated! Please sign in with your new password.',
    finishRegisterBtn: 'Create Member Account',
    regOtpReminder:
      '* Please tap "Send OTP" and verify the 6-digit code before registering.',
    blockedTitle: 'Account Temporarily Blocked',
    closeAria: 'Close modal',
    dismissAlertAria: 'Dismiss alert',
    showPasswordAria: 'Show password',
    hidePasswordAria: 'Hide password',
    errInvalidLogin: 'Incorrect phone or password. Check again or tap "Forgot password?".',
    errNameOrPhone: 'Please enter your name and a valid phone number (at least 8 digits).',
    errPhoneInvalid: 'Please enter a valid phone number (at least 8 digits).',
    errDuplicatePhone: 'This phone number is already registered. Please sign in.',
    errPasswordShort: 'Password must be at least 6 characters.',
    errPasswordMismatch: 'Both password fields must match.',
    errOtpRequired: 'Please request and verify an OTP code before registering.',
    errOtpSendFirst: 'Please tap "Send OTP" first.',
    errOtpSendFailed: 'Unable to send OTP code. Please try again.',
    errOtpInvalid: 'Invalid OTP code.',
    loadingText: 'Processing...',
  },
  zh: {
    welcome: '欢迎来到 Mini Shop',
    loginSubtitle: '输入已注册的手机号和密码',
    registerSubtitle: '使用手机号和短信 OTP 注册新账户',
    forgotSubtitle: '通过短信验证码重置密码',
    choiceHint: '已有账户可直接登录，或使用手机号注册 — 购物车与订单将在所有设备自动同步。',
    loginExisting: '登录（已有账户）',
    registerNew: '注册新会员',
    back: '返回',
    backToLogin: '返回登录页面',
    phoneLabel: '手机号码 *',
    passwordLabel: '密码 *',
    passwordPlaceholder: '请输入您的密码',
    loginBtn: '登录',
    forgotPasswordBtn: '忘记密码？',
    forgotErrorLink: '忘记密码？点击此处通过短信 OTP 重置密码',
    noAccount: '还没有账户？',
    registerLink: '立即注册',
    hasAccount: '已有账户？',
    loginLink: '登录',
    avatarTitle: '头像（可稍后上传）',
    changeAvatar: '更换头像',
    uploadAvatar: '选择头像',
    fullNameLabel: '姓名 *',
    fullNamePlaceholder: '例如：张三',
    regPhoneLabel: '手机号码（接收 OTP）*',
    forgotPhoneLabel: '已注册的手机号码 *',
    forgotCalloutBefore: '输入您注册的手机号，然后点击 ',
    forgotCalloutStrong: '发送 OTP',
    forgotCalloutAfter: ' 即可验证身份并立即设置新密码。',
    sendOtpBtn: '发送 OTP',
    sendingOtpBtn: '发送中...',
    resendOtpBtn: (sec) => `重新发送 (${sec}秒)`,
    otpLabel: '6 位 OTP 验证码 *',
    otpPlaceholder: '请输入 6 位 OTP 验证码',
    otpPreviewTitle: '您的 OTP 验证码：',
    autoFillBtn: '自动填入',
    autoFillVerifyBtn: '填入并验证',
    verifyOtpBtn: '验证 OTP',
    verifyingOtpBtn: '验证中...',
    otpVerifiedBadge: '已通过 OTP 完成手机号验证',
    otpVerifiedMsg: 'OTP 验证成功',
    otpNotifRegTitle: '🔐 Mini Shop 注册 OTP 验证码',
    otpNotifForgotTitle: '🔐 Mini Shop 重置密码 OTP 验证码',
    otpNotifBody: (code) => `您的 OTP 验证码为：${code}`,
    setPasswordLabel: '设置密码 *',
    setPasswordPlaceholder: '至少 6 个字符',
    confirmPasswordLabel: '再次确认密码 *',
    confirmPasswordPlaceholder: '请再次输入密码',
    forgotNewPassLabel: '设置新密码 *',
    forgotConfirmPassLabel: '再次确认新密码 *',
    forgotConfirmPassPlaceholder: '请再次输入新密码',
    confirmResetBtn: '确认修改新密码',
    resetSuccessMsg: '密码已修改成功，请使用新密码登录。',
    finishRegisterBtn: '创建会员账户',
    regOtpReminder: '* 请先点击“发送 OTP”并完成 6 位验证码验证后再注册。',
    blockedTitle: '账户已被暂时停用',
    closeAria: '关闭窗口',
    dismissAlertAria: '关闭提醒',
    showPasswordAria: '显示密码',
    hidePasswordAria: '隐藏密码',
    errInvalidLogin: '手机号或密码错误，请重试或点击“忘记密码？”。',
    errNameOrPhone: '请填写完整的姓名和手机号（至少 8 位数字）。',
    errPhoneInvalid: '请输入有效的手机号码（至少 8 位数字）。',
    errDuplicatePhone: '该手机号已注册，请直接登录。',
    errPasswordShort: '密码长度至少为 6 个字符。',
    errPasswordMismatch: '两次输入的密码不一致。',
    errOtpRequired: '请先获取并验证 OTP 验证码后再注册。',
    errOtpSendFirst: '请先点击“发送 OTP”。',
    errOtpSendFailed: '无法发送 OTP 验证码，请重试。',
    errOtpInvalid: 'OTP 验证码无效。',
    loadingText: '处理中...',
  },
};

export const AuthGateModal: React.FC<AuthGateModalProps> = ({
  open,
  initialMode = 'choice',
  language = 'lo',
  onChangeLanguage,
  registeredCustomers,
  onLoginWithCredentials,
  onCompleteRegistration,
  getKnownRegisteredPhoneProfile,
  onForgotPasswordResetSuccess,
  blockedNotice,
  onClearBlockedNotice,
  onClose,
}) => {
  const c = AUTH_COPY_BY_LANG[language] || AUTH_COPY_BY_LANG.lo;
  const [mode, setMode] = useState<'choice' | 'login' | 'register' | 'forgot'>(initialMode);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Login State (Phone + Password)
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginSuccessNotice, setLoginSuccessNotice] = useState<string | null>(null);

  // Registration State (Name + Phone + SMS OTP + Password + Confirm Password)
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAvatarUrl, setRegAvatarUrl] = useState<string>('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  // Registration SMS OTP State
  const [regOtpSending, setRegOtpSending] = useState(false);
  const [regOtpVerifying, setRegOtpVerifying] = useState(false);
  const [regOtpChallengeToken, setRegOtpChallengeToken] = useState('');
  const [regOtpCode, setRegOtpCode] = useState('');
  const [regOtpVerified, setRegOtpVerified] = useState(false);
  const [regOtpVerifiedPhone, setRegOtpVerifiedPhone] = useState('');
  const [regOtpCountdown, setRegOtpCountdown] = useState(0);
  const [regOtpNotice, setRegOtpNotice] = useState<string | null>(null);
  const [regOtpPreviewCode, setRegOtpPreviewCode] = useState<string | null>(null);
  const [regOtpPreviewSms, setRegOtpPreviewSms] = useState<string | null>(null);

  // Forgot Password via SMS OTP State
  const [forgotPhone, setForgotPhone] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotNewPassword, setShowForgotNewPassword] = useState(false);
  const [showForgotConfirmPassword, setShowForgotConfirmPassword] = useState(false);
  const [forgotOtpSending, setForgotOtpSending] = useState(false);
  const [forgotOtpChallengeToken, setForgotOtpChallengeToken] = useState('');
  const [forgotOtpCode, setForgotOtpCode] = useState('');
  const [forgotOtpCountdown, setForgotOtpCountdown] = useState(0);
  const [forgotOtpNotice, setForgotOtpNotice] = useState<string | null>(null);
  const [forgotOtpPreviewCode, setForgotOtpPreviewCode] = useState<string | null>(null);
  const [forgotOtpPreviewSms, setForgotOtpPreviewSms] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);

  const resetRegOtpState = () => {
    setRegOtpChallengeToken('');
    setRegOtpCode('');
    setRegOtpVerified(false);
    setRegOtpVerifiedPhone('');
    setRegOtpCountdown(0);
    setRegOtpNotice(null);
    setRegOtpPreviewCode(null);
    setRegOtpPreviewSms(null);
  };

  const resetForgotState = (prefillPhone = '') => {
    setForgotPhone(prefillPhone);
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setShowForgotNewPassword(false);
    setShowForgotConfirmPassword(false);
    setForgotOtpChallengeToken('');
    setForgotOtpCode('');
    setForgotOtpCountdown(0);
    setForgotOtpNotice(null);
    setForgotOtpPreviewCode(null);
    setForgotOtpPreviewSms(null);
    setForgotError(null);
  };

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setLoginPhone('');
      setLoginPassword('');
      setShowLoginPassword(false);
      setShowRegPassword(false);
      setShowRegConfirmPassword(false);
      setLoginError(null);
      setLoginSuccessNotice(null);
      setRegError(null);
      resetRegOtpState();
      resetForgotState('');
      setIsSubmitting(false);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (regOtpCountdown <= 0) return;
    const t = window.setInterval(() => {
      setRegOtpCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [regOtpCountdown]);

  useEffect(() => {
    if (forgotOtpCountdown <= 0) return;
    const t = window.setInterval(() => {
      setForgotOtpCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [forgotOtpCountdown]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  const findLocalProfileForPhone = (
    rawPhone: string
  ): Partial<CustomerProfile> | null => {
    const cleanPhone = normalizePhoneForAuth(rawPhone);
    if (getKnownRegisteredPhoneProfile) {
      const found = getKnownRegisteredPhoneProfile(cleanPhone);
      if (found) return found;
    }
    const cleanDigits = cleanPhone.replace(/\D/g, '');
    const matched = registeredCustomers.find((item) => {
      const itemDigits = normalizePhoneForAuth(item.phone).replace(/\D/g, '');
      return (
        itemDigits === cleanDigits ||
        (itemDigits.length >= 8 &&
          cleanDigits.length >= 8 &&
          itemDigits.slice(-8) === cleanDigits.slice(-8))
      );
    });
    return matched || null;
  };

  // --- Item 4: Send SMS OTP for Registration ---
  const handleSendRegisterOtp = async () => {
    if (regOtpSending || regOtpCountdown > 0) return;
    setRegError(null);
    setRegOtpNotice(null);
    const cleanPhone = normalizePhoneForAuth(regPhone);
    if (cleanPhone.replace(/\D/g, '').length < 8) {
      setRegError(c.errPhoneInvalid);
      return;
    }
    setRegOtpSending(true);
    try {
      const result = await sendSmsOtpOnServer({
        phone: cleanPhone,
        purpose: 'register',
      });
      setRegOtpChallengeToken(result.challengeToken);
      setRegOtpVerified(false);
      setRegOtpVerifiedPhone('');
      setRegOtpCode('');
      setRegOtpCountdown(60);
      setRegOtpNotice(result.message);
      setRegOtpPreviewCode(result.previewOtpCode || null);
      setRegOtpPreviewSms(result.previewSmsText || null);
      if (result.previewOtpCode) {
        playIphoneNotificationSound(true);
        void showLocalDeviceNotification({
          title: c.otpNotifRegTitle,
          body:
            result.previewSmsText ||
            c.otpNotifBody(result.previewOtpCode),
          url: '/',
          tag: `otp-register-${cleanPhone}`,
        });
      }
    } catch (err) {
      setRegError(
        err instanceof Error ? err.message : c.errOtpSendFailed
      );
    } finally {
      setRegOtpSending(false);
    }
  };

  // --- Item 4: Verify SMS OTP for Registration ---
  const handleVerifyRegisterOtp = async (overrideCode?: string) => {
    if (regOtpVerifying) return;
    setRegError(null);
    const cleanPhone = normalizePhoneForAuth(regPhone);
    if (!regOtpChallengeToken) {
      setRegError(c.errOtpSendFirst);
      return;
    }
    const cleanCode = (overrideCode ?? regOtpCode).replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setRegError(c.errOtpInvalid);
      return;
    }
    setRegOtpVerifying(true);
    try {
      const res = await verifySmsOtpOnServer({
        phone: cleanPhone,
        code: cleanCode,
        challengeToken: regOtpChallengeToken,
        purpose: 'register',
      });
      setRegOtpVerified(true);
      setRegOtpVerifiedPhone(cleanPhone);
      setRegOtpNotice(res.message || c.otpVerifiedMsg);
    } catch (err) {
      setRegOtpVerified(false);
      setRegError(err instanceof Error ? err.message : c.errOtpInvalid);
    } finally {
      setRegOtpVerifying(false);
    }
  };

  const handleFinishRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setRegError(null);

    const cleanPhone = normalizePhoneForAuth(regPhone);
    const digits = cleanPhone.replace(/\D/g, '');
    if (!regName.trim() || digits.length < 8) {
      setRegError(c.errNameOrPhone);
      return;
    }

    let otpOk = regOtpVerified && regOtpVerifiedPhone === cleanPhone;
    if (!otpOk && regOtpChallengeToken && regOtpCode.replace(/\D/g, '').length === 6) {
      try {
        await verifySmsOtpOnServer({
          phone: cleanPhone,
          code: regOtpCode.replace(/\D/g, ''),
          challengeToken: regOtpChallengeToken,
          purpose: 'register',
        });
        setRegOtpVerified(true);
        setRegOtpVerifiedPhone(cleanPhone);
        otpOk = true;
      } catch (err) {
        setRegError(err instanceof Error ? err.message : c.errOtpInvalid);
        return;
      }
    }

    if (!otpOk) {
      setRegError(c.errOtpRequired);
      return;
    }

    const cleanPass = regPassword.trim();
    const cleanConfirm = regConfirmPassword.trim();
    if (cleanPass.length < 6) {
      setRegError(c.errPasswordShort);
      return;
    }
    if (cleanPass !== cleanConfirm) {
      setRegError(c.errPasswordMismatch);
      return;
    }

    setIsSubmitting(true);
    try {
      await onCompleteRegistration({
        fullName: regName.trim(),
        phone: cleanPhone,
        password: cleanPass,
        avatarUrl: regAvatarUrl || undefined,
      });

      setRegName('');
      setRegPhone('');
      setRegAvatarUrl('');
      setRegPassword('');
      setRegConfirmPassword('');
      resetRegOtpState();
    } catch (err) {
      setRegError(err instanceof Error ? err.message : c.errDuplicatePhone);
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- Item 5: Send SMS OTP for Forgot Password ---
  const handleSendForgotOtp = async () => {
    if (forgotOtpSending || forgotOtpCountdown > 0) return;
    setForgotError(null);
    setForgotOtpNotice(null);
    const cleanPhone = normalizePhoneForAuth(forgotPhone);
    if (cleanPhone.replace(/\D/g, '').length < 8) {
      setForgotError(c.errPhoneInvalid);
      return;
    }
    const localKnown = findLocalProfileForPhone(cleanPhone);
    setForgotOtpSending(true);
    try {
      const result = await sendSmsOtpOnServer({
        phone: cleanPhone,
        purpose: 'forgot_password',
        clientKnownRegistered: Boolean(localKnown),
      });
      setForgotOtpChallengeToken(result.challengeToken);
      setForgotOtpCode('');
      setForgotOtpCountdown(60);
      setForgotOtpNotice(result.message);
      setForgotOtpPreviewCode(result.previewOtpCode || null);
      setForgotOtpPreviewSms(result.previewSmsText || null);
      if (result.previewOtpCode) {
        playIphoneNotificationSound(true);
        void showLocalDeviceNotification({
          title: c.otpNotifForgotTitle,
          body:
            result.previewSmsText ||
            c.otpNotifBody(result.previewOtpCode),
          url: '/',
          tag: `otp-forgot-${cleanPhone}`,
        });
      }
    } catch (err) {
      setForgotError(
        err instanceof Error ? err.message : c.errOtpSendFailed
      );
    } finally {
      setForgotOtpSending(false);
    }
  };

  // --- Item 5: Confirm Forgot Password with OTP + New Password ---
  const handleConfirmForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setForgotError(null);

    const cleanPhone = normalizePhoneForAuth(forgotPhone);
    if (cleanPhone.replace(/\D/g, '').length < 8) {
      setForgotError(c.errPhoneInvalid);
      return;
    }
    if (!forgotOtpChallengeToken) {
      setForgotError(c.errOtpSendFirst);
      return;
    }
    const cleanCode = forgotOtpCode.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setForgotError(c.errOtpInvalid);
      return;
    }
    const cleanNewPass = forgotNewPassword.trim();
    const cleanConfirmPass = forgotConfirmPassword.trim();
    if (cleanNewPass.length < 6) {
      setForgotError(c.errPasswordShort);
      return;
    }
    if (cleanNewPass !== cleanConfirmPass) {
      setForgotError(c.errPasswordMismatch);
      return;
    }

    const localKnown = findLocalProfileForPhone(cleanPhone);
    setIsSubmitting(true);
    try {
      const res = await confirmForgotPasswordOnServer({
        phone: cleanPhone,
        code: cleanCode,
        challengeToken: forgotOtpChallengeToken,
        newPassword: cleanNewPass,
        localFallbackProfile: localKnown,
      });
      onForgotPasswordResetSuccess?.(res.profile, cleanNewPass);
      setLoginPhone(cleanPhone);
      setLoginPassword('');
      setLoginError(null);
      setLoginSuccessNotice(
        res.message ||
          c.resetSuccessMsg
      );
      resetForgotState('');
      setMode('login');
    } catch (err) {
      setForgotError(err instanceof Error ? err.message : c.errOtpInvalid);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const minSide = Math.min(img.width, img.height);
        const sx = Math.floor((img.width - minSide) / 2);
        const sy = Math.floor((img.height - minSide) / 2);
        const canvas = document.createElement('canvas');
        canvas.width = 600;
        canvas.height = 600;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 600, 600);
          setRegAvatarUrl(canvas.toDataURL('image/jpeg', 0.88));
        }
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setLoginError(null);
    setLoginSuccessNotice(null);
    const cleanPhone = normalizePhoneForAuth(loginPhone);

    if (!onLoginWithCredentials) {
      setLoginError(c.errInvalidLogin);
      return;
    }
    setIsSubmitting(true);
    try {
      await onLoginWithCredentials(cleanPhone, loginPassword);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : c.errInvalidLogin);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isRegOtpValidForCurrentPhone =
    regOtpVerified && regOtpVerifiedPhone === normalizePhoneForAuth(regPhone);

  const handleBackFromLogin = () => {
    setLoginError(null);
    if (initialMode === 'choice') {
      setMode('choice');
    } else {
      onClose();
    }
  };

  const handleBackFromRegister = () => {
    setRegError(null);
    if (initialMode === 'login') {
      setMode('login');
    } else if (initialMode === 'choice') {
      setMode('choice');
    } else {
      onClose();
    }
  };

  const inputBaseClass =
    'w-full py-2.5 sm:py-3 text-sm bg-white text-[#0F172A] placeholder:text-[#64748B]/75 border border-[#E2E8F0] rounded-xl focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/15 transition-colors ms-auth-input';

  return (
    <div
      data-customer-auth-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 backdrop-blur-xs p-3.5 sm:p-6 overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label="Mini Shop Auth"
    >
      {/* Zero-cost GPU radial-gradient ambient glows (replaces heavy blur-3xl) */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none overflow-hidden"
        style={{ contain: 'strict' }}
      >
        <div
          className="ms-gate-ambient-a absolute -top-24 -left-24 w-[22rem] h-[22rem] sm:w-[28rem] sm:h-[28rem] rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(125,211,252,0.28) 0%, rgba(125,211,252,0.08) 45%, rgba(125,211,252,0) 72%)',
          }}
        />
        <div
          className="ms-gate-ambient-b absolute -bottom-24 -right-24 w-[24rem] h-[24rem] sm:w-[30rem] sm:h-[30rem] rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(2,132,199,0.22) 0%, rgba(14,165,233,0.08) 45%, rgba(2,132,199,0) 72%)',
          }}
        />
      </div>

      {/* Unified Responsive Auth Card: Mobile (max-w-md) -> iPad (540px) -> Desktop (560px) */}
      <div className="relative z-10 w-full max-w-md sm:max-w-lg md:max-w-[540px] lg:max-w-[560px] bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl shadow-2xl overflow-visible max-h-[calc(100dvh-1.75rem)] sm:max-h-[92dvh] flex flex-col my-auto ms-gate-fade-up ms-auth-card">
        {/* Card Header */}
        <div className="relative z-20 px-4 sm:px-6 lg:px-7 py-4 sm:py-[18px] bg-[#F0F7FF]/80 border-b border-[#E2E8F0] rounded-t-2xl sm:rounded-t-3xl flex items-center justify-between gap-2 sm:gap-3 shrink-0 ms-auth-header">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={STORE_LOGO_URL}
              alt="Mini Shop"
              referrerPolicy="no-referrer"
              className="w-10 h-10 sm:w-11 sm:h-11 object-contain bg-transparent shrink-0"
            />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-xl font-bold text-[#0F172A] leading-tight truncate ms-auth-title">
                Mini Shop
              </h2>
              <p className="text-xs font-medium text-[#0284C7] mt-0.5 truncate ms-auth-subtitle">
                {mode === 'choice'
                  ? c.welcome
                  : mode === 'login'
                  ? c.loginSubtitle
                  : mode === 'forgot'
                  ? c.forgotSubtitle
                  : c.registerSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onChangeLanguage && (
              <CustomerLanguageDropdown
                language={language}
                onChangeLanguage={onChangeLanguage}
                compact
              />
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-[#E6F2FF] transition-colors cursor-pointer shrink-0 ms-auth-close"
              aria-label={c.closeAria}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 lg:p-7 flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y rounded-b-2xl sm:rounded-b-3xl">
          {blockedNotice && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-2xl bg-[#FFDAD6]/75 border border-[#BA1A1A]/40 text-[#93000A] flex items-start gap-2.5 shadow-xs ms-auth-error-box"
            >
              <div className="w-8 h-8 rounded-xl bg-[#BA1A1A] text-white flex items-center justify-center shrink-0 mt-0.5">
                <Lock className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-xs font-extrabold">{c.blockedTitle}</p>
                <p className="text-xs font-semibold leading-relaxed">{blockedNotice}</p>
              </div>
              {onClearBlockedNotice && (
                <button
                  type="button"
                  onClick={onClearBlockedNotice}
                  aria-label={c.dismissAlertAria}
                  className="p-1 text-[#BA1A1A] hover:opacity-80 rounded-lg cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {mode === 'choice' && (
            <div key="choice" className="space-y-4 ms-auth-panel-in">
              <p className="text-sm text-[#475569] text-center leading-relaxed ms-auth-muted">
                {c.choiceHint}
              </p>

              <div className="grid grid-cols-1 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setLoginError(null);
                    setMode('login');
                  }}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 text-sm font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl shadow-[0_8px_22px_-6px_rgba(2,132,199,0.45)] transition-all active:scale-[0.99] cursor-pointer ms-gate-sheen ms-auth-primary-btn"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{c.loginExisting}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setRegError(null);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 text-sm font-semibold text-[#0284C7] bg-[#F0F7FF] hover:bg-[#E6F2FF] border border-[#E2E8F0] rounded-xl transition-colors cursor-pointer ms-auth-secondary-btn"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{c.registerNew}</span>
                </button>
              </div>
            </div>
          )}

          {mode === 'login' && (
            <form
              key="login"
              onSubmit={handleLoginSubmit}
              className="space-y-4 ms-auth-panel-in"
            >
              <button
                type="button"
                onClick={handleBackFromLogin}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0284C7] hover:text-[#0284C7] transition-colors cursor-pointer ms-auth-link"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{c.back}</span>
              </button>

              {loginSuccessNotice && (
                <div className="flex items-start gap-2 text-xs font-semibold text-[#065F46] bg-[#D1FAE5]/75 border border-[#10B981]/35 rounded-xl px-3.5 py-2.5 ms-auth-success-box">
                  <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                  <span>{loginSuccessNotice}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                  {c.phoneLabel}
                </label>
                <div className="relative">
                  <Smartphone className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(e.target.value)}
                    placeholder="020xxxxxxxx"
                    className={`${inputBaseClass} pl-10 pr-3.5 font-mono-tabular`}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-semibold text-[#0F172A] ms-auth-label">
                    {c.passwordLabel}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      resetForgotState(loginPhone);
                      setMode('forgot');
                    }}
                    className="text-xs font-semibold text-[#0284C7] hover:text-[#0284C7] hover:underline cursor-pointer ms-auth-link"
                  >
                    {c.forgotPasswordBtn}
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder={c.passwordPlaceholder}
                    className={`${inputBaseClass} pl-10 pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    aria-label={showLoginPassword ? c.hidePasswordAria : c.showPasswordAria}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#64748B] hover:text-[#0284C7] transition-colors cursor-pointer ms-auth-eye-btn"
                  >
                    {showLoginPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {loginError && loginError !== blockedNotice && (
                <div className="text-xs text-[#93000A] bg-[#FFDAD6]/65 border border-[#BA1A1A]/35 rounded-xl px-3.5 py-2.5 space-y-1.5 ms-auth-error-box">
                  <p className="font-semibold leading-relaxed">{loginError}</p>
                  {!loginError.includes('ບລັອກ') && (
                    <button
                      type="button"
                      onClick={() => {
                        resetForgotState(loginPhone);
                        setMode('forgot');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0284C7] hover:underline cursor-pointer ms-auth-link"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{c.forgotErrorLink}</span>
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-3.5 text-sm font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl shadow-[0_8px_22px_-6px_rgba(2,132,199,0.45)] transition-all active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer ms-gate-sheen ms-auth-primary-btn"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>{isSubmitting ? c.loadingText : c.loginBtn}</span>
              </button>

              <p className="text-xs text-center text-[#475569] pt-1 ms-auth-muted">
                {c.noAccount}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setRegError(null);
                  }}
                  className="text-[#0284C7] font-bold hover:underline cursor-pointer ms-auth-link"
                >
                  {c.registerLink}
                </button>
              </p>
            </form>
          )}

          {mode === 'forgot' && (
            <form
              key="forgot"
              onSubmit={handleConfirmForgotPassword}
              className="space-y-4 ms-auth-panel-in"
            >
              <button
                type="button"
                onClick={() => {
                  setForgotError(null);
                  setMode('login');
                }}
                className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold text-[#0284C7] hover:text-[#0284C7] transition-colors cursor-pointer ms-auth-link"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{c.backToLogin}</span>
              </button>

              <div className="p-3 sm:p-3.5 rounded-2xl bg-[#F0F7FF] border border-[#E2E8F0] flex items-start gap-2.5 ms-auth-surface-box">
                <KeyRound className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#0284C7] shrink-0 mt-0.5 ms-auth-link" />
                <p className="text-xs sm:text-[13px] text-[#475569] leading-relaxed ms-auth-muted">
                  {c.forgotCalloutBefore}
                  <strong className="text-[#0F172A] font-semibold ms-auth-title">
                    {c.forgotCalloutStrong}
                  </strong>
                  {c.forgotCalloutAfter}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                  {c.forgotPhoneLabel}
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Smartphone className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                    <input
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      value={forgotPhone}
                      onChange={(e) => {
                        setForgotPhone(e.target.value);
                        setForgotOtpChallengeToken('');
                        setForgotOtpCode('');
                        setForgotOtpNotice(null);
                        setForgotOtpPreviewCode(null);
                        setForgotOtpPreviewSms(null);
                        setForgotError(null);
                      }}
                      placeholder="020xxxxxxxx"
                      className={`${inputBaseClass} pl-10 pr-3 font-mono-tabular`}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={forgotOtpSending || forgotOtpCountdown > 0}
                    onClick={() => void handleSendForgotOtp()}
                    className="px-3.5 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-[13px] font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] disabled:bg-[#CBD5E1] disabled:text-[#475569] disabled:shadow-none disabled:hover:translate-y-0 rounded-xl shrink-0 shadow-[0_6px_16px_-6px_rgba(2,132,199,0.42)] hover:-translate-y-0.5 active:translate-y-0 transition-transform duration-150 ease-out cursor-pointer disabled:cursor-not-allowed ms-auth-forgot-otp-btn"
                  >
                    {forgotOtpSending
                      ? c.sendingOtpBtn
                      : forgotOtpCountdown > 0
                      ? c.resendOtpBtn(forgotOtpCountdown)
                      : c.sendOtpBtn}
                  </button>
                </div>
              </div>

              {forgotOtpNotice && (
                <div className="p-3 rounded-xl bg-[#D1FAE5]/65 border border-[#10B981]/35 text-xs text-[#065F46] space-y-2 ms-auth-success-box">
                  <p className="font-semibold flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                    <span>{forgotOtpNotice}</span>
                  </p>
                  {forgotOtpPreviewCode && (
                    <div className="p-2.5 rounded-lg bg-white border border-[#10B981]/30 text-[11px] text-[#0F172A] space-y-1.5 ms-auth-otp-preview-card">
                      {forgotOtpPreviewSms && <p>{forgotOtpPreviewSms}</p>}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold text-[#065F46] ms-auth-subtitle">
                          {c.otpPreviewTitle}{' '}
                          <span className="font-mono-tabular text-sm tracking-widest bg-[#D1FAE5] text-[#065F46] px-2 py-0.5 rounded-md">
                            {forgotOtpPreviewCode}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() => setForgotOtpCode(forgotOtpPreviewCode)}
                          className="px-2.5 py-1 rounded-lg bg-[#10B981] hover:bg-[#059669] text-white text-[11px] font-bold cursor-pointer"
                        >
                          {c.autoFillBtn}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                  {c.otpLabel}
                </label>
                <div className="relative">
                  <ShieldCheck className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={forgotOtpCode}
                    onChange={(e) =>
                      setForgotOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder={c.otpPlaceholder}
                    className={`${inputBaseClass} pl-10 pr-3.5 font-mono-tabular tracking-widest`}
                  />
                </div>
              </div>

              {/* Password pair: stacked on Mobile, side-by-side 2-col on iPad & Desktop */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                    {c.forgotNewPassLabel}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                    <input
                      type={showForgotNewPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={forgotNewPassword}
                      onChange={(e) => setForgotNewPassword(e.target.value)}
                      placeholder={c.setPasswordPlaceholder}
                      className={`${inputBaseClass} pl-10 pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowForgotNewPassword((prev) => !prev)}
                      aria-label={showForgotNewPassword ? c.hidePasswordAria : c.showPasswordAria}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#64748B] hover:text-[#0284C7] transition-colors cursor-pointer ms-auth-eye-btn"
                    >
                      {showForgotNewPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                    {c.forgotConfirmPassLabel}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                    <input
                      type={showForgotConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={forgotConfirmPassword}
                      onChange={(e) => setForgotConfirmPassword(e.target.value)}
                      placeholder={c.forgotConfirmPassPlaceholder}
                      className={`${inputBaseClass} pl-10 pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowForgotConfirmPassword((prev) => !prev)}
                      aria-label={
                        showForgotConfirmPassword ? c.hidePasswordAria : c.showPasswordAria
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#64748B] hover:text-[#0284C7] transition-colors cursor-pointer ms-auth-eye-btn"
                    >
                      {showForgotConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {forgotError && (
                <p className="text-xs font-semibold text-[#93000A] bg-[#FFDAD6]/65 border border-[#BA1A1A]/35 rounded-xl px-3.5 py-2.5 ms-auth-error-box">
                  {forgotError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-3.5 text-sm font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl shadow-[0_8px_22px_-6px_rgba(2,132,199,0.45)] hover:-translate-y-0.5 active:translate-y-0 transition-transform duration-150 ease-out disabled:opacity-60 disabled:hover:translate-y-0 disabled:cursor-not-allowed cursor-pointer ms-gate-sheen ms-auth-primary-btn"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <KeyRound className="w-4 h-4" />
                )}
                <span>
                  {isSubmitting ? c.loadingText : c.confirmResetBtn}
                </span>
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form
              key="register"
              onSubmit={handleFinishRegister}
              className="space-y-4 ms-auth-panel-in"
            >
              <button
                type="button"
                onClick={handleBackFromRegister}
                className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold text-[#0284C7] hover:text-[#0284C7] transition-colors cursor-pointer ms-auth-link"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{c.back}</span>
              </button>

              {/* Optional Square Profile Photo Upload */}
              <div className="flex items-center gap-4 p-3.5 sm:p-4 rounded-2xl bg-[#F0F7FF] border border-[#E2E8F0] ms-auth-surface-box">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleRegAvatarChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="w-16 h-16 aspect-square rounded-2xl overflow-hidden bg-white border-2 border-dashed border-[#0284C7] hover:border-[#0369A1] flex items-center justify-center text-[#0284C7] shrink-0 transition-colors cursor-pointer ms-auth-avatar-slot"
                >
                  {regAvatarUrl ? (
                    <img
                      src={regAvatarUrl}
                      alt="Avatar preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-6 h-6" />
                  )}
                </button>
                <div className="min-w-0 space-y-1.5">
                  <p className="text-xs font-semibold text-[#0F172A] ms-auth-label">
                    {c.avatarTitle}
                  </p>
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0284C7] bg-[#E6F2FF] hover:bg-[#D5EAFF] border border-[#CBD5E1]/70 rounded-xl transition-colors cursor-pointer ms-auth-chip-btn"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{regAvatarUrl ? c.changeAvatar : c.uploadAvatar}</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                  {c.fullNameLabel}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder={c.fullNamePlaceholder}
                    className={`${inputBaseClass} pl-10 pr-3.5`}
                  />
                </div>
              </div>

              {/* Phone + SMS OTP Verification Step */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-[#F0F7FF]/80 border border-[#E2E8F0] space-y-3 ms-auth-surface-box">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                    {c.regPhoneLabel}
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Smartphone className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                      <input
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        required
                        value={regPhone}
                        onChange={(e) => {
                          setRegPhone(e.target.value);
                          if (
                            regOtpVerified ||
                            regOtpChallengeToken ||
                            regOtpNotice
                          ) {
                            resetRegOtpState();
                          }
                        }}
                        placeholder="020xxxxxxxx"
                        className={`${inputBaseClass} pl-10 pr-3 font-mono-tabular`}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={regOtpSending || regOtpCountdown > 0}
                      onClick={() => void handleSendRegisterOtp()}
                      className="px-3.5 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-[13px] font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] disabled:bg-[#CBD5E1] disabled:text-[#475569] disabled:shadow-none disabled:hover:translate-y-0 rounded-xl shrink-0 shadow-[0_6px_16px_-6px_rgba(2,132,199,0.42)] hover:-translate-y-0.5 active:translate-y-0 transition-transform duration-150 ease-out cursor-pointer disabled:cursor-not-allowed ms-auth-otp-btn"
                    >
                      {regOtpSending
                        ? c.sendingOtpBtn
                        : regOtpCountdown > 0
                        ? c.resendOtpBtn(regOtpCountdown)
                        : c.sendOtpBtn}
                    </button>
                  </div>
                </div>

                {regOtpNotice && !isRegOtpValidForCurrentPhone && (
                  <div className="p-2.5 rounded-xl bg-[#E6F2FF] border border-[#7DD3FC]/60 text-xs text-[#0C4A6E] space-y-1.5 ms-auth-surface-box">
                    <p className="font-semibold flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-[#0284C7] shrink-0 ms-auth-link" />
                      <span>{regOtpNotice}</span>
                    </p>
                    {regOtpPreviewCode && (
                      <div className="p-2.5 rounded-lg bg-white border border-[#E2E8F0] text-[11px] text-[#0F172A] space-y-1.5 ms-auth-otp-preview-card">
                        {regOtpPreviewSms && <p>{regOtpPreviewSms}</p>}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-bold text-[#0284C7] ms-auth-subtitle">
                            {c.otpPreviewTitle}{' '}
                            <span className="font-mono-tabular text-sm tracking-widest bg-[#E6F2FF] text-[#0284C7] px-2 py-0.5 rounded-md">
                              {regOtpPreviewCode}
                            </span>
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setRegOtpCode(regOtpPreviewCode);
                              void handleVerifyRegisterOtp(regOtpPreviewCode);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-bold cursor-pointer"
                          >
                            {c.autoFillVerifyBtn}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {regOtpChallengeToken && !isRegOtpValidForCurrentPhone && (
                  <div className="flex gap-2">
                    <div className="relative flex-1 min-w-0">
                      <ShieldCheck className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={regOtpCode}
                        onChange={(e) =>
                          setRegOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        placeholder={c.otpPlaceholder}
                        className={`${inputBaseClass} border-[#0284C7]/70 pl-10 pr-3 font-mono-tabular tracking-widest`}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={regOtpVerifying || regOtpCode.length !== 6}
                      onClick={() => void handleVerifyRegisterOtp()}
                      className="px-3.5 py-2 text-xs font-bold text-white bg-[#10B981] hover:bg-[#059669] disabled:bg-[#CBD5E1] disabled:text-[#475569] rounded-xl shrink-0 transition-colors cursor-pointer"
                    >
                      {regOtpVerifying ? c.verifyingOtpBtn : c.verifyOtpBtn}
                    </button>
                  </div>
                )}

                {isRegOtpValidForCurrentPhone && (
                  <div className="flex items-center gap-2 text-xs font-bold text-[#065F46] bg-[#D1FAE5]/80 border border-[#10B981]/35 rounded-xl px-3 py-2 ms-auth-success-box">
                    <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                    <span>{c.otpVerifiedBadge}</span>
                  </div>
                )}
              </div>

              {/* Password pair: full-width stacked matching Stitch Desktop + Mobile/iPad */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                    {c.setPasswordLabel}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder={c.setPasswordPlaceholder}
                      className={`${inputBaseClass} pl-10 pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword((prev) => !prev)}
                      aria-label={showRegPassword ? c.hidePasswordAria : c.showPasswordAria}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#64748B] hover:text-[#0284C7] transition-colors cursor-pointer ms-auth-eye-btn"
                    >
                      {showRegPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5 ms-auth-label">
                    {c.confirmPasswordLabel}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ms-auth-input-icon" />
                    <input
                      type={showRegConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder={c.confirmPasswordPlaceholder}
                      className={`${inputBaseClass} pl-10 pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegConfirmPassword((prev) => !prev)}
                      aria-label={
                        showRegConfirmPassword ? c.hidePasswordAria : c.showPasswordAria
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#64748B] hover:text-[#0284C7] transition-colors cursor-pointer ms-auth-eye-btn"
                    >
                      {showRegConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {regError && regError !== blockedNotice && (
                <p className="text-xs font-semibold text-[#93000A] bg-[#FFDAD6]/65 border border-[#BA1A1A]/35 rounded-xl px-3.5 py-2.5 leading-relaxed ms-auth-error-box">
                  {regError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-3.5 text-sm font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl shadow-[0_8px_22px_-6px_rgba(2,132,199,0.45)] hover:-translate-y-0.5 active:translate-y-0 transition-transform duration-150 ease-out disabled:opacity-60 disabled:hover:translate-y-0 disabled:cursor-not-allowed cursor-pointer ms-gate-sheen ms-auth-primary-btn"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>{isSubmitting ? c.loadingText : c.finishRegisterBtn}</span>
              </button>

              {!isRegOtpValidForCurrentPhone && (
                <p className="text-xs text-center text-[#BA1A1A] font-medium leading-relaxed ms-auth-helper-err">
                  {c.regOtpReminder}
                </p>
              )}

              <p className="text-xs text-center text-[#475569] ms-auth-muted">
                {c.hasAccount}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setLoginError(null);
                    setMode('login');
                  }}
                  className="text-[#0284C7] font-bold hover:underline cursor-pointer ms-auth-link"
                >
                  {c.loginLink}
                </button>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
