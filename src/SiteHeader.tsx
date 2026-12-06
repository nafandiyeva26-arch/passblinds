import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { ThemePull } from './ThemePull';

export function HeaderLogo({ white = false }: { white?: boolean }) {
  const source = white ? '/images/passblinds-logo-white.webp' : '/images/passblinds-logo.webp';
  return <a className={`brand brand-logo${white ? ' brand-logo--white' : ''}`} href="/#home" aria-label="PassBlinds home"><img src={source} srcSet={`${source.replace('.webp', '-400.webp')} 400w, ${source.replace('.webp', '-800.webp')} 800w, ${source} 1774w`} sizes="160px" decoding="async" width="1774" height="887" alt="PassBlinds" /></a>;
}

export function SiteHeader({ home = false }: { home?: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const sectionLink = (id: string) => `${home ? '' : '/'}#${id}`;

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  return <><header className={`site-header${home ? '' : ' site-header--solid'}`}>
    <HeaderLogo white={home} />
    <nav id="primary-navigation" className={menuOpen ? 'nav is-open' : 'nav'} aria-label="Primary navigation">
      <a href={sectionLink('collection')} onClick={() => setMenuOpen(false)}>PRODUCTS</a>
      <a href={sectionLink('operating-options')} onClick={() => setMenuOpen(false)}>MOTORIZATION</a>
      <a href="/catalog" aria-current={(typeof window === 'undefined' ? !home : window.location.pathname.replace(/\/$/, '') === '/catalog') ? 'page' : undefined} onClick={() => setMenuOpen(false)}>CATALOG</a>
      <a href={sectionLink('approach')} onClick={() => setMenuOpen(false)}>ABOUT US</a>
      <a href={sectionLink('contact')} onClick={() => setMenuOpen(false)}>CONTACT</a>
      <a className="nav-mobile-cta" href={sectionLink('quote')} onClick={() => setMenuOpen(false)}>GET A FREE QUOTE <ArrowUpRight size={16} /></a>
    </nav>
    <a className="header-cta" href={sectionLink('quote')}>GET A FREE QUOTE</a>
    <button className="menu-toggle" ref={toggleRef} type="button" onClick={() => setMenuOpen((open) => !open)} aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls="primary-navigation">
      {menuOpen ? <X /> : <Menu />}
    </button>
  </header>{!home && <ThemePull floating />}</>;
}
