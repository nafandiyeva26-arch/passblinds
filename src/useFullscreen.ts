import { useEffect, useRef, useState, type RefObject } from 'react';

export function useFullscreen(target: RefObject<HTMLElement | null>) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const fallback = useRef(false);
  const pending = useRef(false);
  const returnPosition = useRef({ x: 0, y: 0 });
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const element = target.current;
    const sync = () => {
      if (!fallback.current) setIsFullscreen(element !== null && document.fullscreenElement === element);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && fallback.current) {
        event.preventDefault();
        fallback.current = false;
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('keydown', escape);
      if (element && document.fullscreenElement === element) void document.exitFullscreen().catch(() => {});
    };
  }, [target]);

  useEffect(() => {
    if (!isFullscreen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      window.scrollTo(returnPosition.current.x, returnPosition.current.y);
      returnFocus.current?.focus({ preventScroll: true });
    };
  }, [isFullscreen]);

  const toggleFullscreen = async () => {
    const element = target.current;
    if (!element || pending.current) return;
    pending.current = true;
    setIsPending(true);
    try {
      if (isFullscreen) {
        if (fallback.current) {
          fallback.current = false;
          setIsFullscreen(false);
        } else {
          await document.exitFullscreen();
          setIsFullscreen(document.fullscreenElement === element);
        }
      } else {
        returnPosition.current = { x: window.scrollX, y: window.scrollY };
        returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        try {
          if (!element.requestFullscreen || document.fullscreenEnabled === false) throw new Error('Fullscreen unavailable');
          await element.requestFullscreen();
          setIsFullscreen(document.fullscreenElement === element);
        } catch {
          // Keep the same catalog mounted on browsers without native fullscreen.
          fallback.current = true;
          setIsFullscreen(true);
        }
      }
    } catch {
      setIsFullscreen(document.fullscreenElement === element);
    } finally {
      pending.current = false;
      setIsPending(false);
    }
  };

  return { isFullscreen, isPending, toggleFullscreen };
}
