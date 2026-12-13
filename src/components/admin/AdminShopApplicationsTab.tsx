import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  Gamepad2,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Store,
  Upload,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppLanguage,
  CustomerBankId,
  KycDocumentType,
  ShopApplicationFieldRejection,
  ShopApplicationRecord,
  ShopApplicationStatus,
  ShopType,
} from '../../types/shop';
import { LAO_PROVINCE_DISTRICTS } from '../../data/laoShipping';
import { CUSTOMER_BANK_OPTIONS } from '../BankLogos';
import { compressImageFileToDataUrl } from '../../utils/safeImage';
import { ImageLightboxModal } from '../ImageLightboxModal';
import { fetchGeneratedShopCode } from '../../services/adminAuthService';

interface AdminShopApplicationsTabProps {
  language: AppLanguage;
  applications: ShopApplicationRecord[];
  onUpdateApplication: (
    applicationId: string,
    updates: Partial<ShopApplicationRecord>
  ) => Promise<void>;
  onRejectApplication: (
    applicationId: string,
    rejectedFields: ShopApplicationFieldRejection[],
    adminNote?: string
  ) => Promise<void>;
  onApproveApplication: (
    applicationId: string,
    payload: { shopCode?: string; password: string; adminNote?: string }
  ) => Promise<{ shopCode: string }>;
}

const DOC_TYPE_LABELS: Record<KycDocumentType, string> = {
  id_card: 'ບັດປະຈຳຕົວ',
  family_book: 'ປຶ້ມສຳມະໂນຄົວ',
  passport: 'ພາສປອດ (Passport)',
  driver_license: 'ໃບຂັບຂີ່',
};

const REJECTABLE_FIELDS: Array<{ field: string; label: string }> = [
  { field: 'storeName', label: 'ຊື່ຮ້ານຄ້າ' },
  { field: 'ownerFullName', label: 'ຊື່-ນາມສະກຸນເຈົ້າຂອງຮ້ານ' },
  { field: 'productCategoryText', label: 'ປະເພດສິນຄ້າທີ່ຂາຍ' },
  { field: 'phone', label: 'ເບີໂທລະສັບ' },
  { field: 'logoUrl', label: 'ຮູບໂລໂກ້ຮ້ານ' },
  { field: 'location', label: 'ທີ່ຕັ້ງຮ້ານ (ແຂວງ/ເມືອງ/ບ້ານ)' },
  { field: 'docNumber', label: 'ເລກເອກະສານຢືນຢັນຕົວຕົນ' },
  { field: 'docFrontImageUrl', label: 'ຮູບດ້ານໜ້າເອກະສານ' },
  { field: 'docBackImageUrl', label: 'ຮູບດ້ານຫຼັງເອກະສານ' },
  { field: 'docSelfieImageUrl', label: 'ຮູບຖ່າຍຄູ່ເອກະສານ' },
  { field: 'ownerFaceImageUrl', label: 'ຮູບໃບໜ້າເຈົ້າຂອງຮ້ານ' },
  { field: 'bankAccount', label: 'ບັນຊີທະນາຄານຮັບເງິນ' },
  { field: 'email', label: 'ອີເມວ (Email)' },
];

function generateFallbackShopCode(shopType: ShopType = 'general'): string {
  const prefix = shopType === 'game_topup' ? 'GAMESHOP' : 'SHOP';
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${num}`;
}

export const AdminShopApplicationsTab: React.FC<AdminShopApplicationsTabProps> = ({
  applications,
  onUpdateApplication,
  onRejectApplication,
  onApproveApplication,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ShopApplicationStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ShopApplicationRecord | null>(null);
  const [draftBaseline, setDraftBaseline] = useState<string>('');
  const [rejectDrafts, setRejectDrafts] = useState<Record<string, string>>({});
  const [adminNoteDraft, setAdminNoteDraft] = useState('');
  const [showApproveBox, setShowApproveBox] = useState(false);
  const [approveShopCode, setApproveShopCode] = useState('');
  const [approvePassword, setApprovePassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    caption: string;
  } | null>(null);

  const isDraftDirty = useMemo(() => {
    if (!draft || !draftBaseline) return false;
    try {
      return (
        JSON.stringify({ draft, adminNote: adminNoteDraft }) !== draftBaseline
      );
    } catch {
      return true;
    }
  }, [draft, adminNoteDraft, draftBaseline]);

  const counts = useMemo(() => {
    let pending = 0;
    let rejected = 0;
    let approved = 0;
    applications.forEach((a) => {
      if (a.status === 'pending') pending += 1;
      else if (a.status === 'rejected') rejected += 1;
      else if (a.status === 'approved') approved += 1;
    });
    return { all: applications.length, pending, rejected, approved };
  }, [applications]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...applications]
      .sort((a, b) => (b.createdTimestamp || 0) - (a.createdTimestamp || 0))
      .filter((app) => {
        if (statusFilter !== 'all' && app.status !== statusFilter) return false;
        if (!q) return true;
        return (
          app.storeName.toLowerCase().includes(q) ||
          app.ownerFullName.toLowerCase().includes(q) ||
          app.phone.toLowerCase().includes(q) ||
          (app.approvedShopCode || '').toLowerCase().includes(q) ||
          app.province.toLowerCase().includes(q) ||
          app.district.toLowerCase().includes(q) ||
          app.email.toLowerCase().includes(q)
        );
      });
  }, [applications, searchQuery, statusFilter]);

  const openApplicationModal = (app: ShopApplicationRecord) => {
    const appType: ShopType = app.shopType === 'game_topup' ? 'game_topup' : 'general';
    const nextDraft: ShopApplicationRecord = { ...app, shopType: appType };
    const nextNote = app.adminNote || '';
    setSelectedId(app.id);
    setDraft(nextDraft);
    setDraftBaseline(JSON.stringify({ draft: nextDraft, adminNote: nextNote }));
    const initialRejects: Record<string, string> = {};
    (app.rejectedFields || []).forEach((r) => {
      initialRejects[r.fieldKey] = r.reason;
    });
    setRejectDrafts(initialRejects);
    setAdminNoteDraft(nextNote);
    setShowApproveBox(false);
    if (app.approvedShopCode) {
      setApproveShopCode(app.approvedShopCode);
    } else {
      setApproveShopCode(generateFallbackShopCode(appType));
      void fetchGeneratedShopCode(appType).then((code) => setApproveShopCode(code));
    }
    setApprovePassword('');
    setModalError(null);
  };

  const closeModal = () => {
    setSelectedId(null);
    setDraft(null);
    setModalError(null);
    setShowApproveBox(false);
  };

  const handleUploadImageField = async (
    field:
      | 'logoUrl'
      | 'bannerUrl'
      | 'docFrontImageUrl'
      | 'docBackImageUrl'
      | 'docSelfieImageUrl'
      | 'ownerFaceImageUrl',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !draft) return;
    setModalError(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(
        file,
        field === 'bannerUrl' ? 1280 : 960,
        0.85
      );
      setDraft({ ...draft, [field]: dataUrl });
    } catch {
      setModalError('ບໍ່ສາມາດອັບໂຫຼດຮູບພາບນີ້ໄດ້ ກະລຸນາລອງໃໝ່');
    }
  };

  const handleSaveEdits = async () => {
    if (!draft) return;
    setBusy(true);
    setModalError(null);
    try {
      await onUpdateApplication(draft.id, {
        shopType: draft.shopType || 'general',
        storeName: draft.storeName.trim(),
        ownerFullName: draft.ownerFullName.trim(),
        productCategoryText: draft.productCategoryText.trim(),
        phone: draft.phone.trim(),
        logoUrl: draft.logoUrl,
        bannerUrl: draft.bannerUrl,
        province: draft.province,
        district: draft.district,
        village: draft.village.trim(),
        docType: draft.docType,
        docNumber: draft.docNumber.trim(),
        docFrontImageUrl: draft.docFrontImageUrl,
        docBackImageUrl: draft.docBackImageUrl,
        docSelfieImageUrl: draft.docSelfieImageUrl,
        ownerFaceImageUrl: draft.ownerFaceImageUrl,
        bankId: draft.bankId,
        bankName: draft.bankName,
        bankAccountName: draft.bankAccountName.trim(),
        bankAccountNumber: draft.bankAccountNumber.replace(/\D/g, ''),
        email: draft.email.trim(),
        adminNote: adminNoteDraft.trim() || undefined,
      });
      setActionBanner(`ບັນທຶກການແກ້ໄຂຂໍ້ມູນຮ້ານ "${draft.storeName}" ສຳເລັດແລ້ວ`);
      window.setTimeout(() => setActionBanner(null), 4000);
      closeModal();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'ບໍ່ສາມາດບັນທຶກການແກ້ໄຂໄດ້');
    } finally {
      setBusy(false);
    }
  };

  const handleRejectSubmit = async () => {
    if (!draft) return;
    const rejectedFields: ShopApplicationFieldRejection[] = [];
    const nowStr = new Date().toLocaleString('lo-LA');
    REJECTABLE_FIELDS.forEach((item) => {
      const reason = (rejectDrafts[item.field] || '').trim();
      if (reason) {
        rejectedFields.push({
          fieldKey: item.field,
          fieldLabel: item.label,
          reason,
          updatedAt: nowStr,
        });
      }
    });
    if (rejectedFields.length === 0 && !adminNoteDraft.trim()) {
      setModalError('ກະລຸນາລະບຸເຫດຜົນໃນຊ່ອງທີ່ຕ້ອງແກ້ໄຂ ຫຼື ໝາຍເຫດການປະຕິເສດຢ່າງໜ້ອຍ 1 ລາຍການ');
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      await onRejectApplication(
        draft.id,
        rejectedFields,
        adminNoteDraft.trim() || undefined
      );
      setActionBanner(
        `ປະຕິເສດຄຳຂໍຮ້ານ "${draft.storeName}" ແລະ ສົ່ງແຈ້ງເຕືອນພ້ອມເຫດຜົນໄປຍັງລູກຄ້າແລ້ວ`
      );
      window.setTimeout(() => setActionBanner(null), 4500);
      closeModal();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'ບໍ່ສາມາດປະຕິເສດຄຳຂໍໄດ້');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    if (approvePassword.trim().length < 4) {
      setModalError('ກະລຸນາກຳນົດລະຫັດຜ່ານເຂົ້າລະບົບຮ້ານຄ້າຢ່າງໜ້ອຍ 4 ຕົວອັກສອນ');
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      // Save any edits first so the approved store uses updated fields
      await onUpdateApplication(draft.id, {
        shopType: draft.shopType || 'general',
        storeName: draft.storeName.trim(),
        ownerFullName: draft.ownerFullName.trim(),
        productCategoryText: draft.productCategoryText.trim(),
        phone: draft.phone.trim(),
        logoUrl: draft.logoUrl,
        bannerUrl: draft.bannerUrl,
        province: draft.province,
        district: draft.district,
        village: draft.village.trim(),
        docType: draft.docType,
        docNumber: draft.docNumber.trim(),
        docFrontImageUrl: draft.docFrontImageUrl,
        docBackImageUrl: draft.docBackImageUrl,
        docSelfieImageUrl: draft.docSelfieImageUrl,
        ownerFaceImageUrl: draft.ownerFaceImageUrl,
        bankId: draft.bankId,
        bankName: draft.bankName,
        bankAccountName: draft.bankAccountName.trim(),
        bankAccountNumber: draft.bankAccountNumber.replace(/\D/g, ''),
        email: draft.email.trim(),
        adminNote: adminNoteDraft.trim() || undefined,
      });

      const res = await onApproveApplication(draft.id, {
        shopCode: approveShopCode.trim() || undefined,
        password: approvePassword.trim(),
        adminNote: adminNoteDraft.trim() || undefined,
      });
      setActionBanner(
        `ອະນຸມັດຮ້ານ "${draft.storeName}" ສຳເລັດແລ້ວ! ລະຫັດຮ້ານຄ້າ: ${res.shopCode} · ສົ່ງແຈ້ງເຕືອນຫາລູກຄ້າແລ້ວ`
      );
      window.setTimeout(() => setActionBanner(null), 5500);
      closeModal();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'ບໍ່ສາມາດອະນຸມັດຄຳຂໍໄດ້');
    } finally {
      setBusy(false);
    }
  };

  const renderStatusBadge = (status: ShopApplicationStatus) => {
    if (status === 'approved') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3" />
          <span>ອະນຸມັດແລ້ວ</span>
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold whitespace-nowrap">
          <XCircle className="w-3 h-3" />
          <span>ຖືກປະຕິເສດ</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold whitespace-nowrap">
        <Clock className="w-3 h-3 animate-pulse" />
        <span>ລໍຖ້າກວດສອບ</span>
      </span>
    );
  };

  const draftDistricts = draft
    ? LAO_PROVINCE_DISTRICTS.find((p) => p.province === draft.province)?.districts || []
    : [];

  return (
    <div className="space-y-5">
      {/* Header & Filter Bar */}
      <div className="bg-white border border-sky-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <Store className="w-5 h-5 text-sky-600" />
              <span>ກວດສອບຄຳຂໍສະໝັກເປີດຮ້ານຄ້າ ({applications.length})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              ກົດທີ່ແຖວລາຍການເພື່ອເປີດເບິ່ງເອກະສານຍ້ອນຫຼັງ, ແກ້ໄຂຂໍ້ມູນ/ອັບໂຫຼດຮູບໃໝ່, ປະຕິເສດແຍກຊ່ອງ ຫຼື ອະນຸມັດພ້ອມອອກລະຫັດຮ້ານຄ້າ
            </p>
          </div>
          <div className="text-xs font-mono-tabular text-slate-500 whitespace-nowrap">
            ລໍຖ້າ {counts.pending} · ອະນຸມັດ {counts.approved} · ປະຕິເສດ {counts.rejected}
          </div>
        </div>

        {actionBanner && (
          <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionBanner}</span>
          </div>
        )}

        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ຄົ້ນຫາຊື່ຮ້ານ, ຊື່ເຈົ້າຂອງ, ເບີໂທ, ລະຫັດ SHOP-, ແຂວງ ຫຼື ອີເມວ..."
              className="w-full pl-10 pr-9 py-2.5 text-sm bg-[#F8FCFF] border border-sky-200 rounded-xl focus:outline-none focus:bg-white focus:border-sky-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto shrink-0">
            {(
              [
                { id: 'all', label: `ທັງໝົດ (${counts.all})` },
                { id: 'pending', label: `ລໍຖ້າກວດສອບ (${counts.pending})` },
                { id: 'rejected', label: `ຖືກປະຕິເສດ (${counts.rejected})` },
                { id: 'approved', label: `ອະນຸມັດແລ້ວ (${counts.approved})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-sky-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Compact Horizontal Rows Table */}
      {filteredApps.length === 0 ? (
        <div className="bg-white border border-sky-100 rounded-2xl p-10 text-center space-y-2">
          <Store className="w-9 h-9 text-sky-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            {applications.length === 0
              ? 'ຍັງບໍ່ມີຄຳຂໍສະໝັກເປີດຮ້ານຄ້າໃນລະບົບ'
              : 'ບໍ່ພົບຄຳຂໍສະໝັກຮ້ານຄ້າທີ່ຕົງກັບເງື່ອນໄຂ'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-sky-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-xs border-collapse">
              <thead className="bg-[#F2F9FE] text-sky-950 border-b border-sky-200">
                <tr>
                  <th className="px-3.5 py-3 font-bold whitespace-nowrap">ຮ້ານຄ້າ</th>
                  <th className="px-3.5 py-3 font-bold whitespace-nowrap">ເຈົ້າຂອງຮ້ານ & ເບີໂທ</th>
                  <th className="px-3.5 py-3 font-bold whitespace-nowrap">ປະເພດສິນຄ້າ</th>
                  <th className="px-3.5 py-3 font-bold whitespace-nowrap">ທີ່ຕັ້ງ</th>
                  <th className="px-3.5 py-3 font-bold whitespace-nowrap">ລະຫັດຮ້ານຄ້າ</th>
                  <th className="px-3.5 py-3 font-bold whitespace-nowrap">ສະຖານະ</th>
                  <th className="px-3.5 py-3 font-bold whitespace-nowrap">ວັນທີສົ່ງ</th>
                  <th className="px-3.5 py-3 font-bold text-right whitespace-nowrap">ຈັດການ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredApps.map((app) => (
                  <tr
                    key={app.id}
                    onClick={() => openApplicationModal(app)}
                    className={`hover:bg-sky-50/70 transition-colors cursor-pointer ${
                      app.status === 'pending' ? 'bg-amber-50/25' : ''
                    }`}
                  >
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl border border-sky-200 bg-sky-50 overflow-hidden flex items-center justify-center shrink-0">
                          {app.logoUrl ? (
                            <img
                              src={app.logoUrl}
                              alt={app.storeName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Store className="w-4 h-4 text-sky-600" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-bold text-slate-900 max-w-[140px] truncate">
                              {app.storeName}
                            </p>
                            {app.shopType === 'game_topup' ? (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                                <Gamepad2 className="w-2.5 h-2.5" />
                                <span>ເຕີມເກມ</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                                ຮ້ານທົ່ວໄປ
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-500 font-mono-tabular">
                            {app.customerId}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <p className="font-semibold text-slate-900 max-w-[150px] truncate">
                        {app.ownerFullName}
                      </p>
                      <p className="text-[11px] font-mono-tabular text-slate-500">
                        {app.phone}
                      </p>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-slate-700 max-w-[140px] truncate">
                      {app.productCategoryText}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-slate-600 max-w-[150px] truncate">
                      {app.province} · {app.district}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap font-mono-tabular font-bold text-sky-900">
                      {app.approvedShopCode || '-'}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      {renderStatusBadge(app.status)}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap font-mono-tabular text-[11px] text-slate-500">
                      {app.createdAt}
                    </td>
                    <td
                      onClick={(e) => e.stopPropagation()}
                      className="px-3.5 py-2.5 text-right whitespace-nowrap"
                    >
                      <button
                        type="button"
                        onClick={() => openApplicationModal(app)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 text-[11px] font-bold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>ກວດສອບ / ແກ້ໄຂ</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Full Application Review / Historical Document Edit / Approve / Reject Modal */}
      {selectedId && draft && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          onClick={closeModal}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl bg-white border border-sky-200 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh]"
          >
            {/* Modal Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-[#0C4A6E] via-[#0284C7] to-[#2563EB] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-display text-base sm:text-lg font-extrabold truncate">
                    ກວດສອບ & ແກ້ໄຂຄຳຂໍເປີດຮ້ານຄ້າ: {draft.storeName}
                  </h4>
                  {renderStatusBadge(draft.status)}
                  {draft.approvedShopCode && (
                    <span className="px-2 py-0.5 rounded-md bg-white/20 text-white font-mono-tabular text-xs font-bold">
                      {draft.approvedShopCode}
                    </span>
                  )}
                </div>
                <p className="text-xs text-sky-100 mt-0.5 truncate">
                  ລະຫັດຄຳຂໍ: {draft.id} · ລູກຄ້າ: {draft.customerId} · ສົ່ງເມື່ອ: {draft.createdAt}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              {/* Section 1: Editable Shop & Owner Info */}
              <div className="p-4 rounded-2xl bg-[#F8FCFF] border border-sky-200 space-y-3">
                <p className="font-bold text-sm text-sky-950 flex items-center gap-1.5">
                  <User className="w-4 h-4 text-sky-600" />
                  <span>1. ຂໍ້ມູນຮ້ານຄ້າ & ເຈົ້າຂອງຮ້ານ (ແອັດມິນແກ້ໄຂໄດ້ທຸກເວລາ)</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700">ປະເພດຮ້ານຄ້າ</label>
                    <select
                      value={draft.shopType === 'game_topup' ? 'game_topup' : 'general'}
                      onChange={(e) => {
                        const nextType = e.target.value as ShopType;
                        setDraft({ ...draft, shopType: nextType });
                        if (draft.status !== 'approved') {
                          setApproveShopCode(generateFallbackShopCode(nextType));
                          void fetchGeneratedShopCode(nextType).then((code) =>
                            setApproveShopCode(code)
                          );
                        }
                      }}
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl font-bold text-sky-950"
                    >
                      <option value="general">ຮ້ານຄ້າທົ່ວໄປ (SHOP-XXXX)</option>
                      <option value="game_topup">ຮ້ານເຕີມເກມ (GAMESHOP-XXXX)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700">ຊື່ຮ້ານຄ້າ</label>
                    <input
                      type="text"
                      value={draft.storeName}
                      onChange={(e) => setDraft({ ...draft, storeName: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700">ຊື່-ນາມສະກຸນເຈົ້າຂອງຮ້ານ</label>
                    <input
                      type="text"
                      value={draft.ownerFullName}
                      onChange={(e) => setDraft({ ...draft, ownerFullName: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700">ປະເພດສິນຄ້າທີ່ຂາຍ</label>
                    <input
                      type="text"
                      value={draft.productCategoryText}
                      onChange={(e) =>
                        setDraft({ ...draft, productCategoryText: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 flex items-center gap-1">
                      <Phone className="w-3 h-3 text-sky-600" />
                      <span>ເບີໂທລະສັບ</span>
                    </label>
                    <input
                      type="tel"
                      value={draft.phone}
                      onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl font-mono-tabular"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 flex items-center gap-1">
                      <Mail className="w-3 h-3 text-sky-600" />
                      <span>ອີເມວ (Email)</span>
                    </label>
                    <input
                      type="email"
                      value={draft.email}
                      onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-sky-600" />
                      <span>ແຂວງ</span>
                    </label>
                    <select
                      value={draft.province}
                      onChange={(e) => {
                        const nextProv = e.target.value;
                        const nextDists =
                          LAO_PROVINCE_DISTRICTS.find((p) => p.province === nextProv)
                            ?.districts || [];
                        setDraft({
                          ...draft,
                          province: nextProv,
                          district: nextDists[0] || '',
                        });
                      }}
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl"
                    >
                      {LAO_PROVINCE_DISTRICTS.map((entry) => (
                        <option key={entry.province} value={entry.province}>
                          {entry.province}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700">ເມືອງ</label>
                    <select
                      value={draft.district}
                      onChange={(e) => setDraft({ ...draft, district: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl"
                    >
                      {draftDistricts.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="font-bold text-slate-700">ຊື່ບ້ານ</label>
                    <input
                      type="text"
                      value={draft.village}
                      onChange={(e) => setDraft({ ...draft, village: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Identity Document & Bank Account */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-white border border-sky-200 space-y-3">
                  <p className="font-bold text-sm text-sky-950 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-sky-600" />
                    <span>2. ເອກະສານຢືນຢັນຕົວຕົນ</span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700">ປະເພດເອກະສານ</label>
                      <select
                        value={draft.docType}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            docType: e.target.value as KycDocumentType,
                          })
                        }
                        className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl"
                      >
                        {(Object.keys(DOC_TYPE_LABELS) as KycDocumentType[]).map((key) => (
                          <option key={key} value={key}>
                            {DOC_TYPE_LABELS[key]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700">ເລກເອກະສານ</label>
                      <input
                        type="text"
                        value={draft.docNumber}
                        onChange={(e) => setDraft({ ...draft, docNumber: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-sky-200 rounded-xl font-mono-tabular"
                      />
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-white border border-sky-200 space-y-3">
                  <p className="font-bold text-sm text-sky-950 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-sky-600" />
                    <span>3. ບັນຊີທະນາຄານຮັບເງິນ</span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700">ທະນາຄານ</label>
                      <select
                        value={draft.bankId}
                        onChange={(e) => {
                          const bId = e.target.value as CustomerBankId;
                          const opt = CUSTOMER_BANK_OPTIONS.find((b) => b.id === bId);
                          setDraft({
                            ...draft,
                            bankId: bId,
                            bankName: opt?.shortName || bId,
                          });
                        }}
                        className="w-full px-2.5 py-2 bg-white border border-sky-200 rounded-xl"
                      >
                        {CUSTOMER_BANK_OPTIONS.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.shortName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700">ຊື່ບັນຊີ</label>
                      <input
                        type="text"
                        value={draft.bankAccountName}
                        onChange={(e) =>
                          setDraft({ ...draft, bankAccountName: e.target.value })
                        }
                        className="w-full px-2.5 py-2 bg-white border border-sky-200 rounded-xl"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700">ເລກບັນຊີ</label>
                      <input
                        type="text"
                        value={draft.bankAccountNumber}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            bankAccountNumber: e.target.value.replace(/\D/g, ''),
                          })
                        }
                        className="w-full px-2.5 py-2 bg-white border border-sky-200 rounded-xl font-mono-tabular"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: Historical Document Photos (Click to Zoom + Admin Device Upload Replacement Anytime) */}
              <div className="p-4 rounded-2xl bg-[#F8FCFF] border border-sky-200 space-y-3">
                <p className="font-bold text-sm text-sky-950 flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-sky-600" />
                  <span>
                    4. ຮູບພາບໂລໂກ້ & ເອກະສານຢືນຢັນຕົວຕົນ (ກົດທີ່ຮູບເພື່ອຊູມເບິ່ງ / ແອັດມິນອັບໂຫຼດປ່ຽນຮູບຈາກເຄື່ອງໄດ້ຕະຫຼອດເວລາ)
                  </span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                  {(
                    [
                      { key: 'logoUrl', label: 'ໂລໂກ້ຮ້ານຄ້າ' },
                      { key: 'bannerUrl', label: 'ແບນເນີ/ພື້ນຫຼັງຮ້ານ' },
                      { key: 'docFrontImageUrl', label: 'ດ້ານໜ້າເອກະສານ' },
                      { key: 'docBackImageUrl', label: 'ດ້ານຫຼັງເອກະສານ' },
                      { key: 'docSelfieImageUrl', label: 'ຮູບຄູ່ເອກະສານ' },
                      { key: 'ownerFaceImageUrl', label: 'ໃບໜ້າເຈົ້າຂອງຮ້ານ' },
                    ] as const
                  ).map((item) => {
                    const imgUrl = draft[item.key] || '';
                    return (
                      <div
                        key={item.key}
                        className="p-2.5 rounded-xl bg-white border border-sky-200 flex flex-col gap-2"
                      >
                        <p className="text-[11px] font-bold text-slate-800 truncate">
                          {item.label}
                        </p>
                        {imgUrl ? (
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxImage({ url: imgUrl, caption: item.label })
                            }
                            className="w-full h-32 rounded-lg overflow-hidden border border-sky-100 bg-slate-50 cursor-zoom-in group"
                          >
                            <img
                              src={imgUrl}
                              alt={item.label}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          </button>
                        ) : (
                          <div className="w-full h-32 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-[11px] text-slate-400">
                            ຍັງບໍ່ມີຮູບ
                          </div>
                        )}
                        <label className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 text-[11px] font-bold cursor-pointer">
                          <Upload className="w-3 h-3 shrink-0" />
                          <span>{imgUrl ? 'ປ່ຽນຮູບຈາກເຄື່ອງ' : 'ອັບໂຫຼດຮູບ'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleUploadImageField(item.key, e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section 4: Per-Field Rejection Reasons (Admin can reject specific fields) */}
              <div className="p-4 rounded-2xl bg-rose-50/50 border border-rose-200 space-y-3">
                <p className="font-bold text-sm text-rose-950 flex items-center gap-1.5">
                  <XCircle className="w-4 h-4 text-rose-600" />
                  <span>
                    5. ລະບຸເຫດຜົນການປະຕິເສດແຍກຊ່ອງ (ປະວ່າງໄວ້ຖ້າຊ່ອງນັ້ນຖືກຕ້ອງ — ພິມເຫດຜົນສະເພາະຊ່ອງທີ່ໃຫ້ລູກຄ້າແກ້ໄຂ)
                  </span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {REJECTABLE_FIELDS.map((rf) => (
                    <div key={rf.field} className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700">
                        {rf.label}
                      </label>
                      <input
                        type="text"
                        value={rejectDrafts[rf.field] || ''}
                        onChange={(e) =>
                          setRejectDrafts((prev) => ({
                            ...prev,
                            [rf.field]: e.target.value,
                          }))
                        }
                        placeholder="ເຫດຜົນ (ຖ້າຕ້ອງການປະຕິເສດຊ່ອງນີ້)..."
                        className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${
                          (rejectDrafts[rf.field] || '').trim()
                            ? 'bg-rose-50 border-rose-400 text-rose-900'
                            : 'bg-white border-slate-200'
                        }`}
                      />
                    </div>
                  ))}
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700">
                    ໝາຍເຫດເພີ່ມເຕີມຈາກແອັດມິນ
                  </label>
                  <textarea
                    rows={2}
                    value={adminNoteDraft}
                    onChange={(e) => setAdminNoteDraft(e.target.value)}
                    placeholder="ຂໍ້ຄວາມແນະນຳເພີ່ມເຕີມສົ່ງເຖິງລູກຄ້າ..."
                    className="w-full px-3 py-2 bg-white border border-rose-200 rounded-xl resize-none"
                  />
                </div>
              </div>

              {/* Section 5: Inline Approval Panel (Assign Shop ID & Password) */}
              {showApproveBox && draft.status !== 'approved' && (
                <form
                  onSubmit={handleApproveConfirm}
                  className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-400 space-y-3"
                >
                  <p className="font-extrabold text-sm text-emerald-950 flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-emerald-700" />
                    <span>ກຳນົດລະຫັດຮ້ານຄ້າ (Shop ID) ແລະ ລະຫັດຜ່ານເຂົ້າລະບົບເຈົ້າຂອງຮ້ານ</span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="font-bold text-emerald-900 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-emerald-700" />
                        <span>ລະຫັດຮ້ານຄ້າອັດຕະໂນມັດ (Shop ID — ລັອກອັດຕະໂນມັດ)</span>
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          readOnly
                          value={approveShopCode}
                          className="flex-1 px-3 py-2 bg-slate-100 border border-emerald-300 rounded-xl font-mono-tabular font-extrabold text-emerald-950 cursor-not-allowed select-all"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const t: ShopType =
                              draft.shopType === 'game_topup' ? 'game_topup' : 'general';
                            void fetchGeneratedShopCode(t).then((code) =>
                              setApproveShopCode(code)
                            );
                          }}
                          title="ສຸ່ມລະຫັດໃໝ່"
                          className="px-2.5 py-2 rounded-xl bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-800 cursor-pointer"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-emerald-900">
                        ລະຫັດຜ່ານເຂົ້າລະບົບຮ້ານຄ້າ (ຢ່າງໜ້ອຍ 4 ຕົວອັກສອນ) *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={4}
                        value={approvePassword}
                        onChange={(e) => setApprovePassword(e.target.value)}
                        placeholder="ຕັ້ງລະຫັດຜ່ານໃຫ້ເຈົ້າຂອງຮ້ານ..."
                        className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl font-mono-tabular font-bold"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowApproveBox(false)}
                      className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer"
                    >
                      ຍົກເລີກ
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold shadow-xs cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {busy
                          ? 'ກຳລັງອະນຸມັດ...'
                          : 'ຢືນຢັນອະນຸມັດ & ເປີດຮ້ານຄ້າທັນທີ'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-sky-100 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-100 cursor-pointer"
              >
                ປິດໜ້າຕ່າງ
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-save-guard="true"
                  disabled={busy || !isDraftDirty}
                  onClick={() => void handleSaveEdits()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>ບັນທຶກການແກ້ໄຂ</span>
                </button>

                {draft.status !== 'approved' && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRejectSubmit()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>ປະຕິເສດ</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setShowApproveBox(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>ອະນຸມັດ</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Zoom Lightbox */}
      <ImageLightboxModal
        isOpen={Boolean(lightboxImage)}
        images={lightboxImage ? [lightboxImage] : []}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
};
