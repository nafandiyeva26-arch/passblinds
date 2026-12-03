import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { PageFlip } from 'page-flip';
import type { PDFDocumentProxy } from 'pdfjs-dist';

export type CatalogFlipbookHandle = { previous: () => void; next: () => void };

export function CatalogFlipbook({ pdf, page, mobile, zoom, onPageChange, ref }: {
  pdf: PDFDocumentProxy;
  page: number;
  mobile: boolean;
  zoom: number;
  onPageChange: (page: number) => void;
  ref: Ref<CatalogFlipbookHandle>;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<PageFlip | null>(null);
  const pageRef = useRef(page);
  const onChangeRef = useRef(onPageChange);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => { pageRef.current = page; onChangeRef.current = onPageChange; }, [page, onPageChange]);

  useImperativeHandle(ref, () => ({
    previous: () => { const book = bookRef.current; if (book && ['read', 'fold_corner'].includes(book.getState())) book.flipPrev('bottom'); },
    next: () => { const book = bookRef.current; if (book && ['read', 'fold_corner'].includes(book.getState())) book.flipNext('bottom'); },
  }), []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let book: PageFlip | null = null;
    const stage = host.closest<HTMLElement>('.catalog-book__stage');
    let aspect = 0;
    let lastWidth = 0;
    const fitBook = () => {
      if (!stage || !aspect) return;
      const bounds = stage.getBoundingClientRect();
      const style = window.getComputedStyle(stage);
      // Border-box measurements stay constant when zoom introduces scrollbars.
      const maxWidth = stage.closest('.is-fullscreen') || document.fullscreenElement?.contains(stage) ? Infinity : 1020;
      const width = Math.min(maxWidth,
        bounds.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 20,
        (bounds.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 20) * aspect);
      if (width <= 0 || Math.abs(width - lastWidth) < 0.5) return;
      lastWidth = width;
      const height = width / aspect;
      host.style.width = `${width}px`;
      host.style.height = `${height}px`;
      setSize({ width, height });
      book?.update();
    };
    const observer = new ResizeObserver(fitBook);
    if (stage) observer.observe(stage, { box: 'border-box' });
    const tasks = new Set<{ cancel: () => void }>();
    const urls: string[] = [];
    const rendered = new Map<number, Promise<void>>();
    const root = document.createElement('div');
    root.className = 'catalog-flipbook__book';
    const pages = Array.from({ length: pdf.numPages }, (_, index) => {
      const element = document.createElement('div');
      element.className = 'catalog-flipbook__leaf';
      element.setAttribute('aria-label', `Catalog page ${index + 1}`);
      const image = document.createElement('img');
      image.alt = `Catalog page ${index + 1}`;
      image.draggable = false;
      element.append(image);
      root.append(element);
      return image;
    });
    host.append(root);
    setStatus('loading');

    const renderPage = (index: number): Promise<void> => {
      if (index < 0 || index >= pdf.numPages || cancelled) return Promise.resolve();
      const existing = rendered.get(index);
      if (existing) return existing;
      const pending = (async () => {
        const pdfPage = await pdf.getPage(index + 1);
        if (cancelled) return;
        const base = pdfPage.getViewport({ scale: 1 });
        const viewport = pdfPage.getViewport({ scale: Math.min(2.5, 1800 / base.width) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas unavailable');
        const task = pdfPage.render({ canvas, canvasContext: context, viewport });
        tasks.add(task);
        try { await task.promise; } finally { tasks.delete(task); }
        if (cancelled) return;
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94));
        canvas.width = canvas.height = 0;
        if (!blob || cancelled) return;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        pages[index].src = url;
        await pages[index].decode();
      })();
      rendered.set(index, pending);
      return pending;
    };
    const preload = (index: number) => Promise.all(
      Array.from({ length: 10 }, (_, offset) => renderPage(index - 4 + offset)),
    );

    const init = async () => {
      try {
        const first = await pdf.getPage(1);
        if (cancelled) return;
        const viewport = first.getViewport({ scale: 1 });
        // Even indices are the left pages of a desktop spread. Mobile keeps
        // the exact requested PDF page, including catalog deep links.
        const requested = Math.min(pdf.numPages - 1, Math.max(0, pageRef.current - 1));
        const start = mobile ? requested : requested - requested % 2;
        aspect = viewport.width * (mobile ? 1 : 2) / viewport.height;
        fitBook();
        await preload(start);
        if (cancelled) return;
        book = new PageFlip(root, {
          width: viewport.width,
          height: viewport.height,
          size: 'stretch',
          minWidth: 40,
          maxWidth: 1600,
          minHeight: 40,
          maxHeight: 2400,
          startPage: start,
          usePortrait: mobile,
          showCover: false,
          autoSize: true,
          drawShadow: true,
          maxShadowOpacity: 0.22,
          flippingTime: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 850,
          showPageCorners: true,
          useMouseEvents: true,
          mobileScrollSupport: false,
          swipeDistance: 30,
          disableFlipByClick: false,
        });
        bookRef.current = book;
        book.on('flip', (event) => {
          const index = Number(event.data);
          onChangeRef.current(index + 1);
          void preload(index).catch(() => { if (!cancelled) setStatus('error'); });
        });
        book.loadFromHTML(root.querySelectorAll('.catalog-flipbook__leaf'));
        onChangeRef.current(book.getCurrentPageIndex() + 1);
        setStatus('ready');
      } catch {
        if (!cancelled) setStatus('error');
      }
    };
    void init();
    return () => {
      cancelled = true;
      bookRef.current = null;
      observer.disconnect();
      tasks.forEach((task) => task.cancel());
      book?.destroy();
      root.remove();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [pdf, mobile]);

  return <div className={`catalog-flipbook${status === 'ready' ? ' is-ready' : ''}`} style={size.width ? { width: size.width * zoom, height: size.height * zoom } : undefined}>
    {status === 'loading' && <p className="catalog-flipbook__status" role="status">Preparing your catalog…</p>}
    {status === 'error' && <p role="alert">This preview couldn’t load. <a href="/passblinds-catalog.pdf" target="_blank" rel="noopener noreferrer">Open the PDF</a>.</p>}
    <div className="catalog-flipbook__host" ref={hostRef} aria-hidden={status !== 'ready'} style={{ transform: `scale(${zoom})` }} />
  </div>;
}
