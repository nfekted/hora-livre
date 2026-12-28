import { useEffect } from 'react';

const SOUND_URL = './notification-success-ding-ding.wav';
const GAP_MS = 1000;

/**
 * Toca o alarme em loop, com 1s de silêncio entre os toques, a partir de
 * `ringAt` (ms). null = desligado. Só funciona com a aba do app aberta.
 */
export function useAlarm(ringAt: number | null) {
  useEffect(() => {
    if (ringAt === null) return;
    const audio = new Audio(SOUND_URL);
    let timeout: number;
    let cancelled = false;

    const again = () => {
      if (!cancelled) timeout = window.setTimeout(ring, GAP_MS);
    };
    // O navegador pode bloquear o som logo após recarregar a página, até o
    // primeiro clique: nesse caso, tenta de novo.
    const ring = () => {
      audio.currentTime = 0;
      audio.play().catch(again);
    };
    audio.addEventListener('ended', again);
    // Um único timeout até o alvo atrasa menos numa aba em segundo plano.
    timeout = window.setTimeout(ring, Math.max(0, ringAt - Date.now()));

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      audio.removeEventListener('ended', again);
      audio.pause();
    };
  }, [ringAt]);
}
