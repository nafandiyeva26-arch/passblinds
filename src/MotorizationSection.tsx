import { ArrowUpRight, MoveRight } from 'lucide-react';
import './motorization.css';

const systems = [
  {
    title: 'Lohas Motor Rail',
    image: '/images/motorization/lohas-motor-rail.jpg',
    alt: 'Lohas catalog system drawing showing the optional motor rail and opening configurations',
    page: 4,
    description: 'Explore the optional motor rail for Lohas shades, alongside rail details and opening configurations.',
  },
  {
    title: 'Zebra / Combi Systems',
    image: '/images/motorization/zebra-motor-system.jpg',
    alt: 'Combi shade system drawing and headrail options from the PassBlinds catalog',
    page: 19,
    description: 'Compare Combi headrails and the motor-insert options listed for selected systems in the catalog.',
  },
  {
    title: 'Roller Shade Systems',
    image: '/images/motorization/roller-motor-system.jpg',
    alt: 'Roller shade system drawing and motor-insert compatibility table from the PassBlinds catalog',
    page: 45,
    description: 'Review Roller headrail configurations and motor-insert compatibility before choosing your setup.',
  },
];

export function MotorizationSection() {
  return <section className="motorization" id="operating-options" aria-labelledby="motorization-heading">
    <div className="motorization__intro">
      <div>
        <p className="eyebrow">MOTORIZATION</p>
        <h2 id="motorization-heading">MOTORIZED OPTIONS.<br />MADE FOR YOUR SPACE.</h2>
      </div>
      <p>Discover motor-ready systems from our catalog. We’ll help you match the right rail, motor, and controls to your windows.</p>
    </div>
    <p className="motorization__swipe-hint" aria-hidden="true">SWIPE TO EXPLORE <MoveRight size={14} /></p>
    <div className="motorization__grid">
      {systems.map((system) => <article key={system.page}>
        <a className="motorization-card" href={`/catalog?page=${system.page}`} target="_self" aria-label={`View ${system.title} in the catalog, page ${system.page}`}>
          <div className="motorization-card__image"><img src={system.image} srcSet={`${system.image.replace('.jpg', '-480.webp')} 480w, ${system.image.replace('.jpg', '-960.webp')} 960w, ${system.image} 1600w`} sizes="(max-width: 780px) 80vw, 30vw" decoding="async" alt={system.alt} loading="lazy" width="1600" height="1968" /></div>
          <div className="motorization-card__content">
            <p className="motorization-card__source">FROM THE CATALOG <span>PAGE {String(system.page).padStart(2, '0')}</span></p>
            <h3>{system.title}</h3>
            <p className="motorization-card__description">{system.description}</p>
            <span className="motorization-card__link">VIEW SYSTEM <ArrowUpRight size={17} aria-hidden="true" /></span>
          </div>
        </a>
      </article>)}
    </div>
    <div className="motorization__footer">
      <p>Motor availability, power requirements, and control options are confirmed for your selected system during consultation.</p>
      <a href="#contact">ASK ABOUT MOTORIZATION <MoveRight size={16} aria-hidden="true" /></a>
    </div>
  </section>;
}
