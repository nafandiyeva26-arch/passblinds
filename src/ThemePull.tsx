import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { MousePointerClick } from 'lucide-react';
import { HeroRoom } from './HeroRoom';
import { imageAssets } from './imageAssets';
const mascotRemote = imageAssets.remote.src;
import { mascotPlacement, type HeroFrameBounds } from './heroScene';
import { lightDimMs, lightFadeMs, shadeTransitionMs, useSiteTheme } from './theme';

export function ThemePull({ floating = false }: { floating?: boolean }) {
  const { isNight, toggleTheme } = useSiteTheme();
  const hintId = useId();
  const [placement, setPlacement] = useState<CSSProperties>({ opacity: 0 });
  const anchorMascot = useCallback((frame: HeroFrameBounds, viewportWidth: number) => {
    setPlacement(mascotPlacement(frame, viewportWidth));
  }, []);
  const [phase, setPhase] = useState<'idle' | 'closing' | 'lighting' | 'dimming' | 'opening'>('idle');
  const transitionTimer = useRef<number | null>(null);
  const busy = useRef(false);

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

  const shadeProgress = phase === 'closing' || phase === 'lighting' || phase === 'dimming' ? 1 : phase === 'opening' ? 0 : isNight ? 1 : 0;
  const lightsOn = isNight && phase !== 'dimming' && phase !== 'opening';
  const label = floating
    ? isNight ? 'Tap to switch to day mode' : 'Tap to switch to night mode'
    : isNight ? 'Tap to open the shades and switch to day mode' : 'Tap to close the shades and turn on the lights';

  return (<>
    {!floating && <HeroRoom progress={shadeProgress} lightsOn={lightsOn} isOpening={phase === 'opening'} isNight={isNight} onFrameChange={anchorMascot} />}
    <div className={`theme-pull${floating ? ' theme-pull--floating' : ''}${phase !== 'idle' ? ' is-transitioning' : ''}${isNight ? ' is-night' : ''}`} style={floating ? {} : placement}>
      <button type="button" className="theme-pull__button" aria-label={label} aria-pressed={isNight} aria-busy={phase !== 'idle'} disabled={phase !== 'idle'} aria-describedby={hintId} onClick={activate}>
        <span className="theme-pull__image"><span className="theme-pull__character"><img src={mascotRemote} srcSet={imageAssets.remote.srcSet} sizes="200px" decoding="async" fetchPriority={floating ? 'low' : 'high'} alt="" draggable={false} width="1448" height="1086" /></span></span>
        <span className="theme-pull__hint" id={hintId}><span className="theme-pull__hint-icon"><MousePointerClick size={16} strokeWidth={1.7} aria-hidden="true" /></span><span className="theme-pull__hint-copy"><strong>{phase !== 'idle' ? 'Setting the mood' : 'Tap to transform'}</strong><small>Try night mode</small></span></span>
      </button>
      <span className="theme-pull__status" role="status">{floating ? isNight ? 'Night mode on.' : 'Day mode on.' : phase === 'closing' ? 'Closing the shades' : phase === 'lighting' ? 'Turning on the warm lights' : phase === 'dimming' ? 'Dimming the lights' : phase === 'opening' ? 'Opening the shades' : isNight ? 'Shades closed. Night mode and warm lights on.' : 'Shades open. Day mode on.'}</span>
    </div>
  </>);
}
