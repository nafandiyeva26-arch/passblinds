import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { imageAssets } from './imageAssets';
const nightRoom = imageAssets.night.src;
import { heroFrame, shadePanels, type HeroFrameBounds } from './heroScene';
import { lightFadeMs, lightDimMs, shadeStaggerMs, shadeTravelMs } from './theme';

export function HeroRoom({ progress, lightsOn, isOpening, isNight, onFrameChange }: { progress: number; lightsOn: boolean; isOpening: boolean; isNight: boolean; onFrameChange: (frame: HeroFrameBounds, viewportWidth: number) => void }) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<CSSProperties>({ opacity: 0 });

  useEffect(() => {
    const hero = sceneRef.current?.closest<HTMLElement>('.hero');
    if (!hero) return;
    const updateFrame = () => {
      const { width, height } = hero.getBoundingClientRect();
      const position = Number.parseFloat(window.getComputedStyle(hero).backgroundPositionX) / 100 || 0;
      const bounds = heroFrame(width, height, position);
      setFrame(bounds);
      onFrameChange(bounds, width);
    };
    updateFrame();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(updateFrame);
    observer?.observe(hero);
    window.addEventListener('resize', updateFrame);
    return () => { observer?.disconnect(); window.removeEventListener('resize', updateFrame); };
  }, [onFrameChange]);

  const timing = { '--shade-travel': `${shadeTravelMs}ms`, '--light-fade': `${lightsOn ? lightFadeMs : lightDimMs}ms` } as CSSProperties;
  return (
    <div ref={sceneRef} className={`hero-room${lightsOn ? ' lights-on' : ''}${isOpening ? ' is-opening' : ''}${isNight ? ' is-night' : ''}`} style={timing} aria-hidden="true">
      <div className="hero-room__frame" style={frame}>
        <img className="hero-room__ambience" src={nightRoom} alt="" decoding="async" loading="eager" fetchPriority="low" />
        {shadePanels(progress).map((panel, index) => <div className="hero-room__panel" key={index} style={{ '--panel-delay': `${index * shadeStaggerMs}ms`, '--panel-opacity': progress > 0 ? 1 : 0 } as CSSProperties}>
          <img className="hero-room__shades" src={nightRoom} alt="" decoding="async" loading="eager" fetchPriority="low" style={{ clipPath: panel.fabric }} />
          <div className="hero-room__hem" style={{ clipPath: panel.hem }} />
        </div>)}
        <img className="hero-room__lit" src={nightRoom} alt="" decoding="async" loading="eager" fetchPriority="low" />
        <div className="hero-room__warmth" />
      </div>
    </div>
  );
}
