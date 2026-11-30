import { PomodoroSound } from '../types';

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    sharedAudioContext = new AudioCtx();
  }
  return sharedAudioContext;
}

export function unlockAudioContext(): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  } catch {}
}

function playTone(
  freq: number,
  durationSec: number,
  volume: number,
  type: OscillatorType = 'sine',
  delaySec = 0,
  endFreq?: number
): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const startTime = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const safeVol = Math.max(0.01, Math.min(1, volume)) * 0.28;

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(safeVol, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
  } catch {}
}

export function playMinimalPomodoroSound(soundType: PomodoroSound = 'crystal', volume = 0.65): void {
  const vol = Math.max(0.05, Math.min(1, volume));
  switch (soundType) {
    case 'zen':
      playTone(432, 0.9, vol, 'sine', 0);
      playTone(648, 0.75, vol * 0.6, 'sine', 0.14);
      break;
    case 'marimba':
      playTone(523.25, 0.25, vol, 'triangle', 0);
      playTone(659.25, 0.25, vol, 'triangle', 0.13);
      playTone(783.99, 0.45, vol, 'triangle', 0.26);
      break;
    case 'bell':
      playTone(880, 0.65, vol, 'sine', 0);
      playTone(1318.5, 0.5, vol * 0.5, 'sine', 0.03);
      playTone(880, 0.65, vol * 0.85, 'sine', 0.32);
      break;
    case 'crystal':
    default:
      playTone(784, 0.35, vol, 'sine', 0);
      playTone(1046.5, 0.55, vol * 0.9, 'sine', 0.14);
      break;
  }
}

export function playMinimalDingSound(volume = 0.55): void {
  playTone(880, 0.24, volume, 'sine', 0);
  playTone(1174.66, 0.35, volume * 0.8, 'sine', 0.08);
}

export function playSaveExitDingSound(volume = 0.5): void {
  playTone(659.25, 0.22, volume, 'sine', 0);
  playTone(987.77, 0.36, volume * 0.85, 'sine', 0.09);
}

export function playTaskCompleteSound(volume = 0.6): void {
  playTone(587.33, 0.16, volume, 'triangle', 0);
  playTone(880, 0.28, volume * 0.9, 'sine', 0.08);
}

export function playTaskUndoSound(volume = 0.35): void {
  playTone(520, 0.14, volume, 'sine', 0, 380);
}

export function sendBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  try {
    if (Notification.permission === 'granted') {
      new Notification(title, {
        body,
        icon: './app-icon.svg',
        dir: 'rtl',
        lang: 'fa',
      });
    } else if (Notification.permission !== 'denied') {
      Notification.requestPermission().then((perm) => {
        if (perm === 'granted') {
          new Notification(title, {
            body,
            icon: './app-icon.svg',
            dir: 'rtl',
            lang: 'fa',
          });
        }
      });
    }
  } catch {}
}
