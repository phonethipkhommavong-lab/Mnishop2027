import React, { useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Edit3,
  Frame,
  Lock,
  MapPin,
  Maximize2,
  Phone,
  Plus,
  Smartphone,
  Trash2,
  Truck,
  User,
} from 'lucide-react';
import { AppLanguage, CustomerProfile, SavedAddress } from '../types/shop';
import { AVATAR_FRAME_OPTIONS } from '../data/avatarFrames';
import { getCarrierInfoByNameOrId } from '../data/laoShipping';
import { TRANSLATIONS } from '../i18n/translations';
import { BackReturnButton } from './BackReturnButton';
import { ShippingLocationSelector } from './ShippingLocationSelector';

const ADMIN_SWITCH_LOGO_URL = '/assets/aistudio/images__2__27efdbd2.jpg';
const MAX_SAVED_ADDRESSES = 3;

interface CustomerProfileSectionProps {
  currentCustomer: CustomerProfile | null;
  registeredCustomers: CustomerProfile[];
  language: AppLanguage;
  onBack: () => void;
  onOpenAuth: () => void;
  onUpdateAvatar: (avatarDataUrl: string) => void;
  onUpdateAvatarFrame: (frameColor: string) => void;
  onUpdateFullName: (fullName: string) => void;
  onUpdatePhone: (newPhone: string) => void;
  onAddAddress: (address: Omit<SavedAddress, 'id'>) => void;
  onDeleteAddress: (addressId: string) => void;
  onSwitchToAdminMode?: () => void;
}

function cropImageToSquareDataUrl(file: File, size = 600): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const minSide = Math.min(img.width, img.height);
        const sx = Math.floor((img.width - minSide) / 2);
        const sy = Math.floor((img.height - minSide) / 2);
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(typeof reader.result === 'string' ? reader.result : '');
          return;
        }
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.onerror = () => reject(new Error('File read error'));
    reader.readAsDataURL(file);
  });
}

function splitFullName(fullName: string): { first: string; last: string } {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) {
    return { first: parts[0] || '', last: '' };
  }
  return {
    first: parts[0],
    last: parts.slice(1).join(' '),
  };
}

export const CustomerProfileSection: React.FC<CustomerProfileSectionProps> = ({
  currentCustomer,
  registeredCustomers,
  language,
  onBack,
  onOpenAuth,
  onUpdateAvatar,
  onUpdateAvatarFrame,
  onUpdateFullName,
  onUpdatePhone,
  onAddAddress,
  onDeleteAddress,
  onSwitchToAdminMode,
}) => {
  const t = TRANSLATIONS[language];
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Lightbox for large profile photo & frame picker modal
  const [showLargeAvatar, setShowLargeAvatar] = useState(false);
  const [showFramePicker, setShowFramePicker] = useState(false);
  const [draftFrameColor, setDraftFrameColor] = useState<string>('none');

  // Edit First + Last Name state
  const [isEditingName, setIsEditingName] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');

  // Change Phone Modal State (Password Confirmation -> New Phone)
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [phoneStep, setPhoneStep] = useState<'password' | 'new-phone'>('password');
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordVerified, setPasswordVerified] = useState(false);
  const [newPhoneInput, setNewPhoneInput] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);

  // Delivery location toggle (HAL / Anousith -> Province -> District -> Branch)
  const [showAddForm, setShowAddForm] = useState(false);

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const squareDataUrl = await cropImageToSquareDataUrl(file, 600);
      if (squareDataUrl) {
        onUpdateAvatar(squareDataUrl);
      }
    } catch {
      // ignore invalid file
    }
  };

  const handleOpenFramePicker = () => {
    setDraftFrameColor(currentCustomer?.avatarFrameColor || 'none');
    setShowLargeAvatar(false);
    setShowFramePicker(true);
  };

  const handleConfirmFramePicker = () => {
    onUpdateAvatarFrame(draftFrameColor);
    setShowFramePicker(false);
  };

  const handleOpenNameEditor = () => {
    if (!currentCustomer) return;
    const { first, last } = splitFullName(currentCustomer.fullName);
    setFirstName(first);
    setLastName(last);
    setIsEditingName(true);
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const combined = `${firstName.trim()} ${lastName.trim()}`.trim();
    if (!combined) return;
    onUpdateFullName(combined);
    setIsEditingName(false);
  };

  const handleOpenPhoneModal = () => {
    setPhoneStep('password');
    setPasswordInput('');
    setPasswordVerified(false);
    setNewPhoneInput('');
    setPhoneError(null);
    setShowPhoneModal(true);
  };

  const normalizePhone = (raw: string) => raw.replace(/[\s-]/g, '').trim();

  const handleConfirmPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCustomer) return;
    setPhoneError(null);

    if (passwordInput !== currentCustomer.password) {
      setPhoneError(t.wrongPasswordError);
      return;
    }

    setPasswordVerified(true);
    setPhoneStep('new-phone');
  };

  const handleSaveNewPhone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCustomer) return;
    setPhoneError(null);
    if (!passwordVerified) {
      setPhoneStep('password');
      setPhoneError(t.wrongPasswordError);
      return;
    }
    const cleaned = normalizePhone(newPhoneInput);
    const digitsCount = cleaned.replace(/\D/g, '').length;
    if (digitsCount < 8) {
      setPhoneError(t.invalidPhoneError);
      return;
    }
    if (cleaned === normalizePhone(currentCustomer.phone)) {
      setPhoneError(t.samePhoneError);
      return;
    }
    const duplicate = registeredCustomers.some(
      (c) =>
        c.customerId !== currentCustomer.customerId &&
        normalizePhone(c.phone) === cleaned
    );
    if (duplicate) {
      setPhoneError(t.duplicatePhoneError);
      return;
    }

    onUpdatePhone(cleaned);
    setShowPhoneModal(false);
  };

  return (
    <section id="account" className="py-8 sm:py-12 border-t border-sky-100 bg-[#F0F8FD]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-sky-700 mb-1.5">
              {t.profileKicker}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-sky-950 tracking-tight">
              {t.profileTitle}
            </h2>
          </div>

          <BackReturnButton onClick={onBack} label={t.backBtn} />
        </div>

        {/* Hidden reusable file input for unlimited avatar changes */}
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/*"
          onChange={handleAvatarFileChange}
          className="hidden"
        />

        {!currentCustomer ? (
          <div className="bg-white border border-sky-100 rounded-2xl p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900">
                ທ່ານຍັງບໍ່ໄດ້ເຂົ້າສູ່ລະບົບ
              </h3>
              <p className="text-sm text-slate-500">
                ເຂົ້າສູ່ລະບົບ ຫຼື ລົງທະບຽນດ້ວຍເບີໂທ ແລະ ລະຫັດຜ່ານ ເພື່ອຈັດການໂປຣໄຟລ໌ ແລະ ບັນທຶກແຂວງ/ຂົນສົ່ງ
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              ເຂົ້າສູ່ລະບົບ / ລົງທະບຽນ
            </button>
          </div>
        ) : (
          <div className="bg-white border border-sky-100 rounded-2xl p-6 sm:p-8 space-y-6">
            {/* Profile Header: Square Avatar (tap to enlarge) + Name & Phone Controls */}
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-5 pb-6 border-b border-sky-100">
              <div className="flex items-start gap-4">
                {/* Square Avatar Thumbnail (Click to enlarge) + 2 Clean Action Choices */}
                <div className="flex flex-col items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowLargeAvatar(true)}
                    style={
                      currentCustomer.avatarFrameColor &&
                      currentCustomer.avatarFrameColor !== 'none'
                        ? { borderColor: currentCustomer.avatarFrameColor }
                        : undefined
                    }
                    className={`group relative w-22 h-22 sm:w-24 sm:h-24 aspect-square rounded-2xl shadow-xs transition-all focus-visible:outline-2 focus-visible:outline-sky-600 ${
                      currentCustomer.avatarFrameColor &&
                      currentCustomer.avatarFrameColor !== 'none'
                        ? `border-[3px] p-[2px] bg-white ${
                            currentCustomer.avatarFrameColor === '#FFFFFF'
                              ? 'ring-1 ring-slate-200'
                              : ''
                          }`
                        : 'border-2 border-sky-200 hover:border-sky-500 bg-sky-50'
                    }`}
                    aria-label={t.largeAvatarTitle}
                  >
                    <div className="w-full h-full rounded-[11px] overflow-hidden bg-sky-50 flex items-center justify-center">
                      {currentCustomer.avatarUrl ? (
                        <img
                          src={currentCustomer.avatarUrl}
                          alt={currentCustomer.fullName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-sky-600">
                          <User className="w-8 h-8" />
                        </div>
                      )}
                    </div>
                    <span className="absolute bottom-2 right-2 w-6 h-6 rounded-lg bg-slate-900/65 text-white flex items-center justify-center opacity-85 group-hover:opacity-100 transition-opacity">
                      <Maximize2 className="w-3.5 h-3.5" />
                    </span>
                  </button>

                  <div className="flex flex-col gap-1.5 w-full">
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Camera className="w-3 h-3 shrink-0" />
                      <span>
                        {currentCustomer.avatarUrl ? t.changeAvatarBtn : t.uploadAvatarBtn}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenFramePicker}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Frame className="w-3 h-3 shrink-0 text-sky-600" />
                      <span>{t.changeFrameBtn}</span>
                    </button>
                  </div>
                </div>

                {/* Member Name + Phone + Edit Triggers */}
                <div className="space-y-2.5 min-w-0">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 break-words">
                        {currentCustomer.fullName}
                      </h3>
                      <button
                        type="button"
                        onClick={handleOpenNameEditor}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>{t.editNameBtn}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                      <span className="text-xs text-slate-600 font-mono-tabular">
                        {currentCustomer.phone} · ID: {currentCustomer.customerId}
                      </span>
                      <button
                        type="button"
                        onClick={handleOpenPhoneModal}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors"
                      >
                        <Phone className="w-3 h-3" />
                        <span>{t.changePhoneBtn}</span>
                      </button>
                    </div>

                    <p className="text-[11px] text-slate-400 mt-1.5">
                      {t.viewLargeAvatarHint}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {currentCustomer.addresses.length < MAX_SAVED_ADDRESSES ? (
                  <button
                    type="button"
                    onClick={() => setShowAddForm((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl shadow-xs transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {t.addAddressBtn} ({currentCustomer.addresses.length}/
                      {MAX_SAVED_ADDRESSES})
                    </span>
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl font-mono-tabular">
                    {language === 'th'
                      ? `ครบสูงสุด ${MAX_SAVED_ADDRESSES}/${MAX_SAVED_ADDRESSES} ที่ตั้ง`
                      : language === 'en'
                      ? `Max ${MAX_SAVED_ADDRESSES}/${MAX_SAVED_ADDRESSES} locations`
                      : language === 'zh'
                      ? `已达上限 ${MAX_SAVED_ADDRESSES}/${MAX_SAVED_ADDRESSES}`
                      : `ຄົບສູງສຸດ ${MAX_SAVED_ADDRESSES}/${MAX_SAVED_ADDRESSES} ທີ່ຕັ້ງ`}
                  </span>
                )}
              </div>
            </div>

            {currentCustomer.addresses.length >= MAX_SAVED_ADDRESSES && (
              <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900">
                {language === 'th'
                  ? 'เพิ่มที่ตั้งจัดส่งได้สูงสุด 3 ที่ตั้งเท่านั้น — หากต้องการเพิ่มหรือแก้ไขที่ตั้งใหม่ กรุณาลบที่ตั้งที่ไม่ได้ใช้ออกก่อน'
                  : language === 'en'
                  ? 'Maximum 3 delivery locations allowed — to add or change a location, please delete an unused one first.'
                  : language === 'zh'
                  ? '最多只能添加 3 个收货地址 — 如需新增或修改，请先删除未使用的地址。'
                  : 'ເພີ່ມທີ່ຕັ້ງຈັດສົ່ງໄດ້ສູງສຸດ 3 ທີ່ຕັ້ງເທົ່ານັ້ນ — ຫາກຕ້ອງການເພີ່ມ ຫຼື ແກ້ໄຂ ກະລຸນາລຶບທີ່ຕັ້ງທີ່ບໍ່ໄດ້ໃຊ້ອອກກ່ອນ'}
              </div>
            )}

            {/* Inline First Name & Last Name Editor */}
            {isEditingName && (
              <form
                onSubmit={handleSaveName}
                className="p-4 sm:p-5 rounded-2xl bg-[#F6FBFE] border border-sky-200 space-y-3.5"
              >
                <p className="text-sm font-bold text-sky-950">{t.editNameBtn}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.firstNameLabel} *
                    </label>
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-sky-200 rounded-xl focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.lastNameLabel}
                    </label>
                    <input
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-sky-200 rounded-xl focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingName(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-xl"
                  >
                    {t.cancelBtn}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl"
                  >
                    {t.saveNameBtn}
                  </button>
                </div>
              </form>
            )}

            {/* Add Shipping Location Form (Red Theme: Carrier -> Province -> District -> Branch -> Confirm) */}
            {showAddForm && currentCustomer.addresses.length < MAX_SAVED_ADDRESSES && (
              <ShippingLocationSelector
                language={language}
                confirmButtonLabel={t.saveLocationBtn}
                onCancel={() => setShowAddForm(false)}
                onConfirm={(sel) => {
                  if (currentCustomer.addresses.length >= MAX_SAVED_ADDRESSES) {
                    setShowAddForm(false);
                    return;
                  }
                  onAddAddress({
                    label: `${sel.province}${sel.district ? ` · ${sel.district}` : ''}`,
                    carrierId: sel.carrierId,
                    province: sel.province,
                    village: '',
                    district: sel.district,
                    branchName: sel.branchName,
                    addressDetail: sel.branchName,
                    shippingBranch: sel.shippingBranch,
                  });
                  setShowAddForm(false);
                }}
              />
            )}

            {/* Saved Shipping Cards (HAL / Anousith Logo + Province + District + Branch) */}
            {currentCustomer.addresses.length === 0 ? (
              <div className="p-6 rounded-xl bg-red-50/40 border border-red-100 text-center text-sm text-slate-500">
                {t.emptyLocationsHint}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {currentCustomer.addresses.map((addr) => {
                  const carrierInfo = getCarrierInfoByNameOrId(
                    addr.carrierId,
                    addr.shippingBranch
                  );
                  const branchDisplay = addr.branchName || addr.addressDetail || '';

                  return (
                    <div
                      key={addr.id}
                      className="p-4 rounded-2xl bg-gradient-to-br from-red-50/60 to-white border border-red-200 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {carrierInfo ? (
                            <img
                              src={carrierInfo.logoUrl}
                              alt={carrierInfo.labels[language]}
                              className="w-10 h-10 rounded-xl bg-white p-1 border border-red-100 object-contain shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                              <Truck className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-red-950 truncate">
                              {carrierInfo ? carrierInfo.labels[language] : addr.shippingBranch}
                            </p>
                            <p className="text-xs font-semibold text-slate-800 truncate flex items-center gap-1 mt-0.5">
                              <MapPin className="w-3 h-3 text-red-600 shrink-0" />
                              <span>
                                {addr.province}
                                {addr.district ? ` · ${addr.district}` : ''}
                              </span>
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeleteAddress(addr.id)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded shrink-0"
                          aria-label="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {branchDisplay && (
                        <p className="text-xs font-medium text-red-800 bg-red-50 border border-red-100 px-2.5 py-1.5 rounded-lg truncate">
                          {t.branchNameLabel}: {branchDisplay}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {onSwitchToAdminMode && (
          <button
            type="button"
            onClick={onSwitchToAdminMode}
            className="w-full bg-white hover:bg-sky-50/70 border border-sky-200 hover:border-sky-400 rounded-2xl p-4 sm:p-5 shadow-xs transition-all flex items-center justify-between gap-4 text-left group"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-white border border-sky-200 overflow-hidden flex items-center justify-center shrink-0 p-1 shadow-2xs">
                <img
                  src={ADMIN_SWITCH_LOGO_URL}
                  alt="Admin Mode Logo"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-bold text-sky-950 truncate">
                  {language === 'th'
                    ? 'สลับไปโหมดแอดมิน'
                    : language === 'en'
                    ? 'Switch to Admin Mode'
                    : language === 'zh'
                    ? '切换至管理员模式'
                    : 'ສະຫຼັບໄປໂໝດແອັດມິນ'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                  {language === 'th'
                    ? 'จัดการคำสั่งซื้อ ตรวจสอบการชำระเงิน อัปเดตสถานะจัดส่ง และสินค้า'
                    : language === 'en'
                    ? 'Manage orders, verify payments, update delivery status & inventory'
                    : language === 'zh'
                    ? '管理订单、核实收款、更新配送状态及商品库存'
                    : 'ຈັດການຄຳສັ່ງຊື້ ກວດສອບການຊຳລະເງິນ ອັບເດດສະຖານະຈັດສົ່ງ ແລະ ສິນຄ້າ'}
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-sky-700 group-hover:translate-x-0.5 transition-all shrink-0" />
          </button>
        )}
      </div>

      {/* Large Square Avatar Viewer Modal with 2 Clean Choices: Change Photo & Change Frame */}
      {showLargeAvatar && currentCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C4A6E]/65 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t.largeAvatarTitle}
          onClick={() => setShowLargeAvatar(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-sky-200 rounded-3xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-sky-100 flex items-center justify-between gap-3 bg-[#F6FBFE]">
              <h3 className="font-display text-base font-bold text-sky-950 truncate">
                {t.largeAvatarTitle}
              </h3>
              <BackReturnButton
                compact
                label={t.backBtn}
                onClick={() => setShowLargeAvatar(false)}
              />
            </div>

            <div className="p-5 space-y-4">
              <div
                style={
                  currentCustomer.avatarFrameColor &&
                  currentCustomer.avatarFrameColor !== 'none'
                    ? { borderColor: currentCustomer.avatarFrameColor }
                    : undefined
                }
                className={`w-full aspect-square rounded-2xl transition-all ${
                  currentCustomer.avatarFrameColor &&
                  currentCustomer.avatarFrameColor !== 'none'
                    ? `border-[4px] p-[3px] bg-white ${
                        currentCustomer.avatarFrameColor === '#FFFFFF'
                          ? 'ring-1 ring-slate-200'
                          : ''
                      }`
                    : 'border border-sky-200 bg-sky-50'
                }`}
              >
                <div className="w-full h-full rounded-[11px] overflow-hidden bg-sky-50 flex items-center justify-center">
                  {currentCustomer.avatarUrl ? (
                    <img
                      src={currentCustomer.avatarUrl}
                      alt={currentCustomer.fullName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-sky-500 gap-2">
                      <User className="w-20 h-20" />
                      <p className="text-xs font-medium text-slate-500">
                        {currentCustomer.fullName}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* 2 Choices: Change Profile Photo OR Change Profile Frame */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-3 text-xs sm:text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {currentCustomer.avatarUrl ? t.changeAvatarBtn : t.uploadAvatarBtn}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenFramePicker}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-3 text-xs sm:text-sm font-semibold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors"
                >
                  <Frame className="w-4 h-4 shrink-0 text-sky-700" />
                  <span className="truncate">{t.changeFrameBtn}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* International Standard Color Avatar Frame Picker Modal */}
      {showFramePicker && currentCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C4A6E]/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t.framePickerTitle}
          onClick={() => setShowFramePicker(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-sky-200 rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-3.5 border-b border-sky-100 flex items-center justify-between gap-3 bg-[#F6FBFE] shrink-0">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-sky-950 truncate">
                  {t.framePickerTitle}
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {t.framePickerSubtitle}
                </p>
              </div>
              <BackReturnButton
                compact
                label={t.backBtn}
                onClick={() => setShowFramePicker(false)}
              />
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              {/* Live Clean Square Preview */}
              <div className="flex flex-col items-center gap-2 py-2">
                <div
                  style={
                    draftFrameColor !== 'none'
                      ? { borderColor: draftFrameColor }
                      : undefined
                  }
                  className={`w-28 h-28 aspect-square rounded-2xl transition-all ${
                    draftFrameColor !== 'none'
                      ? `border-[4px] p-[3px] bg-white shadow-sm ${
                          draftFrameColor === '#FFFFFF' ? 'ring-1 ring-slate-200' : ''
                        }`
                      : 'border-2 border-sky-200 bg-sky-50'
                  }`}
                >
                  <div className="w-full h-full rounded-[10px] overflow-hidden bg-sky-50 flex items-center justify-center">
                    {currentCustomer.avatarUrl ? (
                      <img
                        src={currentCustomer.avatarUrl}
                        alt={currentCustomer.fullName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-10 h-10 text-sky-500" />
                    )}
                  </div>
                </div>
                <span className="text-xs font-semibold text-slate-700">
                  {AVATAR_FRAME_OPTIONS.find((opt) => opt.hex === draftFrameColor)
                    ?.labels[language] || ''}
                </span>
              </div>

              {/* International Standard Colors Grid */}
              <div className="grid grid-cols-4 gap-2">
                {AVATAR_FRAME_OPTIONS.map((opt) => {
                  const isSelected = draftFrameColor === opt.hex;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraftFrameColor(opt.hex)}
                      className={`p-2 rounded-xl border text-center flex flex-col items-center gap-1.5 transition-all ${
                        isSelected
                          ? 'border-sky-600 bg-sky-50 ring-1 ring-sky-500'
                          : 'border-slate-200 bg-white hover:border-sky-300 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        style={
                          opt.hex === 'none'
                            ? undefined
                            : { backgroundColor: opt.hex }
                        }
                        className={`w-7 h-7 rounded-lg flex items-center justify-center border ${
                          opt.hex === 'none'
                            ? 'bg-slate-100 border-dashed border-slate-400 text-slate-500'
                            : opt.hex === '#FFFFFF'
                            ? 'border-slate-300'
                            : 'border-black/10'
                        }`}
                      >
                        {isSelected && (
                          <Check
                            className={`w-4 h-4 stroke-[3] ${
                              opt.hex === '#FFFFFF' ||
                              opt.hex === '#EAB308' ||
                              opt.hex === 'none'
                                ? 'text-slate-900'
                                : 'text-white'
                            }`}
                          />
                        )}
                      </span>
                      <span className="text-[11px] font-medium text-slate-700 leading-tight line-clamp-1">
                        {opt.labels[language]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowFramePicker(false)}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmFramePicker}
                  className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{t.confirmFrameBtn}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Change Phone Number Modal (Confirm Password -> New Phone) */}
      {showPhoneModal && currentCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C4A6E]/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t.changePhoneTitle}
        >
          <div className="w-full max-w-md bg-white border border-sky-200 rounded-3xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-sky-100 bg-[#F6FBFE] flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-sky-950">
                  {t.changePhoneTitle}
                </h3>
                <p className="text-[11px] font-mono-tabular text-sky-700 mt-0.5">
                  {phoneStep === 'password' ? '1/2' : '2/2'}
                </p>
              </div>
              <BackReturnButton
                compact
                label={t.backBtn}
                onClick={() => {
                  if (phoneStep === 'new-phone') setPhoneStep('password');
                  else setShowPhoneModal(false);
                }}
              />
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {phoneStep === 'password' && (
                <form onSubmit={handleConfirmPassword} className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-100 text-xs space-y-1">
                    <p className="text-slate-500">{t.currentPhoneLabel}</p>
                    <p className="font-mono-tabular text-sm font-bold text-sky-950">
                      {currentCustomer.phone}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      {t.confirmPasswordLabel}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        required
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder={t.confirmPasswordPlaceholder}
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-sky-200 rounded-xl focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  {phoneError && (
                    <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                      {phoneError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full px-4 py-3 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
                  >
                    {t.sendOtpToOldPhoneBtn}
                  </button>
                </form>
              )}

              {phoneStep === 'new-phone' && (
                <form onSubmit={handleSaveNewPhone} className="space-y-4">
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {currentCustomer.phone} ·{' '}
                      {language === 'th'
                        ? 'ยืนยันรหัสผ่านสำเร็จ'
                        : language === 'en'
                        ? 'Password Verified'
                        : language === 'zh'
                        ? '密码验证成功'
                        : 'ຢືນຢັນລະຫັດຜ່ານສຳເລັດ'}
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      {t.newPhoneLabel}
                    </label>
                    <div className="relative">
                      <Smartphone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        value={newPhoneInput}
                        onChange={(e) => setNewPhoneInput(e.target.value)}
                        placeholder={t.newPhonePlaceholder}
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono-tabular bg-white border border-sky-200 rounded-xl focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  {phoneError && (
                    <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                      {phoneError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full px-4 py-3 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
                  >
                    {t.saveNewPhoneBtn}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
