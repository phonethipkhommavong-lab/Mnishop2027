import {
  AdminExpenseRecord,
  AppLanguage,
  AppNotification,
  BankAccountSettings,
  CartItem,
  CustomerProfile,
  OrderRecord,
  Product,
  StoreChatMessage,
  StoreProfile,
} from '../types/shop';

import { getAdminAuthHeaders } from './adminAuthService';

// In-memory customer session token fallback for mobile browsers / in-app webviews that restrict cookies
// (Never stored in localStorage or sessionStorage)
let inMemoryCustomerToken: string | null = null;

function getCustomerAuthHeaders(includeJson = true): HeadersInit {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (inMemoryCustomerToken) {
    headers['X-Customer-Token'] = inMemoryCustomerToken;
  }
  return headers;
}

export interface SyncedAccountState {
  cart: CartItem[];
  welcomeCouponClaimed: boolean;
  language: AppLanguage;
  notifications: AppNotification[];
}

export interface SharedStorefrontSnapshot {
  stores?: StoreProfile[];
  products?: Product[];
  bankSettings?: BankAccountSettings;
  chats?: Record<string, StoreChatMessage[]>;
}

export interface CustomerSessionSnapshot {
  authenticated: boolean;
  token?: string;
  profile?: CustomerProfile;
  accountState?: SyncedAccountState;
  orders?: OrderRecord[];
  shared?: SharedStorefrontSnapshot;
}

export interface AdminFullSyncSnapshot {
  customers: CustomerProfile[];
  orders: OrderRecord[];
  shared: SharedStorefrontSnapshot;
  adminExpenses?: AdminExpenseRecord[];
}

async function parseResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchCustomerSessionSnapshot(): Promise<CustomerSessionSnapshot> {
  const res = await fetch('/api/customer/session', {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers: getCustomerAuthHeaders(false),
  });
  return parseResponse<CustomerSessionSnapshot>(res);
}

export async function registerCustomerOnServer(payload: {
  fullName: string;
  phone: string;
  password: string;
  avatarUrl?: string;
  language?: AppLanguage;
}): Promise<CustomerSessionSnapshot> {
  const res = await fetch('/api/customer/register', {
    method: 'POST',
    credentials: 'include',
    headers: getCustomerAuthHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await parseResponse<CustomerSessionSnapshot>(res);
  if (typeof data.token === 'string' && data.token) {
    inMemoryCustomerToken = data.token;
  }
  return data;
}

export async function loginCustomerOnServer(payload: {
  phone: string;
  password: string;
  localFallbackProfile?: CustomerProfile;
  localFallbackState?: SyncedAccountState;
  localFallbackOrders?: OrderRecord[];
}): Promise<CustomerSessionSnapshot> {
  const res = await fetch('/api/customer/login', {
    method: 'POST',
    credentials: 'include',
    headers: getCustomerAuthHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = await parseResponse<CustomerSessionSnapshot>(res);
  if (typeof data.token === 'string' && data.token) {
    inMemoryCustomerToken = data.token;
  }
  return data;
}

export async function logoutCustomerOnServer(): Promise<void> {
  const headers = getCustomerAuthHeaders(false);
  inMemoryCustomerToken = null;
  await fetch('/api/customer/logout', {
    method: 'POST',
    credentials: 'include',
    headers,
  }).catch(() => {});
}

export async function syncCustomerAccountToServer(payload: {
  profile?: CustomerProfile;
  accountState?: SyncedAccountState;
}): Promise<void> {
  await fetch('/api/customer/sync', {
    method: 'PUT',
    credentials: 'include',
    headers: getCustomerAuthHeaders(true),
    body: JSON.stringify(payload),
  }).catch(() => {});
}

export async function upsertCustomerOrderOnServer(
  order: OrderRecord
): Promise<void> {
  await fetch('/api/customer/orders', {
    method: 'POST',
    credentials: 'include',
    headers: getCustomerAuthHeaders(true),
    body: JSON.stringify({ order }),
  }).catch(() => {});
}

export async function deleteUnpaidOrderOnServer(orderId: string): Promise<void> {
  await fetch(`/api/customer/orders/${encodeURIComponent(orderId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: getCustomerAuthHeaders(false),
  }).catch(() => {});
}

export async function fetchAdminFullSyncSnapshot(): Promise<AdminFullSyncSnapshot | null> {
  const res = await fetch('/api/admin/sync', {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers: getAdminAuthHeaders(false),
  });
  if (!res.ok) return null;
  return (await res.json()) as AdminFullSyncSnapshot;
}

export async function syncAdminOrderToServer(order: OrderRecord): Promise<void> {
  await fetch(`/api/admin/orders/${encodeURIComponent(order.orderId)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: getAdminAuthHeaders(true),
    body: JSON.stringify({ order }),
  }).catch(() => {});
}

export async function syncAdminStorefrontToServer(
  shared: SharedStorefrontSnapshot
): Promise<void> {
  await fetch('/api/admin/storefront', {
    method: 'PUT',
    credentials: 'include',
    headers: getAdminAuthHeaders(true),
    body: JSON.stringify(shared),
  }).catch(() => {});
}

export async function resetCustomerPasswordOnServer(
  customerId: string,
  newPassword: string
): Promise<void> {
  await fetch(
    `/api/admin/customers/${encodeURIComponent(customerId)}/reset-password`,
    {
      method: 'POST',
      credentials: 'include',
      headers: getAdminAuthHeaders(true),
      body: JSON.stringify({ newPassword }),
    }
  ).catch(() => {});
}

export async function addAdminExpenseOnServer(
  expense: AdminExpenseRecord
): Promise<void> {
  await fetch('/api/admin/expenses', {
    method: 'POST',
    credentials: 'include',
    headers: getAdminAuthHeaders(true),
    body: JSON.stringify(expense),
  }).catch(() => {});
}

export async function deleteAdminExpenseOnServer(
  expenseId: string
): Promise<void> {
  await fetch(`/api/admin/expenses/${encodeURIComponent(expenseId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: getAdminAuthHeaders(false),
  }).catch(() => {});
}
