// Authentic iPhone-style Notification Chime (iOS Tri-tone / Note inspired)
// Synthesized via Web Audio API so it works reliably offline with zero external audio assets.

const SOUND_PREF_KEY = 'minishop_iphone_notif_sound_v1';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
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
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  } catch {
    // ignore audio unlock errors
  }
}

/**
 * Plays a crisp, glassy 3-note iPhone Tri-tone chime (Bb5 -> D6 -> F6 with bell overtone).
 */
export function playIphoneNotificationSound(force = false): void {
  if (!force && !isNotificationSoundEnabled()) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime + 0.015;
    // Iconic iOS Tri-tone frequencies: Bb5 (932.33 Hz) -> D6 (1174.66 Hz) -> F6 (1396.91 Hz)
    const notes = [
      { freq: 932.33, start: 0, duration: 0.2 },
      { freq: 1174.66, start: 0.135, duration: 0.2 },
      { freq: 1396.91, start: 0.27, duration: 0.42 },
    ];

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.32, now);
    masterGain.connect(ctx.destination);

    notes.forEach(({ freq, start, duration }) => {
      const t0 = now + start;

      // Primary pure sine bell body
      const oscMain = ctx.createOscillator();
      const gainMain = ctx.createGain();
      oscMain.type = 'sine';
      oscMain.frequency.setValueAtTime(freq, t0);

      gainMain.gain.setValueAtTime(0.0001, t0);
      gainMain.gain.linearRampToValueAtTime(0.75, t0 + 0.012);
      gainMain.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);

      oscMain.connect(gainMain);
      gainMain.connect(masterGain);

      oscMain.start(t0);
      oscMain.stop(t0 + duration + 0.02);

      // Subtle harmonic shimmer (2x frequency) for crystalline iPhone glass timbre
      const oscOvertone = ctx.createOscillator();
      const gainOvertone = ctx.createGain();
      oscOvertone.type = 'triangle';
      oscOvertone.frequency.setValueAtTime(freq * 2, t0);

      gainOvertone.gain.setValueAtTime(0.0001, t0);
      gainOvertone.gain.linearRampToValueAtTime(0.18, t0 + 0.008);
      gainOvertone.gain.exponentialRampToValueAtTime(0.0005, t0 + duration * 0.55);

      oscOvertone.connect(gainOvertone);
      gainOvertone.connect(masterGain);

      oscOvertone.start(t0);
      oscOvertone.stop(t0 + duration * 0.6);
    });
  } catch {
    // Ignore playback errors when autoplay policy blocks before interaction
  }
}
