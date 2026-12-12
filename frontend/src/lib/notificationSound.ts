const SOUND_PREF_KEY = 'orova_portal_sound_enabled';
const MIN_COOLDOWN_MS = 2500;

let sharedCtx: AudioContext | null = null;
let lastPlayedAt = 0;
let unlockBound = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function bindAudioUnlockOnce(): void {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;

  const unlock = () => {
    getAudioContext();
  };

  window.addEventListener('pointerdown', unlock, { passive: true, once: true });
  window.addEventListener('keydown', unlock, { passive: true, once: true });
}

export function isPortalSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  const stored = localStorage.getItem(SOUND_PREF_KEY);
  return stored === null ? true : stored === '1';
}

export function setPortalSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SOUND_PREF_KEY, enabled ? '1' : '0');
}

function playToneSequence(
  notes: { freq: number; delay: number; duration: number; gain: number; type?: OscillatorType }[],
  bypassCooldown = false
): void {
  if (typeof window === 'undefined') return;
  if (!isPortalSoundEnabled()) return;

  const nowMs = Date.now();
  if (!bypassCooldown && nowMs - lastPlayedAt < MIN_COOLDOWN_MS) {
    return;
  }

  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return;

  lastPlayedAt = nowMs;
  const base = ctx.currentTime;

  notes.forEach((n) => {
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc.type = n.type || 'sine';
    osc.frequency.setValueAtTime(n.freq, base + n.delay);

    // Smooth short percussive bell envelope (prevents clicks and harshness)
    gainNode.gain.setValueAtTime(0.0001, base + n.delay);
    gainNode.gain.exponentialRampToValueAtTime(n.gain, base + n.delay + 0.015);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, base + n.delay + n.duration);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(base + n.delay);
    osc.stop(base + n.delay + n.duration + 0.02);
  });
}

/**
 * Short, gentle two-note crystalline chime when a visitor enters the storefront. (~180ms)
 */
export function playVisitorChime(bypassCooldown = false): void {
  playToneSequence(
    [
      { freq: 659.25, delay: 0, duration: 0.11, gain: 0.08, type: 'sine' },
      { freq: 880.0, delay: 0.075, duration: 0.14, gain: 0.07, type: 'sine' },
    ],
    bypassCooldown
  );
}

/**
 * Crisp ascending three-note bell chime when a new order is placed. (~260ms)
 */
export function playOrderChime(bypassCooldown = false): void {
  playToneSequence(
    [
      { freq: 587.33, delay: 0, duration: 0.11, gain: 0.1, type: 'triangle' },
      { freq: 880.0, delay: 0.07, duration: 0.12, gain: 0.11, type: 'sine' },
      { freq: 1174.66, delay: 0.14, duration: 0.18, gain: 0.09, type: 'sine' },
    ],
    bypassCooldown
  );
}
