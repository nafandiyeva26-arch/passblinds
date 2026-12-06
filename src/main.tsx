import { StrictMode, Suspense, lazy, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { MoveRight, Palette, Ruler, ShieldCheck, Wrench } from 'lucide-react';
import { imageAssets } from './imageAssets';
import './styles.css';
import './logo.css';
import './hero.css';
import './header.css';
import './lower-home.css';
import './product-details.css';
import { ProductDetails } from './ProductDetails';
import { SiteHeader, HeaderLogo } from './SiteHeader';
import { categories, type Product } from './products';
import { ThemePull } from './ThemePull';
import { TreatmentSelect } from './TreatmentSelect';
import { createQuoteClient, quoteLimits, validateQuote, type QuoteFormErrors, type QuoteFormValues } from './quoteClient';
import { MotorizationSection } from './MotorizationSection';
import { useInitialHashScroll } from './useInitialHashScroll';
import './theme.css';

const CatalogViewer = lazy(() => import('./CatalogViewer').catch(() => ({
  default: () => <main><SiteHeader /><p role="alert">We couldn’t load the catalog. <a href="/passblinds-catalog.pdf" target="_blank" rel="noopener noreferrer">Open the PDF directly</a>.</p></main>
})));
const rollerImage = imageAssets.roller.src;
const motorizedImage = imageAssets.motorized.src;
const romanImage = imageAssets.roman.src;
const blackoutImage = imageAssets.blackout.src;
const catalogImage = imageAssets.catalog.src;
const finalCtaImage = imageAssets.cta.src;
const mascotMeasure = imageAssets.measure.src;
const whySceneImage = imageAssets.why.src;

const benefits = [
  { id: 'free-measurement', number: '01', title: 'FREE MEASUREMENT', text: 'Precise in-home measurements, taken by our team at no cost.', image: rollerImage, imageSrcSet: imageAssets.roller.srcSet },
  { id: 'installation', number: '02', title: 'FREE INSTALLATION', text: 'A clean, professional finish without the extra installation fee.', image: motorizedImage, imageSrcSet: imageAssets.motorized.srcSet },
  { id: 'warranty', number: '03', title: '5-YEAR WARRANTY', text: 'Long-term confidence in the quality of your custom window treatments.', image: blackoutImage, imageSrcSet: imageAssets.blackout.srcSet },
  { id: 'custom-shades', number: '04', title: 'MADE FOR YOUR SPACE', text: 'Every shade is considered around your windows, light, and daily life.', image: romanImage, imageSrcSet: imageAssets.roman.srcSet },
];

const processSteps = [
  { number: '01', title: 'We Measure', text: 'Precise measurements in your home.' },
  { number: '02', title: 'You Choose', text: 'Materials and light control, made simple.' },
  { number: '03', title: 'We Install', text: 'A clean finish, handled by our team.' },
];

const OFFICIAL_SOCIAL_URLS = {
  whatsapp: 'https://wa.me/18482520633?text=Hi%20PassBlinds%21%20I%27d%20like%20to%20request%20a%20free%20quote.',
  instagram: 'https://www.instagram.com/passblindes/',
  tiktok: 'https://www.tiktok.com/@passblinds',
};

function WhatsAppIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M20.1 11.5a8.1 8.1 0 0 1-12 7.05L3.7 19.7l1.2-4.25A8.1 8.1 0 1 1 20.1 11.5Z" stroke="currentColor" strokeWidth="1.6" /><path d="M8.4 8.3c.2-.35.43-.36.7-.36h.36c.12 0 .3.05.4.3l.52 1.25c.1.25.08.38-.06.57l-.4.5c-.13.16-.1.3 0 .47.3.5.72.92 1.2 1.23.17.1.3.1.46-.03l.55-.47c.16-.13.31-.16.52-.06l1.2.57c.22.1.27.23.27.43 0 .35-.15 1.08-.55 1.3-.37.22-.85.27-1.4.1a6.04 6.04 0 0 1-2.32-1.35 7.63 7.63 0 0 1-1.67-2.08c-.38-.67-.6-1.5-.26-2.37Z" fill="currentColor" /></svg>;
}

function InstagramIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5" stroke="currentColor" strokeWidth="1.6" /><circle cx="12" cy="12" r="4.05" stroke="currentColor" strokeWidth="1.6" /><circle cx="17.45" cy="6.55" r="1" fill="currentColor" /></svg>;
}

function TikTokIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M14.2 3.5h3.05c.23 1.5 1.2 2.65 2.95 3.1v3.05c-1.12-.03-2.15-.32-3.05-.82v5.35a5.15 5.15 0 1 1-5.15-5.15c.43 0 .86.05 1.27.16v3.15a2.2 2.2 0 1 0 .82 1.72V3.5h.11Z" /></svg>;
}

const footerSocials = [
  { label: 'WhatsApp', href: OFFICIAL_SOCIAL_URLS.whatsapp, icon: <WhatsAppIcon /> },
  { label: 'Instagram', href: OFFICIAL_SOCIAL_URLS.instagram, icon: <InstagramIcon /> },
  { label: 'TikTok', href: OFFICIAL_SOCIAL_URLS.tiktok, icon: <TikTokIcon /> },
];

function AnimatedWhyHeading({ onVisible }: { onVisible?: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const hasTriggered = useRef(false);
  const [isVisible, setIsVisible] = useState(false);
  const words = ['A', 'BETTER', 'WAY', 'TO', 'SHADE', 'YOUR', 'HOME.'];

  useEffect(() => {
    const heading = headingRef.current;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!heading || reducedMotion || !('IntersectionObserver' in window)) {
      setIsVisible(true);
      onVisible?.();
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || hasTriggered.current) return;
      hasTriggered.current = true;
      setIsVisible(true);
      onVisible?.();
      observer.disconnect();
    }, { rootMargin: '0px 0px -25% 0px', threshold: 0.1 });

    observer.observe(heading);
    return () => observer.disconnect();
  }, [onVisible]);

  return (
    <h2 className={`animated-why-heading${isVisible ? ' is-visible' : ''}`} id="why-heading" ref={headingRef}>
      {words.slice(0, 4).map((word, index) => (
        <span key={word}><span className="animated-why-heading__word" style={{ transitionDelay: `${index * 100}ms` }}>{word}</span>{index === 2 ? <br /> : ' '}</span>
      ))}
      <span className="animated-why-heading__sunlight" data-text={'SHADE\nYOUR HOME.'}>
        {words.slice(4).map((word, offset) => {
          const index = offset + 4;
          return <span key={word}><span className="animated-why-heading__word" style={{ transitionDelay: `${index * 100}ms` }}>{word}</span>{index === 4 ? <br /> : index < words.length - 1 ? ' ' : null}</span>;
        })}
      </span>
    </h2>
  );
}

function ProcessSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const hasTriggered = useRef(false);
  const [isReady, setIsReady] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const section = sectionRef.current;
    setIsReady(true);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!section || reducedMotion || !('IntersectionObserver' in window)) {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || hasTriggered.current) return;
      hasTriggered.current = true;
      setIsVisible(true);
      observer.disconnect();
    }, { rootMargin: '0px 0px -18% 0px', threshold: 0.15 });

    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <section className={`lower-process process-reveal${isReady ? ' is-ready' : ''}${isVisible ? ' is-visible' : ''}`} id="process" aria-labelledby="process-heading" ref={sectionRef}>
      <div className="lower-container">
        <div className="section-intro process-intro">
          <div className="process-intro__copy">
            <p className="eyebrow">HOW IT WORKS</p>
            <h2 id="process-heading"><span className="process-heading-line">SIMPLE FROM</span><br /><span className="process-heading-line">START TO FINISH.</span></h2>
          </div>
          <div className="process-intro__mascot">
            <img src={mascotMeasure} srcSet={imageAssets.measure.srcSet} sizes="240px" loading="lazy" decoding="async" alt="PassBlinds mascot holding a measuring tape" width="1350" height="1165" />
          </div>
        </div>
        <div className="process-row">
          <div className="process-timeline" aria-hidden="true">
            <span className="process-timeline__track"><i /></span>
            {processSteps.map((step) => <span className="process-milestone" key={step.number}>{step.number}</span>)}
          </div>
          <div className="process-content">
            {processSteps.map((step) => (
              <article key={step.number}>
                <span className="process-step-number">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

const initialQuoteValues: QuoteFormValues = { fullName: '', phone: '', email: '', zip: '', treatment: '', details: '' };

function QuoteRequestSection({ selectedTreatment }: { selectedTreatment: { title: string } | null }) {
  const [values, setValues] = useState<QuoteFormValues>(initialQuoteValues);
  const [errors, setErrors] = useState<QuoteFormErrors>({});
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [serverMessage, setServerMessage] = useState('');
  const [isReady, setIsReady] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const quoteStartedAt = useRef(Date.now());
  const submissionRef = useRef(false);
  const requestRef = useRef<AbortController | null>(null);
  const quoteClient = useRef(createQuoteClient());

  useEffect(() => () => requestRef.current?.abort(), []);

  useEffect(() => {
    if (selectedTreatment && !submissionRef.current) setValues((current) => ({ ...current, treatment: selectedTreatment.title }));
  }, [selectedTreatment]);

  useEffect(() => {
    const section = sectionRef.current;
    setIsReady(true);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!section || reducedMotion || !('IntersectionObserver' in window)) {
      setIsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setIsVisible(true);
      observer.disconnect();
    }, { rootMargin: '0px 0px -18% 0px', threshold: 0.12 });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const updateField = (field: keyof QuoteFormValues, value: string) => {
    if (submissionRef.current) return;
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setStatus('idle');
    setServerMessage('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submissionRef.current || status === 'success') return;
    const nextErrors = validateQuote(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setStatus('error');
      return;
    }
    const website = String(new FormData(event.currentTarget).get('website') ?? '');
    submissionRef.current = true;
    const controller = new AbortController();
    requestRef.current = controller;
    setStatus('submitting');
    setServerMessage('');
    try {
      await quoteClient.current(values, website, quoteStartedAt.current, controller.signal);
      if (!controller.signal.aborted) setStatus('success');
    } catch (error) {
      if (!controller.signal.aborted) {
        setServerMessage(error instanceof Error ? error.message : 'We could not confirm your request. Please try again.');
        setStatus('error');
      }
    } finally {
      submissionRef.current = false;
      requestRef.current = null;
    }
  };

  const fieldError = (field: keyof QuoteFormValues) => errors[field];

  return (
    <section className={`quote-request${isReady ? ' is-ready' : ''}${isVisible ? ' is-visible' : ''}`} id="quote" aria-labelledby="quote-heading" ref={sectionRef}>
      <div className="lower-container quote-request__inner" id="contact" data-scroll-align="center">
        <div className="quote-request__intro">
          <p className="eyebrow">START WITH A CONVERSATION</p>
          <h2 id="quote-heading">REQUEST A<br />FREE QUOTE.</h2>
          <p>Tell us a little about your space and we&rsquo;ll help you find the right window treatments for the way you live.</p>
          <div className="quote-request__benefits" aria-label="PassBlinds service benefits">
            <div className="quote-request__benefit"><Ruler size={18} strokeWidth={1.5} aria-hidden="true" /><span>Free In-Home Measurement</span></div>
            <div className="quote-request__benefit"><Palette size={18} strokeWidth={1.5} aria-hidden="true" /><span>Personalized Shade Recommendations</span></div>
            <div className="quote-request__benefit"><ShieldCheck size={18} strokeWidth={1.5} aria-hidden="true" /><span>Professional Installation</span></div>
          </div>
          <p className="quote-request__reassurance">Thoughtfully designed for your home. Professionally installed by our team.</p>
          <noscript><p>Enable JavaScript to request a quote online, or email <a href="mailto:info@passblinds.com">info@passblinds.com</a>.</p></noscript>
        </div>
        {status === 'success' ? <div className="quote-request__success" role="status" aria-live="polite">
          <p className="eyebrow">REQUEST RECEIVED</p>
          <h3>Thank You!</h3>
          <p>Your quote request has been received. Our team will be in touch soon.</p>
          <a href={OFFICIAL_SOCIAL_URLS.whatsapp} target="_blank" rel="noopener noreferrer">CHAT WITH US ON WHATSAPP <MoveRight size={15} aria-hidden="true" /></a>
        </div> : <form className="quote-request__form" method="post" action="/api/quote.php" onSubmit={handleSubmit} aria-busy={status === 'submitting'} noValidate>
          <input className="quote-request__honeypot" name="website" type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" />
          <div className="quote-request__fields">
            <label>
              <span>Full name <i aria-hidden="true">*</i></span>
              <input name="fullName" maxLength={quoteLimits.fullName * 2} type="text" autoComplete="name" value={values.fullName} onChange={(event) => updateField('fullName', event.target.value)} aria-invalid={Boolean(fieldError('fullName'))} aria-describedby={fieldError('fullName') ? 'quote-full-name-error' : undefined} required />
              {fieldError('fullName') && <small id="quote-full-name-error" className="quote-request__error" role="alert">{fieldError('fullName')}</small>}
            </label>
            <label>
              <span>Phone number <i aria-hidden="true">*</i></span>
              <input name="phone" maxLength={quoteLimits.phone} type="tel" autoComplete="tel" inputMode="tel" value={values.phone} onChange={(event) => updateField('phone', event.target.value)} aria-invalid={Boolean(fieldError('phone'))} aria-describedby={fieldError('phone') ? 'quote-phone-error' : undefined} required />
              {fieldError('phone') && <small id="quote-phone-error" className="quote-request__error" role="alert">{fieldError('phone')}</small>}
            </label>
            <label>
              <span>Email address <i aria-hidden="true">*</i></span>
              <input name="email" maxLength={quoteLimits.email} type="email" autoComplete="email" value={values.email} onChange={(event) => updateField('email', event.target.value)} aria-invalid={Boolean(fieldError('email'))} aria-describedby={fieldError('email') ? 'quote-email-error' : undefined} required />
              {fieldError('email') && <small id="quote-email-error" className="quote-request__error" role="alert">{fieldError('email')}</small>}
            </label>
            <label>
              <span>ZIP code <i aria-hidden="true">*</i></span>
              <input name="zip" type="text" autoComplete="postal-code" inputMode="numeric" maxLength={10} value={values.zip} onChange={(event) => updateField('zip', event.target.value)} aria-invalid={Boolean(fieldError('zip'))} aria-describedby={fieldError('zip') ? 'quote-zip-error' : undefined} required />
              {fieldError('zip') && <small id="quote-zip-error" className="quote-request__error" role="alert">{fieldError('zip')}</small>}
            </label>
            <div className="quote-request__select-field quote-request__field--wide">
              <span id="quote-treatment-label">Window treatment type <em>(optional)</em></span>
              <TreatmentSelect value={values.treatment} options={categories.map((category) => category.title)} onChange={(value) => updateField('treatment', value)} />
              {fieldError('treatment') && <small className="quote-request__error" role="alert">{fieldError('treatment')}</small>}
            </div>
            <label className="quote-request__field--wide">
              <span>Additional details <em>(optional)</em></span>
              <textarea name="details" maxLength={quoteLimits.details * 2} aria-invalid={Boolean(fieldError('details'))} aria-describedby={fieldError('details') ? 'quote-details-error' : undefined} rows={4} value={values.details} onChange={(event) => updateField('details', event.target.value)} placeholder="Tell us about your rooms, light, or privacy goals." />
              {fieldError('details') && <small id="quote-details-error" className="quote-request__error" role="alert">{fieldError('details')}</small>}
            </label>
          </div>
          {status === 'error' && <p className="quote-request__status quote-request__status--error" role="alert">{serverMessage || 'Please review the highlighted fields above.'}</p>}
          <button className="lower-button quote-request__submit" type="submit" disabled={status === 'submitting'}>{status === 'submitting' ? 'SENDING REQUEST...' : 'REQUEST MY FREE QUOTE'} <MoveRight size={16} aria-hidden="true" /></button>
          <p className="quote-request__required"><i aria-hidden="true">*</i> REQUIRED FIELDS</p>
          <p className="quote-request__privacy-note">Your information stays private. No obligation.</p>
        </form>}
      </div>
    </section>
  );
}

export function App() {
  useInitialHashScroll();
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedTreatment, setSelectedTreatment] = useState<{ title: string } | null>(null);
  const productTriggerRef = useRef<HTMLButtonElement | null>(null);

  const closeProduct = () => {
    setSelectedProduct(null);
    window.requestAnimationFrame(() => productTriggerRef.current?.focus({ preventScroll: true }));
  };
  const requestProductQuote = (product: Product) => {
    setSelectedTreatment({ title: product.title });
    closeProduct();
    window.location.hash = 'quote';
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>('#quote input[name="fullName"]')?.focus({ preventScroll: true });
    });
  };
  const [whyMascotReady, setWhyMascotReady] = useState(false);
  const [whyMascotVisible, setWhyMascotVisible] = useState(false);
  const [activeCollectionIndex, setActiveCollectionIndex] = useState(0);
  const [catalogVisualReady, setCatalogVisualReady] = useState(false);
  const [catalogVisualVisible, setCatalogVisualVisible] = useState(false);
  const [ctaReady, setCtaReady] = useState(false);
  const [ctaVisible, setCtaVisible] = useState(false);
  const collectionGridRef = useRef<HTMLDivElement>(null);
  const catalogVisualRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLElement>(null);
  const handleWhyMascotVisible = useCallback(() => setWhyMascotVisible(true), []);

  useEffect(() => {
    const grid = collectionGridRef.current;
    if (!grid || !('IntersectionObserver' in window)) return;
    const cards = Array.from(grid.querySelectorAll<HTMLElement>('.category-card'));
    const observer = new IntersectionObserver((entries) => {
      const visibleCard = entries
        .filter((entry) => entry.isIntersecting)
        .sort((first, second) => second.intersectionRatio - first.intersectionRatio)[0];
      if (visibleCard) setActiveCollectionIndex(Number((visibleCard.target as HTMLElement).dataset.index));
    }, { root: grid, threshold: [0.55, 0.75] });
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const visual = catalogVisualRef.current;
    setCatalogVisualReady(true);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!visual || reducedMotion || !('IntersectionObserver' in window)) {
      setCatalogVisualVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setCatalogVisualVisible(true);
      observer.disconnect();
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.1 });
    observer.observe(visual);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const section = ctaRef.current;
    setCtaReady(true);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!section || reducedMotion || !('IntersectionObserver' in window)) {
      setCtaVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setCtaVisible(true);
      observer.disconnect();
    }, { rootMargin: '0px 0px -20% 0px', threshold: 0.15 });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const scrollToCollectionCard = (index: number) => {
    const grid = collectionGridRef.current;
    const card = grid?.querySelector<HTMLElement>(`[data-index="${index}"]`);
    if (!card) return;
    card.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest', inline: 'start' });
    setActiveCollectionIndex(index);
  };

  useEffect(() => {
    setWhyMascotReady(true);
  }, []);

  return (
    <main>
      <link rel="preload" as="image" href={imageAssets.hero.src} fetchPriority="high" />
      <section className="hero" id="home">
        <SiteHeader home />

        <ThemePull />

        <div className="hero-copy">
          <h1>CONTROL<br />THE LIGHT,<br />DEFINE THE<br />MOMENT.</h1>
          <p>Custom motorized blinds, premium fabrics, and professional installation &mdash; all from one place.</p>
          <div className="hero-actions">
            <a className="button button-lime" href="#quote">SCHEDULE A FREE MEASUREMENT</a>
            <a className="button button-outline" href="#collection">EXPLORE SHADES</a>
          </div>
        </div>
        <div className="trust-highlights" aria-label="Service highlights">
          <span className="trust-item"><Ruler aria-hidden="true" /> FREE MEASUREMENT</span>
          <span className="trust-item"><Wrench aria-hidden="true" /> FREE INSTALLATION</span>
          <span className="trust-item"><ShieldCheck aria-hidden="true" /> 5-YEAR WARRANTY</span>
        </div>
      </section>

      <section className="lower-why" id="approach" aria-labelledby="why-heading">
        <div className="lower-container">
          <div className="section-intro section-intro--split why-intro">
            <div className="why-intro__copy">
              <p className="eyebrow">WHY PASS BLINDS</p>
              <AnimatedWhyHeading onVisible={handleWhyMascotVisible} />
              <p className="why-intro__support">Thoughtful service from the first measurement to the final installation.</p>
            </div>
            <div className="why-intro__visual">
              <div className={`why-intro__scene${whyMascotReady ? ' is-ready' : ''}${whyMascotVisible ? ' is-visible' : ''}`}>
                <img src={whySceneImage} srcSet={imageAssets.why.srcSet} sizes="(max-width: 780px) 90vw, 45vw" loading="lazy" decoding="async" alt="PassBlinds mascot opening a beige roller shade beside a bright window" width="1536" height="1024" />
              </div>
            </div>
          </div>
          <div className="benefit-list">
            {benefits.map((benefit) => (
              <article id={benefit.id} key={benefit.number}>
                <img className="benefit-reveal-image" src={benefit.image} srcSet={benefit.imageSrcSet} sizes="(max-width: 780px) 90vw, 25vw" loading="lazy" decoding="async" alt="" aria-hidden="true" />
                <div className="benefit-image-wash" aria-hidden="true" />
                <div className="benefit-cover" aria-hidden="true" />
                <span className="benefit-number" aria-hidden="true">{benefit.number}<i /><i /><i /></span>
                <div className="benefit-copy"><h3>{benefit.title}</h3><p>{benefit.text}</p></div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="category-section" aria-labelledby="products-heading">
        <div className="lower-container lower-container--wide" id="collection">
          <div className="section-intro section-intro--split">
            <div><p className="eyebrow">THE COLLECTION</p><h2 id="products-heading">SHADES FOR<br />EVERY KIND OF LIGHT.</h2></div>
            <p>Explore a considered range of custom window treatments designed for comfort, privacy, and everyday beauty.</p>
          </div>
          <p className="collection-swipe-hint" aria-hidden="true">SWIPE TO EXPLORE <MoveRight size={14} /></p>
          <div className="category-grid" ref={collectionGridRef}>
            {categories.map((category, index) => (
              <article id={category.id} className="category-card" data-index={index} key={category.title}>
                <button type="button" className="category-card__trigger" aria-label={`Explore ${category.title}`} aria-haspopup="dialog" onClick={(event) => { productTriggerRef.current = event.currentTarget; setSelectedProduct(category); }}>
                  <div className="category-card__image"><img src={category.image} srcSet={category.imageSrcSet} sizes="(max-width: 780px) 80vw, (max-width: 1050px) 45vw, 30vw" alt={category.imageAlt} loading="lazy" decoding="async" width="1122" height="1402" /></div>
                  <div className="category-card__meta"><span>0{index + 1}</span><h3>{category.title}</h3><b>EXPLORE <MoveRight size={15} aria-hidden="true" /></b></div>
                </button>
              </article>
            ))}
          </div>
          <div className="collection-progress" role="group" aria-label="Product carousel progress">
            {categories.map((category, index) => <button key={category.title} type="button" className={activeCollectionIndex === index ? 'is-active' : ''} aria-label={`Show ${category.title}`} aria-current={activeCollectionIndex === index ? 'true' : undefined} onClick={() => scrollToCollectionCard(index)} />)}
          </div>
          <MotorizationSection />
        </div>
      </section>

      <section className="catalog-feature" id="catalog" aria-labelledby="catalog-heading">
        <div className="lower-container catalog-feature__inner">
          <div className="catalog-feature__content">
            <p className="eyebrow">EXPLORE THE COLLECTION</p>
            <h2 id="catalog-heading">MATERIALS MADE<br />TO LIVE WITH.</h2>
            <p>Find the right texture, privacy level, and light control for every room.</p>
            <a className="lower-button" href="/catalog" target="_self">VIEW CATALOG <MoveRight size={16} aria-hidden="true" /></a>
          </div>
          <div className={`catalog-feature__visual${catalogVisualReady ? ' is-ready' : ''}${catalogVisualVisible ? ' is-visible' : ''}`} ref={catalogVisualRef}>
            <img src={catalogImage} srcSet={imageAssets.catalog.srcSet} sizes="(max-width: 780px) 90vw, 50vw" loading="lazy" decoding="async" alt="PassBlinds lookbook resting on a table in a sunlit interior with wood and aluminum blinds" width="1536" height="1024" />
          </div>
        </div>
      </section>

      <ProcessSection />

      <section className={`lower-cta cta-reveal${ctaReady ? ' is-ready' : ''}${ctaVisible ? ' is-visible' : ''}`} aria-labelledby="cta-heading" ref={ctaRef}>
        <img src={finalCtaImage} srcSet={imageAssets.cta.srcSet} sizes="100vw" loading="lazy" decoding="async" alt="Custom zebra shades filtering natural light in a premium living room" />
        <div className="lower-cta__overlay" aria-hidden="true" />
        <div className="lower-cta__daylight" aria-hidden="true" />
        <div className="lower-container lower-cta__content">
          <p className="eyebrow">READY WHEN YOU ARE</p>
          <h2 id="cta-heading">READY TO TRANSFORM<br />YOUR WINDOWS?</h2>
          <p>Custom shades, professionally measured and installed.</p>
          <a className="lower-button" href="#quote">GET A FREE QUOTE <MoveRight size={16} aria-hidden="true" /></a>
        </div>
      </section>

      <QuoteRequestSection selectedTreatment={selectedTreatment} />

      {selectedProduct && <ProductDetails product={selectedProduct} onClose={closeProduct} onRequestQuote={requestProductQuote} />}

      <footer className="lower-footer" role="contentinfo">
        <div className="lower-container lower-footer__grid">
          <div className="lower-footer__brand"><HeaderLogo white /><p>Custom window treatments designed around your space, your light, and your lifestyle.</p></div>
          <nav aria-labelledby="footer-products"><h2 id="footer-products">PRODUCTS</h2>{categories.map((category) => <a key={category.id} href={`#${category.id}`}>{category.title}</a>)}</nav>
          <nav aria-labelledby="footer-company"><h2 id="footer-company">COMPANY</h2><a href="#approach">Why Pass Blinds</a><a href="/catalog">Catalog</a><a href="#process">How It Works</a></nav>
          <nav aria-labelledby="footer-support"><h2 id="footer-support">SUPPORT</h2><a href="#free-measurement">Free Measurement</a><a href="#installation">Installation</a><a href="#warranty">Warranty</a><a href="#contact">Contact</a></nav>
          <div className="lower-footer__contact"><h2>GET IN TOUCH</h2><p>Start with a free in-home consultation.</p><div className="lower-footer__contact-details"><a href="tel:+18482520633">+1 (848) 252-0633</a><a href="mailto:info@passblinds.com">info@passblinds.com</a></div><a href="/#quote">GET A FREE QUOTE <MoveRight size={14} aria-hidden="true" /></a><div className="lower-footer__socials" role="group" aria-label="Social media">
            {footerSocials.map((social) => <a key={social.label} className="lower-footer__social" href={social.href || '#contact'} aria-label={social.label} aria-disabled={!social.href} data-missing-url={!social.href ? 'true' : undefined} title={!social.href ? `Add official ${social.label} URL` : undefined} target={social.href ? '_blank' : undefined} rel={social.href ? 'noopener noreferrer' : undefined} onClick={!social.href ? (event) => event.preventDefault() : undefined}>{social.icon}</a>)}
          </div></div>
        </div>
        <div className="lower-footer__bar"><div className="lower-container lower-footer__bottom"><small>&copy; {new Date().getFullYear()} Pass Blinds. All rights reserved.</small><a href="#home">BACK TO TOP ↑</a></div></div>
      </footer>
      <a className="floating-whatsapp" href={OFFICIAL_SOCIAL_URLS.whatsapp} target="_blank" rel="noopener noreferrer" aria-label="Chat with PassBlinds on WhatsApp">
        <WhatsAppIcon />
        <span className="floating-whatsapp__tooltip" aria-hidden="true">Chat with us</span>
      </a>
    </main>
  );
}

if (typeof document !== 'undefined') {
  const path = window.location.pathname.replace(/\/$/, '') || '/';
  const page = path === '/catalog'
    ? <Suspense fallback={<main aria-busy="true"><SiteHeader /><p role="status">Loading catalog…</p></main>}><CatalogViewer /></Suspense>
    : path === '/' ? <App /> : <main><h1>Page not found.</h1><p><a href="/">Return to Pass Blinds</a></p></main>;
  // Build-time snapshots supply indexable HTML; retain existing client initialization.
  createRoot(document.getElementById('root')!).render(<StrictMode>{page}</StrictMode>);
}
