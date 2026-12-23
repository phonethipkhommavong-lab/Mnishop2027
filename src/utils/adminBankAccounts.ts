import {
  AdminReceivingBankAccount,
  BankAccountSettings,
  CustomerBankId,
} from '../types/shop';
import { sanitizeImageUrl } from './safeImage';

export const MAX_ADMIN_BANK_ACCOUNTS = 4;

export const VALID_ADMIN_BANK_IDS: CustomerBankId[] = [
  'bcel_one',
  'ldb',
  'jdb',
  'indochina',
];

const DEFAULT_OFFICIAL_ACCOUNT_NAME = 'PHONETHIP KHAMMAVONG MR';
const DEFAULT_OFFICIAL_ACCOUNT_NUMBER = '0191213197000';
const DEFAULT_ADMIN_QR_URL =
  '/assets/aistudio/WhatsApp_Image_2026-11-28_at_08.01.45_043ab09f.jpeg';

const LEGACY_SAMPLE_NAMES = new Set(['MINI SHOP LIFESTYLE', 'MINI SHOP']);
const LEGACY_SAMPLE_NUMBERS = new Set(['010120001234567001']);

const VALID_BANK_SET = new Set<string>(VALID_ADMIN_BANK_IDS);

export function getDefaultBankShortName(bankId: CustomerBankId): string {
  switch (bankId) {
    case 'ldb':
      return 'LDB';
    case 'jdb':
      return 'JDB';
    case 'indochina':
      return 'INDOCHINA';
    default:
      return 'BCEL One';
  }
}

export function isValidAdminBankAccount(
  acc: Partial<AdminReceivingBankAccount> | null | undefined
): boolean {
  if (!acc || !acc.bankId || !VALID_BANK_SET.has(acc.bankId)) return false;
  const cleanName = (acc.accountName || '').trim();
  const cleanNum = (acc.accountNumber || '').replace(/[^0-9]/g, '');
  if (!cleanName || cleanNum.length < 6) return false;
  if (
    LEGACY_SAMPLE_NAMES.has(cleanName.toUpperCase()) ||
    LEGACY_SAMPLE_NUMBERS.has(cleanNum)
  ) {
    return false;
  }
  return true;
}

function normalizeSingleAccount(
  raw: Partial<AdminReceivingBankAccount> | null | undefined,
  allowLegacyFallback: boolean
): AdminReceivingBankAccount | null {
  if (!raw) return null;
  const bankId: CustomerBankId =
    raw.bankId && VALID_BANK_SET.has(raw.bankId) ? raw.bankId : 'bcel_one';
  const rawName = (raw.accountName || '').trim();
  const rawNum = (raw.accountNumber || '').replace(/[^0-9]/g, '');
  const isLegacySample =
    LEGACY_SAMPLE_NAMES.has(rawName.toUpperCase()) ||
    LEGACY_SAMPLE_NUMBERS.has(rawNum);

  const accountName =
    !isLegacySample && rawName
      ? rawName
      : allowLegacyFallback
      ? DEFAULT_OFFICIAL_ACCOUNT_NAME
      : '';
  const accountNumber =
    !isLegacySample && rawNum.length >= 6
      ? rawNum
      : allowLegacyFallback
      ? DEFAULT_OFFICIAL_ACCOUNT_NUMBER
      : '';

  if (!accountName || accountNumber.length < 6) {
    return null;
  }

  return {
    bankId,
    bankName: (raw.bankName || '').trim() || getDefaultBankShortName(bankId),
    accountName,
    accountNumber,
    qrCodeImageUrl: sanitizeImageUrl(
      raw.qrCodeImageUrl,
      allowLegacyFallback ? DEFAULT_ADMIN_QR_URL : ''
    ),
    isConfigured: true,
    ...(raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
  };
}

/**
 * Returns the deduplicated, valid bound receiving accounts ordered by
 * VALID_ADMIN_BANK_IDS (BCEL One -> LDB -> JDB -> INDOCHINA), max 4.
 * If settings.accounts is explicitly provided (even empty), it is authoritative.
 */
export function getBoundAdminBankAccounts(
  settings: Partial<BankAccountSettings> | null | undefined
): AdminReceivingBankAccount[] {
  if (!settings) return [];

  const byBank = new Map<CustomerBankId, AdminReceivingBankAccount>();

  if (Array.isArray(settings.accounts)) {
    for (const item of settings.accounts) {
      if (!item || !isValidAdminBankAccount(item)) continue;
      if (item.isConfigured === false) continue;
      const normalized = normalizeSingleAccount(item, false);
      if (normalized && !byBank.has(normalized.bankId)) {
        byBank.set(normalized.bankId, normalized);
      }
    }
  } else {
    const legacy = normalizeSingleAccount(
      {
        bankId: settings.bankId,
        bankName: settings.bankName,
        accountName: settings.accountName || settings.bcelAccountName,
        accountNumber: settings.accountNumber || settings.bcelAccountNumber,
        qrCodeImageUrl: settings.qrCodeImageUrl,
        isConfigured: settings.isConfigured,
        updatedAt: settings.updatedAt,
      },
      false
    );
    if (legacy) {
      byBank.set(legacy.bankId, legacy);
    }
  }

  const ordered: AdminReceivingBankAccount[] = [];
  for (const id of VALID_ADMIN_BANK_IDS) {
    const hit = byBank.get(id);
    if (hit) ordered.push(hit);
    if (ordered.length >= MAX_ADMIN_BANK_ACCOUNTS) break;
  }
  return ordered;
}

/**
 * Normalizes BankAccountSettings supporting both multi-bank `accounts[]`
 * (0 to 4 unique banks) and legacy single-bank objects.
 * NEVER silently re-adds an unbound bank when `raw.accounts` is explicitly provided.
 */
export function normalizeBankSettingsData(
  raw: Partial<BankAccountSettings> | null | undefined
): BankAccountSettings {
  if (raw && Array.isArray(raw.accounts)) {
    const bound = getBoundAdminBankAccounts(raw);
    const primary = bound[0];
    if (!primary) {
      return {
        bankId: 'bcel_one',
        bankName: 'BCEL One',
        accountName: '',
        accountNumber: '',
        qrCodeImageUrl: '',
        isConfigured: false,
        accounts: [],
        updatedAt: raw.updatedAt,
      };
    }
    return {
      bankId: primary.bankId,
      bankName: primary.bankName,
      accountName: primary.accountName,
      accountNumber: primary.accountNumber,
      qrCodeImageUrl: primary.qrCodeImageUrl,
      isConfigured: true,
      accounts: bound,
      updatedAt: raw.updatedAt || primary.updatedAt,
    };
  }

  // Legacy single-bank object or initial empty bootstrap
  const fallbackAllow = !raw || raw.isConfigured !== false;
  const legacySingle = normalizeSingleAccount(
    {
      bankId: raw?.bankId || 'bcel_one',
      bankName: raw?.bankName,
      accountName: raw?.accountName || raw?.bcelAccountName,
      accountNumber: raw?.accountNumber || raw?.bcelAccountNumber,
      qrCodeImageUrl: raw?.qrCodeImageUrl,
      isConfigured: raw?.isConfigured,
      updatedAt: raw?.updatedAt,
    },
    fallbackAllow
  );

  if (!legacySingle) {
    return {
      bankId: 'bcel_one',
      bankName: 'BCEL One',
      accountName: '',
      accountNumber: '',
      qrCodeImageUrl: '',
      isConfigured: false,
      accounts: [],
      updatedAt: raw?.updatedAt,
    };
  }

  return {
    bankId: legacySingle.bankId,
    bankName: legacySingle.bankName,
    accountName: legacySingle.accountName,
    accountNumber: legacySingle.accountNumber,
    qrCodeImageUrl: legacySingle.qrCodeImageUrl,
    isConfigured: true,
    accounts: [legacySingle],
    updatedAt: raw?.updatedAt || legacySingle.updatedAt,
  };
}

export function upsertAdminBankAccount(
  settings: BankAccountSettings,
  nextAccount: AdminReceivingBankAccount
): BankAccountSettings {
  const existing = getBoundAdminBankAccounts(settings);
  const byBank = new Map<CustomerBankId, AdminReceivingBankAccount>();
  for (const acc of existing) {
    byBank.set(acc.bankId, acc);
  }
  const cleanNext: AdminReceivingBankAccount = {
    bankId: nextAccount.bankId,
    bankName:
      (nextAccount.bankName || '').trim() ||
      getDefaultBankShortName(nextAccount.bankId),
    accountName: nextAccount.accountName.trim(),
    accountNumber: nextAccount.accountNumber.replace(/[^0-9]/g, ''),
    qrCodeImageUrl: sanitizeImageUrl(nextAccount.qrCodeImageUrl, ''),
    isConfigured: true,
    updatedAt: nextAccount.updatedAt,
  };

  if (byBank.has(cleanNext.bankId) || byBank.size < MAX_ADMIN_BANK_ACCOUNTS) {
    byBank.set(cleanNext.bankId, cleanNext);
  }

  const ordered: AdminReceivingBankAccount[] = [];
  for (const id of VALID_ADMIN_BANK_IDS) {
    const hit = byBank.get(id);
    if (hit) ordered.push(hit);
    if (ordered.length >= MAX_ADMIN_BANK_ACCOUNTS) break;
  }

  const primary = ordered[0];
  return {
    bankId: primary ? primary.bankId : 'bcel_one',
    bankName: primary ? primary.bankName : 'BCEL One',
    accountName: primary ? primary.accountName : '',
    accountNumber: primary ? primary.accountNumber : '',
    qrCodeImageUrl: primary ? primary.qrCodeImageUrl : '',
    isConfigured: ordered.length > 0,
    accounts: ordered,
    updatedAt: nextAccount.updatedAt || settings.updatedAt,
  };
}

export function removeAdminBankAccount(
  settings: BankAccountSettings,
  bankId: CustomerBankId,
  updatedAt?: string
): BankAccountSettings {
  const remaining = getBoundAdminBankAccounts(settings).filter(
    (acc) => acc.bankId !== bankId
  );
  const primary = remaining[0];
  return {
    bankId: primary ? primary.bankId : 'bcel_one',
    bankName: primary ? primary.bankName : 'BCEL One',
    accountName: primary ? primary.accountName : '',
    accountNumber: primary ? primary.accountNumber : '',
    qrCodeImageUrl: primary ? primary.qrCodeImageUrl : '',
    isConfigured: remaining.length > 0,
    accounts: remaining,
    updatedAt: updatedAt || settings.updatedAt,
  };
}

export function findAdminBankAccountById(
  settings: Partial<BankAccountSettings> | null | undefined,
  bankId?: CustomerBankId | null
): AdminReceivingBankAccount | null {
  const bound = getBoundAdminBankAccounts(settings);
  if (bound.length === 0) return null;
  if (bankId) {
    const exact = bound.find((acc) => acc.bankId === bankId);
    if (exact) return exact;
  }
  return bound[0];
}
