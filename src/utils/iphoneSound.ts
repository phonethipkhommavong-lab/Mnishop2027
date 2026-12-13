// Custom Mini Shop Notification Sound (/assets/sounds/notification_tritone.mp3)
// Plays the exact TikTok iPhone Tri-tone audio file across all in-app notifications & status updates,
// with preloaded AudioBuffer (instant iOS/Android playback) + HTMLAudioElement fallback.

const SOUND_PREF_KEY = 'minishop_iphone_notif_sound_v1';
export const NOTIFICATION_SOUND_URL = '/assets/sounds/notification_tritone.mp3';

let sharedAudioCtx: AudioContext | null = null;
let decodedAudioBuffer: AudioBuffer | null = null;
let audioFetchPromise: Promise<AudioBuffer | null> | null = null;
let fallbackAudioEl: HTMLAudioElement | null = null;
let hasUserGestureUnlocked = false;

function canStartAudioContext(): boolean {
  if (hasUserGestureUnlocked) return true;
  if (typeof navigator !== 'undefined') {
    const activation = (
      navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }
    ).userActivation;
    if (activation && activation.hasBeenActive) {
      hasUserGestureUnlocked = true;
      return true;
    }
  }
  return false;
}

function getAudioContext(allowCreate = true): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    if (!allowCreate || !canStartAudioContext()) return null;
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

function ensureFallbackAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!fallbackAudioEl) {
    const el = new Audio(NOTIFICATION_SOUND_URL);
    el.preload = 'auto';
    el.volume = 0.95;
    fallbackAudioEl = el;
  }
  return fallbackAudioEl;
}

async function preloadDecodedAudioBuffer(
  ctx: AudioContext
): Promise<AudioBuffer | null> {
  if (decodedAudioBuffer) return decodedAudioBuffer;
  if (!audioFetchPromise) {
    audioFetchPromise = fetch(NOTIFICATION_SOUND_URL)
      .then((res) => {
        if (!res.ok) throw new Error('Audio fetch failed');
        return res.arrayBuffer();
      })
      .then((arrayBuf) => ctx.decodeAudioData(arrayBuf.slice(0)))
      .then((buffer) => {
        decodedAudioBuffer = buffer;
        return buffer;
      })
      .catch(() => {
        audioFetchPromise = null;
        return null;
      });
  }
  return audioFetchPromise;
}

function playDecodedBuffer(ctx: AudioContext, buffer: AudioBuffer): void {
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.95, ctx.currentTime);
  source.buffer = buffer;
  source.connect(gain);
  gain.connect(ctx.destination);
  source.start(0);
}

function playFallbackHtmlAudio(): boolean {
  try {
    const base = ensureFallbackAudioElement();
    if (!base) return false;
    // Clone or reset currentTime so rapid back-to-back notifications both ring cleanly
    const player = base.paused ? base : (base.cloneNode(true) as HTMLAudioElement);
    player.currentTime = 0;
    player.volume = 0.95;
    const p = player.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {});
    }
    return true;
  } catch {
    return false;
  }
}

export function isNotificationSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_PREF_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_PREF_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
}

export function unlockNotificationAudio(): void {
  hasUserGestureUnlocked = true;
  try {
    const ctx = getAudioContext(true);
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      void preloadDecodedAudioBuffer(ctx);
    }
    ensureFallbackAudioElement();
  } catch {
    // ignore audio unlock errors
  }
}

let lastSoundPlayedAt = 0;
const SOUND_COOLDOWN_MS = 1500;

/**
 * Plays the custom notification sound (/assets/sounds/notification_tritone.mp3)
 * for all order updates, status changes, chat alerts, and in-app notifications.
 */
export function playIphoneNotificationSound(force = false): void {
  if (!force && !isNotificationSoundEnabled()) return;
  const now = Date.now();
  if (!force && now - lastSoundPlayedAt < SOUND_COOLDOWN_MS) {
    return;
  }
  lastSoundPlayedAt = now;

  try {
    if (force) {
      hasUserGestureUnlocked = true;
    }

    const ctx = getAudioContext(true);
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      if (decodedAudioBuffer) {
        playDecodedBuffer(ctx, decodedAudioBuffer);
        return;
      }
      // Play via HTMLAudioElement immediately while decoding AudioBuffer in parallel for next time
      void preloadDecodedAudioBuffer(ctx);
      if (playFallbackHtmlAudio()) {
        return;
      }
      // If HTMLAudioElement couldn't start yet, play as soon as AudioBuffer decodes
      void preloadDecodedAudioBuffer(ctx).then((buf) => {
        if (buf) {
          playDecodedBuffer(ctx, buf);
        }
      });
      return;
    }

    playFallbackHtmlAudio();
  } catch {
    // Ignore playback errors when autoplay policy blocks before interaction
  }
}
