export type MiniShopPortalMode = 'customer' | 'admin' | 'shop' | 'rider';

export const ADMIN_PORTAL_PRODUCTION_ORIGIN = 'https://admin.minishoplaos.net';
export const CUSTOMER_PORTAL_PRODUCTION_ORIGIN = 'https://www.minishoplaos.net';

function normalizeHost(hostname: string): string {
  return String(hostname || '').trim().toLowerCase();
}

/**
 * Detects whether the current browser URL belongs to the dedicated Admin Portal:
 *  - Dedicated subdomain: `admin.minishoplaos.net`, `admin.localhost`, `admin-*.vercel.app`
 *  - Transition / local path: `/admin` or `/admin/...`
 *  - Preview query flag: `?portal=admin`
 */
export function isAdminPortalLocation(
  loc: Pick<Location, 'hostname' | 'pathname' | 'search'> | undefined =
    typeof window !== 'undefined' ? window.location : undefined
): boolean {
  if (!loc) return false;
  const host = normalizeHost(loc.hostname);
  const path = String(loc.pathname || '').toLowerCase();

  if (
    host === 'admin.minishoplaos.net' ||
    host.startsWith('admin.') ||
    /^admin[-.]/.test(host)
  ) {
    return true;
  }

  if (path === '/admin' || path.startsWith('/admin/')) {
    return true;
  }

  try {
    const params = new URLSearchParams(loc.search || '');
    if ((params.get('portal') || '').trim().toLowerCase() === 'admin') {
      return true;
    }
  } catch {
    // ignore malformed search string
  }

  return false;
}

/**
 * Resolves the active portal mode for the 4-portal architecture.
 * Currently activates `'admin'` vs `'customer'`; `'shop'` and `'rider'`
 * will be enabled in their dedicated chats without cross-portal regressions.
 */
export function detectPortalMode(
  loc: Pick<Location, 'hostname' | 'pathname' | 'search'> | undefined =
    typeof window !== 'undefined' ? window.location : undefined
): MiniShopPortalMode {
  if (isAdminPortalLocation(loc)) {
    return 'admin';
  }
  return 'customer';
}

export function isDedicatedAdminSubdomain(
  loc: Pick<Location, 'hostname'> | undefined =
    typeof window !== 'undefined' ? window.location : undefined
): boolean {
  if (!loc) return false;
  const host = normalizeHost(loc.hostname);
  return (
    host === 'admin.minishoplaos.net' ||
    host.startsWith('admin.') ||
    /^admin[-.]/.test(host)
  );
}

/**
 * Returns the storefront URL for opening the Customer site from the Admin Portal.
 */
export function getCustomerStorefrontUrl(): string {
  if (typeof window === 'undefined') return CUSTOMER_PORTAL_PRODUCTION_ORIGIN;
  const host = normalizeHost(window.location.hostname);
  if (host.endsWith('minishoplaos.net')) {
    return CUSTOMER_PORTAL_PRODUCTION_ORIGIN;
  }
  return `${window.location.origin}/`;
}
