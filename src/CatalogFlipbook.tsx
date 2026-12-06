import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref
} from 'react';
import { PageFlip } from 'page-flip';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { CatalogPageCache, catalogPageWindow } from './catalogPageCache';

export type CatalogFlipbookHandle = { previous: () => void; next: () => void };

export function CatalogFlipbook({
  pdf,
  page,
  mobile,
  zoom,
  onPageChange,
  ref
}: {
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
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  );
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    pageRef.current = page;
    onChangeRef.current = onPageChange;
  }, [page, onPageChange]);

  useImperativeHandle(ref, () => {
    const turn = (direction: -1 | 1) => {
      const book = bookRef.current;
      if (!book) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        // A 1ms animated flip can finish before PageFlip renders its first frame.
        // Its public instant API both honors reduced motion and emits the flip event.
        const step = book.getOrientation() === 'portrait' ? 1 : 2;
        book.turnToPage(
          Math.max(
            0,
            Math.min(
              book.getPageCount() - 1,
              book.getCurrentPageIndex() + direction * step
            )
          )
        );
      } else if (['read', 'fold_corner'].includes(book.getState())) {
        if (direction < 0) book.flipPrev('bottom');
        else book.flipNext('bottom');
      }
    };
    return { previous: () => turn(-1), next: () => turn(1) };
  }, []);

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
      const maxWidth =
        stage.closest('.is-fullscreen') ||
        document.fullscreenElement?.contains(stage)
          ? Infinity
          : 1020;
      const width = Math.min(
        maxWidth,
        bounds.width -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight) -
          20,
        (bounds.height -
          parseFloat(style.paddingTop) -
          parseFloat(style.paddingBottom) -
          20) *
          aspect
      );
      if (width <= 0) return;
      if (Math.abs(width - lastWidth) < 0.5) {
        book?.update();
        return;
      }
      lastWidth = width;
      const height = width / aspect;
      host.style.width = `${width}px`;
      host.style.height = `${height}px`;
      setSize({ width, height });
      if (book && mobile) {
        // In stretch mode PageFlip chooses portrait only below 2 * minWidth.
        // Keep that threshold aligned with this single-page mobile viewport.
        book.getSettings().minWidth = width;
        root.style.minWidth = `${width}px`;
      }
      book?.update();
    };
    const observer = new ResizeObserver(fitBook);
    if (stage) observer.observe(stage, { box: 'border-box' });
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
    // The library inserts an aspect-ratio wrapper after its first measurement.
    // Observe its real layout too, including when stage dimensions stay fixed.
    observer.observe(root, { box: 'border-box' });
    setStatus('loading');

    const cache = new CatalogPageCache(async (index, signal) => {
      const pdfPage = await pdf.getPage(index + 1);
      if (signal.aborted) {
        pdfPage.cleanup();
        return () => {};
      }
      const base = pdfPage.getViewport({ scale: 1 });
      const viewport = pdfPage.getViewport({
        scale: Math.min(2.5, 1800 / base.width)
      });
      const canvas = document.createElement('canvas');
      let url: string | undefined;
      try {
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas unavailable');
        const task = pdfPage.render({
          canvas,
          canvasContext: context,
          viewport
        });
        const cancel = () => task.cancel();
        signal.addEventListener('abort', cancel, { once: true });
        try {
          await task.promise;
        } finally {
          signal.removeEventListener('abort', cancel);
        }
        if (signal.aborted) return () => {};
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', 0.94)
        );
        if (!blob || signal.aborted) return () => {};
        url = URL.createObjectURL(blob);
        pages[index].src = url;
        await pages[index].decode();
        const ownedUrl = url;
        return () => {
          if (pages[index].getAttribute('src') === ownedUrl)
            pages[index].removeAttribute('src');
          URL.revokeObjectURL(ownedUrl);
        };
      } catch (error) {
        if (url) URL.revokeObjectURL(url);
        throw error;
      } finally {
        canvas.width = canvas.height = 0;
        pdfPage.cleanup();
      }
    });
    const preload = (index: number) => {
      const window = catalogPageWindow(index, pdf.numPages);
      cache.retain(window);
      return Promise.all(window.map((page) => cache.ready(page)));
    };

    const init = async () => {
      try {
        const first = await pdf.getPage(1);
        if (cancelled) return;
        const viewport = first.getViewport({ scale: 1 });
        // Even indices are the left pages of a desktop spread. Mobile keeps
        // the exact requested PDF page, including catalog deep links.
        const requested = Math.min(
          pdf.numPages - 1,
          Math.max(0, pageRef.current - 1)
        );
        const start = mobile ? requested : requested - (requested % 2);
        aspect = (viewport.width * (mobile ? 1 : 2)) / viewport.height;
        fitBook();
        const visible =
          mobile || start + 1 >= pdf.numPages ? [start] : [start, start + 1];
        cache.retain(visible);
        await Promise.all(visible.map((page) => cache.ready(page)));
        if (cancelled) return;
        book = new PageFlip(root, {
          width: viewport.width,
          height: viewport.height,
          size: 'stretch',
          minWidth: mobile ? lastWidth : 40,
          maxWidth: 1600,
          minHeight: 40,
          maxHeight: 2400,
          startPage: start,
          usePortrait: mobile,
          showCover: false,
          autoSize: true,
          drawShadow: true,
          maxShadowOpacity: 0.22,
          flippingTime: window.matchMedia('(prefers-reduced-motion: reduce)')
            .matches
            ? 50
            : 850,
          showPageCorners: true,
          useMouseEvents: true,
          mobileScrollSupport: false,
          swipeDistance: 30,
          disableFlipByClick: false
        });
        bookRef.current = book;
        book.on('flip', (event) => {
          const index = Number(event.data);
          onChangeRef.current(index + 1);
          void preload(index).catch(() => {
            if (!cancelled) setStatus('error');
          });
        });
        book.loadFromHTML(root.querySelectorAll('.catalog-flipbook__leaf'));
        onChangeRef.current(book.getCurrentPageIndex() + 1);
        setStatus('ready');
        void preload(start).catch(() => {
          if (!cancelled) setStatus('error');
        });
      } catch {
        if (!cancelled) setStatus('error');
      }
    };
    void init();
    return () => {
      cancelled = true;
      bookRef.current = null;
      observer.disconnect();
      cache.dispose();
      book?.destroy();
      root.remove();
    };
  }, [pdf, mobile]);

  return (
    <div
      className={`catalog-flipbook${status === 'ready' ? ' is-ready' : ''}`}
      style={
        size.width
          ? { width: size.width * zoom, height: size.height * zoom }
          : undefined
      }
    >
      {status === 'loading' && (
        <p className="catalog-flipbook__status" role="status">
          Preparing your catalog…
        </p>
      )}
      {status === 'error' && (
        <p role="alert">
          This preview couldn’t load.{' '}
          <a
            href="/passblinds-catalog.pdf"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open the PDF
          </a>
          .
        </p>
      )}
      <div
        className="catalog-flipbook__host"
        ref={hostRef}
        aria-hidden={status !== 'ready'}
        style={{ transform: `scale(${zoom})` }}
      />
    </div>
  );
}
