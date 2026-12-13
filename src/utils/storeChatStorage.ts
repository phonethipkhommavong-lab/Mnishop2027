import { StoreChatMessage } from '../types/shop';

export const STORE_CHAT_STORAGE_KEY = 'minishop_store_chat_v1';
export const STORE_CHAT_UPDATED_EVENT = 'minishop-store-chat-updated';

export function formatChatTimeLabel(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(
    date.getMinutes()
  ).padStart(2, '0')}`;
}

export function readStoreChatMessages(): StoreChatMessage[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORE_CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoreChatMessage[]) : [];
  } catch {
    return [];
  }
}

export function saveStoreChatMessages(messages: StoreChatMessage[]): void {
  try {
    localStorage.setItem(STORE_CHAT_STORAGE_KEY, JSON.stringify(messages));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(STORE_CHAT_UPDATED_EVENT));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function appendStoreChatMessage(msg: StoreChatMessage): StoreChatMessage[] {
  const existing = readStoreChatMessages();
  const next = [...existing, msg];
  saveStoreChatMessages(next);
  return next;
}
