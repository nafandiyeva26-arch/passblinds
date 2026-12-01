import { useEffect, useState } from 'react';

export const themeStorageKey = 'passblinds-theme';
export const pullThreshold = 36;
export const shadeTravelMs = 1400;
export const shadeStaggerMs = 65;
export const shadeTransitionMs = shadeTravelMs + shadeStaggerMs * 3;
export const lightFadeMs = 650;
export const lightDimMs = 320;
export const pullDistance = (startY: number, currentY: number) => Math.min(80, Math.max(0, currentY - startY));

export function useSiteTheme() {
  const [isNight, setIsNight] = useState(() => {
    try { return window.localStorage.getItem(themeStorageKey) === 'night'; } catch { return false; }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = isNight ? 'night' : 'day';
    try { window.localStorage.setItem(themeStorageKey, isNight ? 'night' : 'day'); } catch { /* The switch also works without storage. */ }
  }, [isNight]);

  return { isNight, toggleTheme: () => setIsNight((current) => !current) };
}
