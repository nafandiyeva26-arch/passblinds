import { StrictMode, useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type TouchEvent as ReactTouchEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowUpRight, Menu, MoveRight, Palette, Ruler, ShieldCheck, Wrench, X } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import rollerImage from './product-roller-shades.png';
import zebraImage from './product-zebra-shades.png';
import motorizedImage from './product-motorized-shades.png';
import romanImage from './category-roman-shades.png';
import blackoutImage from './category-blackout-shades.png';
import solarImage from './category-solar-shades.png';
import catalogImage from './catalog-lookbook.png';
import finalCtaImage from './shade-finder-visual.png';
import mascotMeasure from './assets/mascot-measure.png';
import whySceneImage from './assets/why-passblinds-scene.png';
import './styles.css';
import './logo.css';
import './hero.css';
import './header.css';
import './lower-home.css';
import './catalog-viewer.css';

const benefits = [
  { number: '01', title: 'FREE MEASUREMENT', text: 'Precise in-home measurements, taken by our team at no cost.', image: rollerImage },
  { number: '02', title: 'FREE INSTALLATION', text: 'A clean, professional finish without the extra installation fee.', image: motorizedImage },
  { number: '03', title: '5-YEAR WARRANTY', text: 'Long-term confidence in the quality of your custom window treatments.', image: blackoutImage },
  { number: '04', title: 'MADE FOR YOUR SPACE', text: 'Every shade is considered around your windows, light, and daily life.', image: romanImage },
];

const categories = [
  { title: 'Roller Shades', image: rollerImage },
  { title: 'Zebra Shades', image: zebraImage },
  { title: 'Roman Shades', image: romanImage },
  { title: 'Motorized Shades', image: motorizedImage },
  { title: 'Blackout Shades', image: blackoutImage },
  { title: 'Solar / Screen Shades', image: solarImage },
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

function HeaderLogo({ white = false }: { white?: boolean }) {
  const source = white ? '/images/passblinds-logo-white.png' : '/images/passblinds-logo.png';
  return <a className={`brand brand-logo${white ? ' brand-logo--white' : ''}`} href="#home" aria-label="PassBlinds home"><img src={source} alt="PassBlinds" /></a>;
}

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
            <img src={mascotMeasure} alt="PassBlinds mascot holding a measuring tape" />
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

type QuoteFormValues = {
  fullName: string;
  phone: string;
  email: string;
  zip: string;
  treatment: string;
  details: string;
};

type QuoteFormErrors = Partial<Record<keyof QuoteFormValues, string>>;

const initialQuoteValues: QuoteFormValues = { fullName: '', phone: '', email: '', zip: '', treatment: '', details: '' };

function QuoteRequestSection() {
  const [values, setValues] = useState<QuoteFormValues>(initialQuoteValues);
  const [errors, setErrors] = useState<QuoteFormErrors>({});
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [serverMessage, setServerMessage] = useState('');
  const [isReady, setIsReady] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const quoteStartedAt = useRef(Date.now());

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
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setStatus('idle');
    setServerMessage('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === 'submitting') return;
    const nextErrors: QuoteFormErrors = {};
    if (!values.fullName.trim()) nextErrors.fullName = 'Please enter your full name.';
    if (!values.phone.trim() || !/^[\d+()\-\s]{7,}$/.test(values.phone.trim())) nextErrors.phone = 'Please enter a valid phone number.';
    if (!values.email.trim() || !/^\S+@\S+\.\S+$/.test(values.email.trim())) nextErrors.email = 'Please enter a valid email address.';
    if (!/^\d{5}(?:-\d{4})?$/.test(values.zip.trim())) nextErrors.zip = 'Please enter a valid ZIP code.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setStatus('error');
      return;
    }
    setStatus('submitting');
    setServerMessage('');
    try {
      const response = await fetch('/api/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, formStartedAt: quoteStartedAt.current, website: '' }),
      });
      let responseBody: { error?: string } = {};
      try { responseBody = await response.json() as { error?: string }; } catch { /* Keep the generic delivery error. */ }
      if (!response.ok) throw new Error(responseBody.error || 'We could not send your request right now. Please try again.');
      setStatus('success');
    } catch (error) {
      setServerMessage(error instanceof Error ? error.message : 'We could not send your request right now. Please try again.');
      setStatus('error');
    }
  };

  const fieldError = (field: keyof QuoteFormValues) => errors[field];

  return (
    <section className={`quote-request${isReady ? ' is-ready' : ''}${isVisible ? ' is-visible' : ''}`} id="quote" aria-labelledby="quote-heading" ref={sectionRef}>
      <div className="lower-container quote-request__inner">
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
        </div>
        {status === 'success' ? <div className="quote-request__success" role="status" aria-live="polite">
          <p className="eyebrow">REQUEST RECEIVED</p>
          <h3>Thank You!</h3>
          <p>Your quote request has been received. Our team will be in touch soon.</p>
          <a href={OFFICIAL_SOCIAL_URLS.whatsapp} target="_blank" rel="noopener noreferrer">CHAT WITH US ON WHATSAPP <MoveRight size={15} aria-hidden="true" /></a>
        </div> : <form className="quote-request__form" onSubmit={handleSubmit} noValidate>
          <input className="quote-request__honeypot" name="website" type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" />
          <div className="quote-request__fields">
            <label>
              <span>FULL NAME <i aria-hidden="true">*</i></span>
              <input name="fullName" type="text" autoComplete="name" value={values.fullName} onChange={(event) => updateField('fullName', event.target.value)} aria-invalid={Boolean(fieldError('fullName'))} aria-describedby={fieldError('fullName') ? 'quote-full-name-error' : undefined} required />
              {fieldError('fullName') && <small id="quote-full-name-error" className="quote-request__error" role="alert">{fieldError('fullName')}</small>}
            </label>
            <label>
              <span>PHONE NUMBER <i aria-hidden="true">*</i></span>
              <input name="phone" type="tel" autoComplete="tel" inputMode="tel" value={values.phone} onChange={(event) => updateField('phone', event.target.value)} aria-invalid={Boolean(fieldError('phone'))} aria-describedby={fieldError('phone') ? 'quote-phone-error' : undefined} required />
              {fieldError('phone') && <small id="quote-phone-error" className="quote-request__error" role="alert">{fieldError('phone')}</small>}
            </label>
            <label>
              <span>EMAIL ADDRESS <i aria-hidden="true">*</i></span>
              <input name="email" type="email" autoComplete="email" value={values.email} onChange={(event) => updateField('email', event.target.value)} aria-invalid={Boolean(fieldError('email'))} aria-describedby={fieldError('email') ? 'quote-email-error' : undefined} required />
              {fieldError('email') && <small id="quote-email-error" className="quote-request__error" role="alert">{fieldError('email')}</small>}
            </label>
            <label>
              <span>ZIP CODE <i aria-hidden="true">*</i></span>
              <input name="zip" type="text" autoComplete="postal-code" inputMode="numeric" maxLength={10} value={values.zip} onChange={(event) => updateField('zip', event.target.value)} aria-invalid={Boolean(fieldError('zip'))} aria-describedby={fieldError('zip') ? 'quote-zip-error' : undefined} required />
              {fieldError('zip') && <small id="quote-zip-error" className="quote-request__error" role="alert">{fieldError('zip')}</small>}
            </label>
            <label className="quote-request__field--wide">
              <span>WINDOW TREATMENT TYPE <em>(OPTIONAL)</em></span>
              <select name="treatment" value={values.treatment} onChange={(event) => updateField('treatment', event.target.value)}>
                <option value="">Select a treatment</option>
                {categories.map((category) => <option key={category.title} value={category.title}>{category.title}</option>)}
              </select>
            </label>
            <label className="quote-request__field--wide">
              <span>ADDITIONAL DETAILS <em>(OPTIONAL)</em></span>
              <textarea name="details" rows={4} value={values.details} onChange={(event) => updateField('details', event.target.value)} placeholder="Tell us about your rooms, light, or privacy goals." />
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

function CatalogPdfPage({ pdf, pageNumber, zoom = 1, layoutZoom = zoom }: { pdf: PDFDocumentProxy; pageNumber: number; zoom?: number; layoutZoom?: number }) {
  const pageFrameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const frame = pageFrameRef.current;
    if (!frame) return;
    let cancelled = false;
    let renderGeneration = 0;
    let renderTask: { cancel: () => void; promise: Promise<unknown> } | undefined;

    const renderPage = async () => {
      const generation = ++renderGeneration;
      renderTask?.cancel();
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled || generation !== renderGeneration) return;
        // Honor only the PDF page's own rotation metadata. The catalog's
        // content-level image matrices are local placements, not page rotation.
        const rotation = ((page.rotate % 360) + 360) % 360;
        const baseViewport = page.getViewport({ scale: 1, rotation });
        const availableWidth = Math.max(frame.clientWidth / Math.max(layoutZoom, 1), 280);
        const scale = Math.min(2, availableWidth / baseViewport.width);
        const cssViewport = page.getViewport({ scale, rotation });
        const outputScale = Math.min(window.devicePixelRatio || 1, 2);
        const renderViewport = page.getViewport({ scale: scale * Math.max(zoom, 1) * outputScale, rotation });
        const nextCanvas = document.createElement('canvas');
        nextCanvas.setAttribute('aria-label', `Catalog page ${pageNumber}`);
        nextCanvas.width = Math.ceil(renderViewport.width);
        nextCanvas.height = Math.ceil(renderViewport.height);
        nextCanvas.style.aspectRatio = `${cssViewport.width} / ${cssViewport.height}`;
        const context = nextCanvas.getContext('2d');
        if (!context || cancelled || generation !== renderGeneration) return;
        // Render into an isolated canvas with no inherited transform. A
        // cancelled/resized render can never reuse a partially transformed
        // canvas or overwrite a newer page request.
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
        const task = page.render({ canvas: nextCanvas, canvasContext: context, viewport: renderViewport });
        renderTask = task;
        await task.promise;
        if (cancelled || generation !== renderGeneration || renderTask !== task) return;
        renderTask = undefined;
        frame.replaceChildren(nextCanvas);
      } catch (renderError) {
        if (!cancelled && (renderError as { name?: string }).name !== 'RenderingCancelledException') console.error(renderError);
      }
    };

    renderPage();
    const resizeObserver = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(renderPage);
    resizeObserver?.observe(frame);
    return () => {
      cancelled = true;
      renderGeneration += 1;
      renderTask?.cancel();
      resizeObserver?.disconnect();
      frame.replaceChildren();
    };
  }, [pdf, pageNumber, zoom]);

  return <div className="catalog-book__page" ref={pageFrameRef} />;
}

const clampCatalogZoom = (value: number) => Math.min(3, Math.max(1, Number(value.toFixed(2))));
const touchDistance = (touches: { length: number; [index: number]: { clientX: number; clientY: number } }) => {
  if (touches.length < 2) return 0;
  const first = touches[0];
  const second = touches[1];
  return Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY);
};

function CatalogViewer() {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  const [zoom, setZoom] = useState(1);
  const [renderZoom, setRenderZoom] = useState(1);
  const stageRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const pinchStartDistance = useRef<number | null>(null);
  const pinchStartZoom = useRef(1);
  const panStart = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const panMoved = useRef(false);
  const pointerPan = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const lastTap = useRef(0);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 767px)');
    const handleChange = () => setIsMobile(mediaQuery.matches);
    handleChange();
    mediaQuery.addEventListener?.('change', handleChange);
    return () => mediaQuery.removeEventListener?.('change', handleChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let destroyLoadingTask: (() => void) | undefined;
    import('pdfjs-dist').then((pdfjsLib) => {
      if (cancelled) return;
      pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
      const loadingTask = pdfjsLib.getDocument({ url: '/passblinds-catalog.pdf' });
      destroyLoadingTask = () => loadingTask.destroy();
      loadingTask.promise.then((loadedPdf) => {
        if (cancelled) return;
        setPdf(loadedPdf);
        setPageCount(loadedPdf.numPages);
        setIsLoading(false);
      }).catch(() => {
        if (!cancelled) {
          setError(true);
          setIsLoading(false);
        }
      });
    }).catch(() => {
      if (!cancelled) {
        setError(true);
        setIsLoading(false);
      }
    });
    return () => {
      cancelled = true;
      destroyLoadingTask?.();
    };
  }, []);

  useEffect(() => {
    if (!isMobile) setCurrentPage((page) => page % 2 === 0 ? Math.max(1, page - 1) : page);
    setZoom(1);
    setRenderZoom(1);
    stageRef.current?.scrollTo({ left: 0, top: 0, behavior: 'auto' });
  }, [isMobile]);

  useEffect(() => {
    const timeout = window.setTimeout(() => setRenderZoom(zoom), 120);
    return () => window.clearTimeout(timeout);
  }, [zoom]);

  const resetZoom = () => {
    setZoom(1);
    setRenderZoom(1);
    stageRef.current?.scrollTo({ left: 0, top: 0, behavior: 'auto' });
  };
  const updateZoom = (nextZoom: number) => {
    const next = clampCatalogZoom(nextZoom);
    setZoom(next);
    if (next === 1) stageRef.current?.scrollTo({ left: 0, top: 0, behavior: 'auto' });
  };

  const pageStep = isMobile ? 1 : 2;
  const goToPage = (page: number) => {
    resetZoom();
    setCurrentPage(Math.min(Math.max(1, page), pageCount || 1));
  };
  const handlePrevious = () => goToPage(currentPage - pageStep);
  const handleNext = () => goToPage(currentPage + pageStep);
  const isAtEnd = isMobile ? currentPage >= pageCount : currentPage + 1 >= pageCount;
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); handlePrevious(); }
    if (event.key === 'ArrowRight') { event.preventDefault(); handleNext(); }
    if (event.key === '+' || event.key === '=') { event.preventDefault(); updateZoom(zoom + 0.25); }
    if (event.key === '-') { event.preventDefault(); updateZoom(zoom - 0.25); }
    if (event.key === '0') { event.preventDefault(); resetZoom(); }
  };
  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (event.touches.length >= 2) {
      pinchStartDistance.current = touchDistance(event.touches);
      pinchStartZoom.current = zoom;
      touchStartX.current = null;
      panStart.current = null;
      panMoved.current = false;
      lastTap.current = 0;
      return;
    }
    const touch = event.touches[0];
    if (zoom > 1 && touch && stageRef.current) {
      panStart.current = { x: touch.clientX, y: touch.clientY, left: stageRef.current.scrollLeft, top: stageRef.current.scrollTop };
      panMoved.current = false;
      touchStartX.current = null;
      return;
    }
    touchStartX.current = event.changedTouches[0]?.clientX ?? null;
  };
  const handleTouchMove = (event: ReactTouchEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (event.touches.length >= 2 && pinchStartDistance.current) {
      event.preventDefault();
      const distance = touchDistance(event.touches);
      if (distance) updateZoom(pinchStartZoom.current * distance / pinchStartDistance.current);
      return;
    }
    if (zoom > 1 && panStart.current && stage && event.touches[0]) {
      event.preventDefault();
      const touch = event.touches[0];
      if (Math.abs(touch.clientX - panStart.current.x) > 3 || Math.abs(touch.clientY - panStart.current.y) > 3) panMoved.current = true;
      stage.scrollLeft = panStart.current.left - (touch.clientX - panStart.current.x);
      stage.scrollTop = panStart.current.top - (touch.clientY - panStart.current.y);
    }
  };
  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (pinchStartDistance.current !== null) {
      pinchStartDistance.current = null;
      panStart.current = null;
      lastTap.current = 0;
      return;
    }
    if (zoom > 1) {
      const didPan = panMoved.current;
      panStart.current = null;
      panMoved.current = false;
      if (didPan) {
        lastTap.current = 0;
        return;
      }
      const now = Date.now();
      if (now - lastTap.current < 320) {
        resetZoom();
        lastTap.current = 0;
      } else {
        lastTap.current = now;
      }
      return;
    }
    if (touchStartX.current === null) {
      lastTap.current = 0;
      return;
    }
    const endX = event.changedTouches[0]?.clientX;
    if (endX === undefined) return;
    const distance = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(distance) < 40) {
      const now = Date.now();
      if (now - lastTap.current < 320) {
        updateZoom(2);
        lastTap.current = 0;
      } else {
        lastTap.current = now;
      }
      return;
    }
    lastTap.current = 0;
    if (distance < 0) handleNext(); else handlePrevious();
  };
  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (zoom <= 1 || event.pointerType !== 'mouse' || !stageRef.current) return;
    const stage = stageRef.current;
    pointerPan.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop };
    stage.setPointerCapture(event.pointerId);
  };
  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (!stage || !pointerPan.current || pointerPan.current.id !== event.pointerId) return;
    stage.scrollLeft = pointerPan.current.left - (event.clientX - pointerPan.current.x);
    stage.scrollTop = pointerPan.current.top - (event.clientY - pointerPan.current.y);
  };
  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerPan.current?.id === event.pointerId) {
      stageRef.current?.releasePointerCapture(event.pointerId);
      pointerPan.current = null;
    }
  };

  const secondPage = !isMobile && currentPage < pageCount ? currentPage + 1 : null;
  const spreadStyle = { width: zoom === 1 ? 'min(100%, 1020px)' : `${zoom * 100}%` };
  return (
    <main className="catalog-viewer">
      <header className="catalog-viewer__header">
        <a className="catalog-viewer__brand" href="/" aria-label="Back to PassBlinds home">PASS<span>BLINDS</span></a>
        <div className="catalog-viewer__title"><span>THE COLLECTION</span><strong>DIGITAL CATALOG</strong></div>
        <a className="catalog-viewer__download" href="/passblinds-catalog.pdf" download="passblinds-catalog.pdf">DOWNLOAD PDF</a>
      </header>
      <section className="catalog-viewer__content" aria-labelledby="catalog-viewer-heading">
        <p className="catalog-viewer__eyebrow">EXPLORE THE COLLECTION</p>
        <h1 id="catalog-viewer-heading">Materials made to live with.</h1>
        <p className="catalog-viewer__intro">Browse the PassBlinds collection at your own pace.</p>
        {isLoading && <div className="catalog-viewer__state" role="status">Loading catalog…</div>}
        {error && <div className="catalog-viewer__state catalog-viewer__state--error" role="alert">We couldn’t load the catalog. <a href="/passblinds-catalog.pdf" target="_blank" rel="noopener noreferrer">Open the PDF directly</a>.</div>}
        {pdf && !error && <>
          <div className={`catalog-book__stage${zoom > 1 ? ' is-zoomed' : ''}`} ref={stageRef} role="region" aria-label="PassBlinds catalog pages" tabIndex={0} onKeyDown={handleKeyDown} onTouchStart={handleTouchStart} onTouchMove={handleTouchMove} onTouchEnd={handleTouchEnd} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp}>
            <div className="catalog-book__spread" style={spreadStyle} key={`${currentPage}-${isMobile ? 'mobile' : 'desktop'}`}>
              <CatalogPdfPage pdf={pdf} pageNumber={currentPage} zoom={renderZoom} layoutZoom={zoom} />
              {secondPage && <CatalogPdfPage pdf={pdf} pageNumber={secondPage} zoom={renderZoom} layoutZoom={zoom} />}
            </div>
          </div>
          <div className="catalog-viewer__controls">
            <button type="button" onClick={handlePrevious} disabled={currentPage <= 1} aria-label="Previous page">←</button>
            <span aria-live="polite">{isMobile || !secondPage ? `PAGE ${currentPage} OF ${pageCount}` : `PAGES ${currentPage}–${secondPage} OF ${pageCount}`}</span>
            <button type="button" onClick={handleNext} disabled={isAtEnd} aria-label="Next page">→</button>
          </div>
          <div className="catalog-viewer__zoom-controls" aria-label="Zoom controls">
            <button type="button" onClick={() => updateZoom(zoom - 0.25)} disabled={zoom <= 1} aria-label="Zoom out">−</button>
            <span aria-live="polite">{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => updateZoom(zoom + 0.25)} disabled={zoom >= 3} aria-label="Zoom in">+</button>
            <button type="button" className="catalog-viewer__zoom-reset" onClick={resetZoom} disabled={zoom === 1}>FIT</button>
          </div>
          <p className="catalog-viewer__hint">{isMobile ? 'SWIPE TO TURN · PINCH OR DOUBLE-TAP TO ZOOM' : 'USE THE ARROW KEYS OR CONTROLS TO BROWSE · + / − TO ZOOM'}</p>
        </>}
      </section>
    </main>
  );
}

function App() {
  const [menuOpen, setMenuOpen] = useState(false);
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
      <section className="hero" id="home">
        <header className="site-header">
          <HeaderLogo white />
          <nav className={menuOpen ? 'nav is-open' : 'nav'} aria-label="Primary navigation">
            <a href="#collection" onClick={() => setMenuOpen(false)}>PRODUCTS</a>
            <a href="#approach" onClick={() => setMenuOpen(false)}>MOTORIZATION</a>
            <a href="#collection" onClick={() => setMenuOpen(false)}>GALLERY</a>
            <a href="#approach" onClick={() => setMenuOpen(false)}>ABOUT US</a>
            <a href="#contact" onClick={() => setMenuOpen(false)}>CONTACT</a>
            <a className="nav-mobile-cta" href="#quote" onClick={() => setMenuOpen(false)}>GET A FREE QUOTE <ArrowUpRight size={16} /></a>
          </nav>
          <a className="header-cta" href="#quote">GET A FREE QUOTE</a>
          <button className="menu-toggle" type="button" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close menu' : 'Open menu'}>
            {menuOpen ? <X /> : <Menu />}
          </button>
        </header>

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
                <img src={whySceneImage} alt="PassBlinds mascot opening a beige roller shade beside a bright window" />
              </div>
            </div>
          </div>
          <div className="benefit-list">
            {benefits.map((benefit) => (
              <article key={benefit.number}>
                <img className="benefit-reveal-image" src={benefit.image} alt="" aria-hidden="true" />
                <div className="benefit-image-wash" aria-hidden="true" />
                <div className="benefit-cover" aria-hidden="true" />
                <span className="benefit-number" aria-hidden="true">{benefit.number}<i /><i /><i /></span>
                <div className="benefit-copy"><h3>{benefit.title}</h3><p>{benefit.text}</p></div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="category-section" id="collection" aria-labelledby="products-heading">
        <div className="lower-container lower-container--wide">
          <div className="section-intro section-intro--split">
            <div><p className="eyebrow">THE COLLECTION</p><h2 id="products-heading">SHADES FOR<br />EVERY KIND OF LIGHT.</h2></div>
            <p>Explore a considered range of custom window treatments designed for comfort, privacy, and everyday beauty.</p>
          </div>
          <p className="collection-swipe-hint" aria-hidden="true">SWIPE TO EXPLORE <MoveRight size={14} /></p>
          <div className="category-grid" ref={collectionGridRef}>
            {categories.map((category, index) => (
              <article className="category-card" data-index={index} key={category.title}>
                <a href="#contact" aria-label={`Explore ${category.title}`}>
                  <div className="category-card__image"><img src={category.image} alt={`${category.title} in a premium residential interior`} /></div>
                  <div className="category-card__meta"><span>0{index + 1}</span><h3>{category.title}</h3><b>EXPLORE <MoveRight size={15} aria-hidden="true" /></b></div>
                </a>
              </article>
            ))}
          </div>
          <div className="collection-progress" role="group" aria-label="Product carousel progress">
            {categories.map((category, index) => <button key={category.title} type="button" className={activeCollectionIndex === index ? 'is-active' : ''} aria-label={`Show ${category.title}`} aria-current={activeCollectionIndex === index ? 'true' : undefined} onClick={() => scrollToCollectionCard(index)} />)}
          </div>
        </div>
      </section>

      <section className="catalog-feature" id="catalog" aria-labelledby="catalog-heading">
        <div className="lower-container catalog-feature__inner">
          <div className="catalog-feature__content">
            <p className="eyebrow">EXPLORE THE COLLECTION</p>
            <h2 id="catalog-heading">MATERIALS MADE<br />TO LIVE WITH.</h2>
            <p>Find the right texture, privacy level, and light control for every room.</p>
            <a className="lower-button" href="/catalog" target="_blank" rel="noopener noreferrer">VIEW CATALOG <MoveRight size={16} aria-hidden="true" /></a>
          </div>
          <div className={`catalog-feature__visual${catalogVisualReady ? ' is-ready' : ''}${catalogVisualVisible ? ' is-visible' : ''}`} ref={catalogVisualRef}>
            <img src={catalogImage} alt="PassBlinds lookbook resting on a table in a sunlit interior with wood and aluminum blinds" />
          </div>
        </div>
      </section>

      <ProcessSection />

      <section className={`lower-cta cta-reveal${ctaReady ? ' is-ready' : ''}${ctaVisible ? ' is-visible' : ''}`} id="contact" aria-labelledby="cta-heading" ref={ctaRef}>
        <img src={finalCtaImage} alt="Custom zebra shades filtering natural light in a premium living room" />
        <div className="lower-cta__overlay" aria-hidden="true" />
        <div className="lower-cta__daylight" aria-hidden="true" />
        <div className="lower-container lower-cta__content">
          <p className="eyebrow">READY WHEN YOU ARE</p>
          <h2 id="cta-heading">READY TO TRANSFORM<br />YOUR WINDOWS?</h2>
          <p>Custom shades, professionally measured and installed.</p>
          <a className="lower-button" href="#quote">GET A FREE QUOTE <MoveRight size={16} aria-hidden="true" /></a>
        </div>
      </section>

      <QuoteRequestSection />

      <footer className="lower-footer">
        <div className="lower-container lower-footer__grid">
          <div className="lower-footer__brand"><HeaderLogo /><p>Custom window treatments designed around your space, your light, and your lifestyle.</p></div>
          <nav aria-labelledby="footer-products"><h2 id="footer-products">PRODUCTS</h2><a href="#collection">Roller Shades</a><a href="#collection">Zebra Shades</a><a href="#collection">Roman Shades</a><a href="#collection">Motorized Shades</a><a href="#collection">Blackout Shades</a><a href="#collection">Solar / Screen Shades</a></nav>
          <nav aria-labelledby="footer-company"><h2 id="footer-company">COMPANY</h2><a href="#approach">Why Pass Blinds</a><a href="#catalog">Catalog</a><a href="#process">How It Works</a></nav>
          <nav aria-labelledby="footer-support"><h2 id="footer-support">SUPPORT</h2><a href="#approach">Free Measurement</a><a href="#approach">Installation</a><a href="#approach">Warranty</a><a href="#contact">Contact</a></nav>
          <div className="lower-footer__contact"><h2>GET IN TOUCH</h2><p>Start with a free in-home consultation.</p><div className="lower-footer__contact-details"><a href="tel:+18482520633">+1 (848) 252-0633</a><a href="mailto:info@passblinds.com">info@passblinds.com</a></div><a href="/#quote">GET A FREE QUOTE <MoveRight size={14} aria-hidden="true" /></a><div className="lower-footer__socials" aria-label="Social media">
            {footerSocials.map((social) => <a key={social.label} className="lower-footer__social" href={social.href || '#contact'} aria-label={social.label} aria-disabled={!social.href} data-missing-url={!social.href ? 'true' : undefined} title={!social.href ? `Add official ${social.label} URL` : undefined} target={social.href ? '_blank' : undefined} rel={social.href ? 'noopener noreferrer' : undefined} onClick={!social.href ? (event) => event.preventDefault() : undefined}>{social.icon}</a>)}
          </div></div>
        </div>
        <div className="lower-footer__bar"><div className="lower-container lower-footer__bottom"><small>&copy; 2026 Pass Blinds. All rights reserved.</small><a href="#home">BACK TO TOP ↑</a></div></div>
      </footer>
      <a className="floating-whatsapp" href={OFFICIAL_SOCIAL_URLS.whatsapp} target="_blank" rel="noopener noreferrer" aria-label="Chat with PassBlinds on WhatsApp">
        <WhatsAppIcon />
        <span className="floating-whatsapp__tooltip" aria-hidden="true">Chat with us</span>
      </a>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode>{window.location.pathname === '/catalog' ? <CatalogViewer /> : <App />}</StrictMode>);
