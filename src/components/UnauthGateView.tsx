import React from 'react';
import { Lock, LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { STORE_LOGO_URL } from '../data/products';
import { ContactChannelsPanel } from './ContactChannelsPanel';

interface UnauthGateViewProps {
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenAdminLogin: () => void;
  onGoogleCustomerSignIn?: () => Promise<void>;
  onCopyContact: (label: string, value: string) => void;
  supportEmail?: string;
}

export const UnauthGateView: React.FC<UnauthGateViewProps> = ({
  onOpenLogin,
  onOpenRegister,
  onOpenAdminLogin,
  onCopyContact,
  supportEmail,
}) => {
  return (
    <div className="min-h-screen flex flex-col bg-[#F6FBFE] text-slate-900">
      {/* Restricted Top Bar: Brand + Auth Actions Only */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-sky-100">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <img
              src={STORE_LOGO_URL}
              alt="Mini Shop Logo"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-sky-200 shrink-0"
            />
            <span className="font-display text-lg font-bold tracking-tight text-sky-950">
              Mini Shop
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>ເຂົ້າສູ່ລະບົບ</span>
            </button>
            <button
              type="button"
              onClick={onOpenRegister}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4 text-sky-600 shrink-0" />
              <span className="hidden xs:inline sm:inline">ລົງທະບຽນ</span>
            </button>
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-sky-950 hover:bg-sky-900 rounded-xl transition-colors whitespace-nowrap"
              title="เข้าสู่ระบบแอดมิน"
            >
              <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0" />
              <span>Admin</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content: Strictly Login/Register/Admin Gate + Additional Contact Channels */}
      <main className="flex-1 py-8 sm:py-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Member & Admin Access Gate */}
            <section className="lg:col-span-5 bg-white border border-sky-100 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
              <div className="flex items-center gap-3.5">
                <img
                  src={STORE_LOGO_URL}
                  alt="Mini Shop"
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full object-cover border border-sky-200 shrink-0"
                />
                <div>
                  <h1 className="font-display text-2xl font-bold text-sky-950 leading-tight">
                    Mini Shop
                  </h1>
                  <p className="text-xs text-sky-700 mt-0.5">
                    ຮ້ານຄ້າອອນລາຍສຳລັບສະມາຊິກ
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#F0F9FF] border border-sky-100 space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-sky-950">
                  <Lock className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>ກະລຸນາເຂົ້າສູ່ລະບົບກ່ອນໃຊ້ບໍລິການ</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  ເພື່ອຄວາມປອດໄພ ແລະ ການບໍລິການທີ່ຄົບຖ້ວນ ທ່ານຕ້ອງເຂົ້າສູ່ລະບົບ ຫຼື ລົງທະບຽນສະມາຊິກກ່ອນ ຈຶ່ງຈະສາມາດເບິ່ງລາຍການສິນຄ້າ ໂປຣໂມຊັນ ກະຕ່າສິນຄ້າ ແລະ ບໍລິການອື່ນໆຂອງຮ້ານໄດ້
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-2xl shadow-xs transition-colors"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>ເຂົ້າສູ່ລະບົບ (ສຳລັບສະມາຊິກ)</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenRegister}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-semibold text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-2xl transition-colors"
                >
                  <UserPlus className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>ລົງທະບຽນສະມາຊິກໃໝ່</span>
                </button>

                <div className="pt-2 border-t border-sky-100">
                  <button
                    type="button"
                    onClick={onOpenAdminLogin}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-semibold text-white bg-sky-950 hover:bg-sky-900 rounded-2xl shadow-xs transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0" />
                    <span>ເຂົ້າສູ່ລະບົບແອັດມິນ (Admin Login)</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Right: Additional Contact Channels */}
            <section className="lg:col-span-7">
              <ContactChannelsPanel
                onCopyText={onCopyContact}
                supportEmail={supportEmail}
              />
            </section>
          </div>
        </div>
      </main>

      <footer className="bg-white border-t border-sky-100 py-5">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Mini Shop · ກະລຸນາເຂົ້າສູ່ລະບົບເພື່ອເຂົ້າເຖິງບໍລິການທັງໝົດ</span>
          <span>ຕິດຕໍ່ສອບຖາມຜ່ານ WhatsApp: 020 9731 5462</span>
        </div>
      </footer>
    </div>
  );
};
