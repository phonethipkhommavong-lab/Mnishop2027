// Global Single-Fire Notification Deduplicator for Mini Shop
// Prevents the same order status update, payment approval, KYC update, or chat message
// from firing multiple popups/sounds across Web Push, server polling, Firestore listeners, and local events.

const STORAGE_KEY = 'minishop_notif_dedup_v2';
const DEFAULT_TTL_MS = 120_000; // 2 minutes for order/system status transitions
const CHAT_TTL_MS = 30_000; // 30 seconds for identical chat message IDs

const memoryRegistry = new Map<string, number>();

/**
 * Maps any channel-specific tag, groupKey, or notification ID into ONE canonical dedup key.
 * Example:
 * - "order-paid-MS123", "email-order-paid-MS123-173...", "order-stage-MS123-packing", "order-MS123-approved"
 *   ALL normalize to -> "order:MS123:approved"
 * - "order-stage-MS123-delivered" & "order-MS123-delivered" -> "order:MS123:delivered"
 * - "chat-sess1-adm-msg-123" & "incoming-chat-sess1-adm-msg-123" -> "chat:sess1:adm-msg-123"
 */
export function canonicalizeNotificationKey(raw: string): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return '';

  // Strip trailing numeric millisecond timestamp suffix (e.g. -1765630000123)
  const withoutTs = cleaned.replace(/-\d{12,15}$/, '');

  // 1. Order payment approved / paid / packing (all triggered by a single approval click)
  const paidMatch = withoutTs.match(
    /^(?:email-)?order-(?:paid|approved)-([A-Za-z0-9_-]+)$/i
  );
  if (paidMatch) {
    return `order:${paidMatch[1]}:approved`;
  }

  // 2. Order payment rejected
  const rejectMatch = withoutTs.match(
    /^(?:email-)?order-rejected-([A-Za-z0-9_-]+)$/i
  );
  if (rejectMatch) {
    return `order:${rejectMatch[1]}:rejected`;
  }

  // 3. Order fulfillment stage updates: order-stage-{orderId}-{stage} or order-{orderId}-{stage}
  const stageMatch = withoutTs.match(
    /^order-(?:stage-)?([A-Za-z0-9_-]+)-(approved|paid|packing|shipping|delivered|cancelled|rejected)$/i
  );
  if (stageMatch) {
    const orderId = stageMatch[1];
    const rawStage = stageMatch[2].toLowerCase();
    const normalizedStage =
      rawStage === 'paid' || rawStage === 'packing' ? 'approved' : rawStage;
    return `order:${orderId}:${normalizedStage}`;
  }

  // 4. KYC approve/reject
  const kycMatch = withoutTs.match(
    /^(?:email-)?kyc-(approved|rejected)-([A-Za-z0-9_-]+)$/i
  );
  if (kycMatch) {
    return `kyc:${kycMatch[2]}:${kycMatch[1].toLowerCase()}`;
  }
  const kycRevMatch = withoutTs.match(
    /^kyc-([A-Za-z0-9_-]+)-(approved|rejected)$/i
  );
  if (kycRevMatch) {
    return `kyc:${kycRevMatch[1]}:${kycRevMatch[2].toLowerCase()}`;
  }

  // 5. Chat messages (match Web Push tag "chat-{sessionId}-{msgId}" with foreground "incoming-chat-{sessionId}-{msgId}")
  const chatMatch = cleaned.match(/^(?:incoming-)?chat-([^:]+)$/i);
  if (chatMatch) {
    return `chat:${chatMatch[1]}`;
  }

  return `evt:${withoutTs.toLowerCase()}`;
}

function readStorageMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function writeStorageMap(map: Record<string, number>): void {
  if (typeof window === 'undefined') return;
  try {
    const now = Date.now();
    const pruned: Record<string, number> = {};
    const entries = Object.entries(map)
      .filter(([, ts]) => typeof ts === 'number' && now - ts < 300_000)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 120);
    for (const [k, v] of entries) {
      pruned[k] = v;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pruned));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Atomically claims a notification event key.
 * Returns true ONLY on the first occurrence within ttlMs; returns false for all duplicates.
 */
export function claimNotificationEventOnce(rawKey: string, ttlMs?: number): boolean {
  const key = canonicalizeNotificationKey(rawKey);
  if (!key) return true;

  const effectiveTtl =
    ttlMs ?? (key.startsWith('chat:') ? CHAT_TTL_MS : DEFAULT_TTL_MS);
  const now = Date.now();

  const memTs = memoryRegistry.get(key);
  if (typeof memTs === 'number' && now - memTs < effectiveTtl) {
    return false;
  }

  const stored = readStorageMap();
  const storedTs = stored[key];
  if (typeof storedTs === 'number' && now - storedTs < effectiveTtl) {
    memoryRegistry.set(key, storedTs);
    return false;
  }

  memoryRegistry.set(key, now);
  stored[key] = now;
  writeStorageMap(stored);
  return true;
}

/**
 * Marks a notification key as already delivered (e.g. when received via Web Push)
 * without emitting anything, so subsequent polling/Firestore listeners stay silent.
 */
export function markNotificationEventHandled(rawKey: string): void {
  const key = canonicalizeNotificationKey(rawKey);
  if (!key) return;
  const now = Date.now();
  memoryRegistry.set(key, now);
  const stored = readStorageMap();
  stored[key] = now;
  writeStorageMap(stored);
}
