import { useLayoutEffect } from 'react';
import { legacyFragments } from './legacyFragments';

export function useInitialHashScroll() {
  useLayoutEffect(() => {
    let stopTracking = () => {};
    const alignSection = () => {
      stopTracking();
      let hash = window.location.hash;
      let id: string;
      try { id = decodeURIComponent(hash.slice(1)); } catch { return; }
      if (Object.hasOwn(legacyFragments, id)) {
        id = legacyFragments[id];
        hash = '#' + id;
        window.history.replaceState(window.history.state, '', hash);
      }
      const target = id ? document.getElementById(id) : null;
      if (!target) return;

      let active = true;
      let frame: number | null = null;
      let observer: ResizeObserver | undefined;
      const interactions = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
      const align = () => {
        if (!active || window.location.hash !== hash) return;
        const margin = Number.parseFloat(window.getComputedStyle(target).scrollMarginTop) || 0;
        const bounds = target.getBoundingClientRect();
        const spacing = target.dataset?.scrollAlign === 'center'
          ? Math.max(margin, (window.innerHeight - bounds.height) / 2)
          : margin;
        const offset = bounds.top - spacing;
        if (Math.abs(offset) > 1) window.scrollTo({ top: window.scrollY + offset, behavior: 'instant' });
      };
      const scheduleAlignment = () => {
        if (!active || frame !== null) return;
        frame = window.requestAnimationFrame(() => { frame = null; align(); });
      };
      const stop = () => {
        active = false;
        observer?.disconnect();
        if (frame !== null) window.cancelAnimationFrame(frame);
        window.clearTimeout(timeout);
        document.removeEventListener('load', scheduleAlignment, true);
        interactions.forEach((name) => window.removeEventListener(name, stop, true));
      };
      stopTracking = stop;

      // Re-align while images and fonts settle, rather than trusting the
      // section's position in the very first React layout. User input cancels
      // tracking immediately so it cannot pull someone back after they scroll.
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(scheduleAlignment);
        observer.observe(document.body);
      }
      document.addEventListener('load', scheduleAlignment, true);
      document.fonts?.ready.then(scheduleAlignment);
      interactions.forEach((name) => window.addEventListener(name, stop, { capture: true, passive: true }));
      const timeout = window.setTimeout(stop, 8000);
      align();
      scheduleAlignment();
    };

    const handleSectionClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!link || !['#contact', '#collection'].includes(link.hash) || link.download || (link.target && link.target !== '_self')) return;
      if (link.origin !== window.location.origin || link.pathname !== window.location.pathname || link.search !== window.location.search) return;
      event.preventDefault();
      if (window.location.hash !== link.hash) window.history.pushState(null, '', link.hash);
      alignSection();
    };

    alignSection();
    window.addEventListener('hashchange', alignSection);
    document.addEventListener('click', handleSectionClick);
    return () => {
      stopTracking();
      window.removeEventListener('hashchange', alignSection);
      document.removeEventListener('click', handleSectionClick);
    };
  }, []);
}
