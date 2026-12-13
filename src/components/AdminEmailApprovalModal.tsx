import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  MailCheck,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X,
  XCircle,
} from 'lucide-react';
import { AppLanguage, WorkspaceConfig } from '../types/shop';
import {
  AdminApprovalPreview,
  AdminSessionState,
  approveAdminApprovalRequest,
  previewAdminApprovalRequest,
  recordAdminApprovalSheet,
  rejectAdminApprovalRequest,
} from '../services/adminAuthService';
import { auth, getAccessToken, googleSignIn } from '../services/firebaseAuth';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../services/firebaseDb';
import {
  appendApprovedAdminToSheet,
  createMiniShopSpreadsheet,
  sendAdminApprovedConfirmationGmail,
} from '../services/googleWorkspace';

interface AdminEmailApprovalModalProps {
  approvalToken: string | null;
  approvalRequestId?: string | null;
  language: AppLanguage;
  workspaceConfig: WorkspaceConfig;
  onUpdateWorkspaceSheet: (meta: {
    spreadsheetId: string;
    title: string;
    spreadsheetUrl: string;
  }) => void;
  onApprovedSession: (
    session: AdminSessionState,
    summary: { gmailSent: boolean; sheetSaved: boolean; spreadsheetUrl?: string }
  ) => void;
  onClose: () => void;
}

export const AdminEmailApprovalModal: React.FC<AdminEmailApprovalModalProps> = ({
  approvalToken,
  approvalRequestId,
  language,
  workspaceConfig,
  onUpdateWorkspaceSheet,
  onApprovedSession,
  onClose,
}) => {
  const [preview, setPreview] = useState<AdminApprovalPreview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSigningInOwner, setIsSigningInOwner] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedState, setCompletedState] = useState<{
    session: AdminSessionState;
    sheetSaved: boolean;
    gmailSent: boolean;
    spreadsheetUrl?: string;
    warning?: string;
  } | null>(null);
  const [rejectedDone, setRejectedDone] = useState(false);

  const isTh = language === 'th';

  useEffect(() => {
    if (!approvalToken) return;
    let active = true;
    setIsLoading(true);
    setError(null);
    setCompletedState(null);
    setRejectedDone(false);

    previewAdminApprovalRequest(approvalToken, approvalRequestId)
      .then((res) => {
        if (!active) return;
        setPreview(res);
      })
      .catch((err) => {
        if (!active) return;
        setPreview({
          valid: false,
          error:
            err instanceof Error
              ? err.message
              : 'ไม่สามารถโหลดข้อมูลคำขออนุมัติได้',
        });
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [approvalToken, approvalRequestId]);

  if (!approvalToken) return null;

  const acquireOwnerWorkspaceCredentials = async (): Promise<{
    idToken: string;
    accessToken: string;
    email: string;
  }> => {
    const existingToken = getAccessToken();
    const existingUser = auth.currentUser;
    if (
      existingToken &&
      existingUser &&
      existingUser.emailVerified &&
      existingUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL
    ) {
      const idToken = await existingUser.getIdToken(true);
      return {
        idToken,
        accessToken: existingToken,
        email: existingUser.email.toLowerCase(),
      };
    }
    const { user, accessToken } = await googleSignIn();
    const idToken = await user.getIdToken(true);
    return {
      idToken,
      accessToken,
      email: (user.email || BOOTSTRAPPED_ADMIN_EMAIL).toLowerCase(),
    };
  };

  const handleOwnerSignInToPreview = async () => {
    if (!approvalToken) return;
    setError(null);
    setIsSigningInOwner(true);
    try {
      const { user } = await googleSignIn();
      if (
        !user.emailVerified ||
        user.email?.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL
      ) {
        setError(
          `กรุณาเลือกบัญชี Google เจ้าของเว็บไซต์ (${BOOTSTRAPPED_ADMIN_EMAIL}) เพื่อตรวจสอบและอนุมัติคำขอ`
        );
        return;
      }
      const nextPreview = await previewAdminApprovalRequest(
        approvalToken,
        approvalRequestId || preview?.requestId
      );
      setPreview(nextPreview);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถเข้าสู่ระบบด้วยบัญชี Google เจ้าของเว็บได้ กรุณาลองใหม่'
      );
    } finally {
      setIsSigningInOwner(false);
    }
  };

  const handleApprove = async () => {
    if (!approvalToken || !preview?.valid) return;
    setError(null);
    setIsApproving(true);
    try {
      const { idToken, accessToken, email } = await acquireOwnerWorkspaceCredentials();
      const session = await approveAdminApprovalRequest({
        token: approvalToken,
        requestId: approvalRequestId || preview.requestId,
        idToken,
        spreadsheetId: workspaceConfig.spreadsheetId || undefined,
        spreadsheetUrl: workspaceConfig.spreadsheetUrl || undefined,
      });

      const approvedAtStr = new Date(session.approvedAt || Date.now()).toLocaleString('th-TH');
      let sheetSaved = false;
      let gmailSent = false;
      let targetSheetId = workspaceConfig.spreadsheetId || '';
      let targetSheetUrl = workspaceConfig.spreadsheetUrl || '';
      const warnings: string[] = [];

      // 1) Save approved admin profile to Google Sheets (Admins tab)
      try {
        if (!targetSheetId) {
          const created = await createMiniShopSpreadsheet(accessToken);
          targetSheetId = created.spreadsheetId;
          targetSheetUrl = created.spreadsheetUrl;
          onUpdateWorkspaceSheet({
            spreadsheetId: created.spreadsheetId,
            title: created.title,
            spreadsheetUrl: created.spreadsheetUrl,
          });
        }
        await appendApprovedAdminToSheet(accessToken, targetSheetId, {
          adminId: session.adminId || preview.adminId || '',
          phone: session.phone || preview.phone || '',
          approvedByEmail: session.approvedByEmail || email,
          approvedAt: approvedAtStr,
        });
        sheetSaved = true;
        await recordAdminApprovalSheet({
          spreadsheetId: targetSheetId,
          spreadsheetUrl: targetSheetUrl || undefined,
        });
      } catch (sheetErr) {
        warnings.push(
          sheetErr instanceof Error
            ? `Google Sheets: ${sheetErr.message}`
            : 'ไม่สามารถเขียนข้อมูลลง Google Sheets ได้ในขณะนี้'
        );
      }

      // 2) Send approval confirmation & backup email to Owner Gmail
      try {
        await sendAdminApprovedConfirmationGmail(
          accessToken,
          preview.ownerEmail || BOOTSTRAPPED_ADMIN_EMAIL,
          {
            adminId: session.adminId || preview.adminId || '',
            phone: session.phone || preview.phone || '',
            approvedByEmail: session.approvedByEmail || email,
            approvedAt: approvedAtStr,
            spreadsheetUrl: targetSheetUrl || undefined,
          }
        );
        gmailSent = true;
      } catch (mailErr) {
        warnings.push(
          mailErr instanceof Error
            ? `Gmail: ${mailErr.message}`
            : 'ไม่สามารถส่งอีเมลยืนยันผ่าน Gmail ได้ในขณะนี้'
        );
      }

      setCompletedState({
        session,
        sheetSaved,
        gmailSent,
        spreadsheetUrl: targetSheetUrl || undefined,
        warning: warnings.length > 0 ? warnings.join(' · ') : undefined,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถอนุมัติคำขอได้ กรุณาตรวจสอบบัญชี Google เจ้าของเว็บแล้วลองใหม่'
      );
    } finally {
      setIsApproving(false);
    }
  };

  const handleReject = async () => {
    if (!approvalToken || !preview?.valid) return;
    setError(null);
    setIsRejecting(true);
    try {
      const { idToken } = await acquireOwnerWorkspaceCredentials();
      await rejectAdminApprovalRequest({
        token: approvalToken,
        requestId: approvalRequestId || preview.requestId,
        idToken,
      });
      setRejectedDone(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถปฏิเสธคำขอได้ กรุณาลองใหม่'
      );
    } finally {
      setIsRejecting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-sky-950/75 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Email Approval"
    >
      <div className="w-full max-w-lg bg-white border border-sky-200 rounded-3xl shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-5 bg-sky-950 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
              <MailCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold truncate">
                {isTh
                  ? 'ยืนยันอนุมัติสิทธิ์แอดมินผ่านอีเมล'
                  : 'ຢືນຢັນອະນຸມັດສິດແອັດມິນຜ່ານອີເມວ'}
              </h2>
              <p className="text-xs text-sky-300 truncate">
                {preview?.ownerEmail || BOOTSTRAPPED_ADMIN_EMAIL}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-sky-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {isLoading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-slate-600">
              <Loader2 className="w-7 h-7 animate-spin text-sky-600" />
              <p className="text-sm font-medium">
                {isTh ? 'กำลังตรวจสอบคำขออนุมัติ...' : 'ກຳລັງກວດສອບຄຳຂໍອະນຸມັດ...'}
              </p>
            </div>
          ) : completedState ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1 text-sm">
                  <p className="font-bold text-emerald-950">
                    {isTh
                      ? 'อนุมัติและบันทึกสิทธิ์แอดมินสำเร็จแล้ว!'
                      : 'ອະນຸມັດ ແລະ ບັນທຶກສິດແອັດມິນສຳເລັດແລ້ວ!'}
                  </p>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    {isTh
                      ? 'ต่อจากนี้คุณสามารถล็อกอินเข้าโหมดแอดมินได้ทุกครั้งทุกเมื่อ เพียงใส่เลขไอดีแอดมินหรือเบอร์โทรศัพท์พร้อมรหัสผ่านที่ตั้งไว้'
                      : 'ຕໍ່ຈາກນີ້ທ່ານສາມາດລັອກອິນເຂົ້າໂໝດແອັດມິນໄດ້ທຸກຄັ້ງ ພຽງປ້ອນເລກໄອດີ ຫຼື ເບີໂທ ພ້ອມລະຫັດຜ່ານທີ່ຕັ້ງໄວ້'}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Admin ID</span>
                  <span className="font-bold font-mono-tabular text-sky-950">
                    {completedState.session.adminId}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">เบอร์โทรศัพท์</span>
                  <span className="font-bold font-mono-tabular text-sky-950">
                    {completedState.session.phone}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-200 space-y-1.5">
                  <div className="flex items-center gap-2 text-emerald-700 font-medium">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>บันทึกสิทธิ์แอดมินบนระบบเซิร์ฟเวอร์แล้ว</span>
                  </div>
                  <div
                    className={`flex items-center gap-2 font-medium ${
                      completedState.sheetSaved ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    <FileSpreadsheet className="w-4 h-4 shrink-0" />
                    <span>
                      {completedState.sheetSaved
                        ? 'บันทึกข้อมูลแอดมินลง Google Sheets (แท็บ Admins) แล้ว'
                        : 'ยังไม่ได้เขียนลง Google Sheets (สามารถซิงก์ใหม่ในโหมดแอดมินได้)'}
                    </span>
                  </div>
                  <div
                    className={`flex items-center gap-2 font-medium ${
                      completedState.gmailSent ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    <MailCheck className="w-4 h-4 shrink-0" />
                    <span>
                      {completedState.gmailSent
                        ? 'ส่งบันทึกยืนยันเข้า Gmail เจ้าของเว็บเรียบร้อยแล้ว'
                        : 'ยังไม่ได้ส่งอีเมลยืนยันเข้า Gmail'}
                    </span>
                  </div>
                </div>
              </div>

              {completedState.spreadsheetUrl &&
                completedState.spreadsheetUrl.startsWith('https://') && (
                <a
                  href={completedState.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>เปิดดูข้อมูลแอดมินใน Google Sheets</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}

              {completedState.warning && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  {completedState.warning}
                </p>
              )}

              <button
                type="button"
                onClick={() =>
                  onApprovedSession(completedState.session, {
                    gmailSent: completedState.gmailSent,
                    sheetSaved: completedState.sheetSaved,
                    spreadsheetUrl: completedState.spreadsheetUrl,
                  })
                }
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-sky-950 hover:bg-sky-900 rounded-xl transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>เข้าสู่ระบบหลังบ้านแอดมินทันที</span>
              </button>
            </div>
          ) : rejectedDone ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-3">
                <XCircle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1 text-sm">
                  <p className="font-bold text-rose-950">ปฏิเสธคำขออนุมัติเรียบร้อยแล้ว</p>
                  <p className="text-xs text-rose-800">
                    คำขอนี้ถูกยกเลิกและไม่สามารถใช้เข้าสู่ระบบแอดมินได้
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full px-5 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          ) : preview?.requiresOwnerSignIn ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 space-y-2 text-xs text-sky-950 leading-relaxed">
                <p className="font-bold text-sm">
                  ยืนยันบัญชี Google เจ้าของเว็บเพื่อเปิดดูและอนุมัติคำขอ
                </p>
                <p>
                  เพื่อความปลอดภัยของระบบ กรุณาเข้าสู่ระบบด้วยอีเมลเจ้าของเว็บ{' '}
                  <strong className="font-mono-tabular">
                    {preview.ownerEmail || BOOTSTRAPPED_ADMIN_EMAIL}
                  </strong>{' '}
                  เพื่อตรวจสอบเลขไอดีแอดมินและกดยืนยันบันทึกลง Gmail + Google Sheets
                </p>
              </div>

              {error && (
                <div className="flex items-start gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="button"
                disabled={isSigningInOwner}
                onClick={handleOwnerSignInToPreview}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-sky-950 hover:bg-sky-900 disabled:bg-slate-400 rounded-xl transition-colors"
              >
                {isSigningInOwner ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>กำลังยืนยันบัญชี Google เจ้าของเว็บ...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-300" />
                    <span>เข้าสู่ระบบ Google เจ้าของเว็บเพื่อตรวจสอบคำขอ</span>
                  </>
                )}
              </button>
            </div>
          ) : !preview?.valid ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3">
                <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1 text-sm">
                  <p className="font-bold text-amber-950">
                    {preview?.status === 'approved'
                      ? 'คำขอนี้ได้รับการอนุมัติไปแล้ว'
                      : preview?.status === 'rejected'
                        ? 'คำขอนี้ถูกปฏิเสธไปแล้ว'
                        : preview?.status === 'expired'
                          ? 'ลิงก์คำขออนุมัติหมดอายุแล้ว'
                          : 'ไม่พบคำขออนุมัติ'}
                  </p>
                  <p className="text-xs text-amber-800">
                    {preview?.status === 'approved'
                      ? 'คุณสามารถกดเข้าสู่ระบบแอดมินด้วยเลขไอดีหรือเบอร์โทรและรหัสผ่านได้ทันที'
                      : preview?.error || 'กรุณาส่งคำขออนุมัติใหม่อีกครั้งจากหน้าเข้าสู่ระบบแอดมิน'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full px-5 py-2.5 text-sm font-semibold text-white bg-sky-950 hover:bg-sky-900 rounded-xl transition-colors"
              >
                กลับไปหน้าเข้าสู่ระบบ
              </button>
            </div>
          ) : (
            <>
              <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 space-y-2.5">
                <p className="text-xs font-bold text-sky-950">
                  รายละเอียดคำขอลงทะเบียน/อนุมัติสิทธิ์แอดมิน:
                </p>
                <div className="grid grid-cols-1 gap-2 text-xs">
                  <div className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-sky-100">
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <BadgeCheck className="w-3.5 h-3.5 text-sky-600" />
                      เลขไอดี (Admin ID)
                    </span>
                    <span className="font-bold font-mono-tabular text-sky-950">
                      {preview.adminId}
                    </span>
                  </div>
                  <div className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-sky-100">
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <Smartphone className="w-3.5 h-3.5 text-sky-600" />
                      เบอร์โทรศัพท์
                    </span>
                    <span className="font-bold font-mono-tabular text-sky-950">
                      {preview.phone}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 leading-relaxed space-y-1">
                <p className="font-bold">
                  ยืนยันการบันทึกข้อมูลแอดมินไปยัง Gmail และ Google Sheets:
                </p>
                <p>
                  เมื่อคุณกด <strong>“ยืนยันอนุมัติ”</strong> ระบบจะยืนยันบัญชี Google เจ้าของเว็บ (
                  <span className="font-mono-tabular">{preview.ownerEmail}</span>) แล้วบันทึกข้อมูลแอดมินนี้ลง
                  <strong> Google Sheets (แท็บ Admins)</strong> พร้อมส่งบันทึกยืนยันเข้า
                  <strong> Gmail</strong> (ไม่บันทึกรหัสผ่านแบบเปิดเผย) เพื่อให้คุณล็อกอินได้ทุกครั้งด้วยเลขไอดีหรือเบอร์โทร
                </p>
              </div>

              {error && (
                <div className="flex items-start gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isApproving || isRejecting}
                  onClick={handleReject}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-60 rounded-xl transition-colors"
                >
                  {isRejecting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <XCircle className="w-4 h-4" />
                  )}
                  <span>ปฏิเสธคำขอนี้</span>
                </button>

                <button
                  type="button"
                  disabled={isApproving || isRejecting}
                  onClick={handleApprove}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-xl transition-colors shadow-xs"
                >
                  {isApproving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>ยืนยันอนุมัติ & บันทึก</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
