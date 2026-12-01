import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import mascotShade from './assets/mascot-shade.png';
import { MousePointerClick } from 'lucide-react';
import { HeroRoom } from './HeroRoom';
import { mascotPlacement, type HeroFrameBounds } from './heroScene';
import { lightDimMs, lightFadeMs, pullDistance, pullThreshold, shadeTransitionMs, useSiteTheme } from './theme';

export function ThemePull({ floating = false }: { floating?: boolean }) {
  const { isNight, toggleTheme } = useSiteTheme();
  const hintId = useId();
  const [pull, setPull] = useState(0);
  const [placement, setPlacement] = useState<CSSProperties>({ opacity: 0 });
  const anchorMascot = useCallback((frame: HeroFrameBounds, viewportWidth: number) => {
    setPlacement(mascotPlacement(frame, viewportWidth));
  }, []);
  const [phase, setPhase] = useState<'idle' | 'closing' | 'lighting' | 'dimming' | 'opening'>('idle');
  const transitionTimer = useRef<number | null>(null);
  const busy = useRef(false);
  const drag = useRef<{ id: number; startY: number; distance: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => () => {
    if (transitionTimer.current !== null) window.clearTimeout(transitionTimer.current);
  }, []);

  const activate = () => {
    if (busy.current) return;
    if (floating) {
      toggleTheme();
      return;
    }
    busy.current = true;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const schedule = (callback: () => void, duration: number) => {
      transitionTimer.current = window.setTimeout(callback, reducedMotion ? 0 : duration);
    };
    const complete = () => {
      setPhase('idle');
      busy.current = false;
      transitionTimer.current = null;
    };
    if (isNight) {
      setPhase('dimming');
      schedule(() => {
        setPhase('opening');
        schedule(() => { toggleTheme(); complete(); }, shadeTransitionMs);
      }, lightDimMs);
    } else {
      setPhase('closing');
      schedule(() => {
        toggleTheme();
        setPhase('lighting');
        schedule(complete, lightFadeMs);
      }, shadeTransitionMs);
    }
  };

  const startPull = (event: PointerEvent<HTMLButtonElement>) => {
    if (busy.current || !event.isPrimary || event.button !== 0) return;
    suppressClick.current = false;
    drag.current = { id: event.pointerId, startY: event.clientY, distance: 0, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const movePull = (event: PointerEvent<HTMLButtonElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current.distance = pullDistance(drag.current.startY, event.clientY);
    if (Math.abs(event.clientY - drag.current.startY) > 8) drag.current.moved = true;
    setPull(drag.current.distance);
  };
  const finishPull = (event: PointerEvent<HTMLButtonElement>, cancelled = false) => {
    if (drag.current?.id !== event.pointerId) return;
    const distance = pullDistance(drag.current.startY, event.clientY);
    suppressClick.current = cancelled || drag.current.moved || Math.abs(event.clientY - drag.current.startY) > 8;
    if (!cancelled && distance >= pullThreshold) activate();
    drag.current = null;
    setPull(0);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const shadeProgress = phase === 'closing' || phase === 'lighting' || phase === 'dimming' ? 1 : phase === 'opening' ? 0 : isNight ? 1 - pull / 360 : pull / 360;
  const lightsOn = isNight && phase !== 'dimming' && phase !== 'opening';
  const hint = phase === 'closing' ? 'Closing shades' : phase === 'lighting' ? 'A warmer evening' : phase === 'dimming' ? 'Lights fading' : phase === 'opening' ? 'Welcoming daylight' : pull >= pullThreshold ? 'Release to switch' : isNight ? 'Bring back daylight' : 'Try night mode';
  const label = floating
    ? isNight ? 'Click or pull to switch to day mode' : 'Click or pull to switch to night mode'
    : isNight ? 'Click or pull to open the shades and switch to day mode' : 'Click or pull to close the shades and turn on the lights';

  return (<>
    {!floating && <HeroRoom progress={shadeProgress} lightsOn={lightsOn} isPulling={pull > 0} isOpening={phase === 'opening'} isNight={isNight} onFrameChange={anchorMascot} />}
    <div className={`theme-pull${floating ? ' theme-pull--floating' : ''}${pull > 0 ? ' is-pulling' : ''}${pull >= pullThreshold ? ' is-ready' : ''}${phase !== 'idle' ? ' is-transitioning' : ''}${isNight ? ' is-night' : ''}`} style={{ ...(floating ? {} : placement), '--cord-pull': `${pull}px`, '--cord-tilt': `${-pull / 100}deg`, '--cord-tension': Math.min(pull / pullThreshold, 1) } as CSSProperties}>
      <button type="button" className="theme-pull__button" aria-label={label} aria-pressed={isNight} aria-busy={phase !== 'idle'} disabled={phase !== 'idle'} aria-describedby={hintId} onPointerDown={startPull} onPointerMove={movePull} onPointerUp={(event) => finishPull(event)} onPointerCancel={(event) => finishPull(event, true)} onLostPointerCapture={() => { if (drag.current) suppressClick.current = true; drag.current = null; setPull(0); }} onClick={(event) => {
        if (event.detail !== 0 && suppressClick.current) { suppressClick.current = false; return; }
        activate();
      }}>
        <span className="theme-pull__image"><span className="theme-pull__character"><img src={mascotShade} alt="" draggable={false} width="1363" height="1152" /><i className="theme-pull__cord-cue" aria-hidden="true" /></span></span>
        <span className="theme-pull__hint" id={hintId}><span className="theme-pull__hint-icon"><MousePointerClick size={16} strokeWidth={1.7} aria-hidden="true" /></span><span className="theme-pull__hint-copy"><strong>{phase !== 'idle' ? 'Setting the mood' : pull >= pullThreshold ? 'Release the cord' : 'Click or pull'}</strong><small>{hint}</small></span></span>
      </button>
      <span className="theme-pull__status" role="status">{floating ? isNight ? 'Night mode on.' : 'Day mode on.' : phase === 'closing' ? 'Closing the shades' : phase === 'lighting' ? 'Turning on the warm lights' : phase === 'dimming' ? 'Dimming the lights' : phase === 'opening' ? 'Opening the shades' : isNight ? 'Shades closed. Night mode and warm lights on.' : 'Shades open. Day mode on.'}</span>
    </div>
  </>);
}
