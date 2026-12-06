import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type TouchEvent as ReactTouchEvent } from 'react';
import { ChevronLeft, ChevronRight, Download, Expand, Maximize2, Minus, Plus, Shrink } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { CatalogFlipbook, type CatalogFlipbookHandle } from './CatalogFlipbook';
import { SiteHeader } from './SiteHeader';
import { useFullscreen } from './useFullscreen';
import './catalog-viewer.css';

const clampCatalogZoom = (value: number) => Math.min(3, Math.max(1, Number(value.toFixed(2))));
const touchDistance = (touches: { length: number; [index: number]: { clientX: number; clientY: number } }) => {
  if (touches.length < 2) return 0;
  const first = touches[0];
  const second = touches[1];
  return Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY);
};

export default function CatalogViewer() {
  const viewerRef = useRef<HTMLElement>(null);
  const { isFullscreen, isPending, toggleFullscreen } = useFullscreen(viewerRef);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(() => {
    const requestedPage = Number(new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search).get('page'));
    return Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
  const [zoom, setZoom] = useState(1);
  const previousZoom = useRef(1);
  const stageRef = useRef<HTMLDivElement>(null);
  const flipbookRef = useRef<CatalogFlipbookHandle>(null);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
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
        setCurrentPage((page) => Math.min(page, loadedPdf.numPages));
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
    setZoom(1);
    stageRef.current?.scrollTo({ left: 0, top: 0, behavior: 'auto' });
  }, [isMobile]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const previous = previousZoom.current;
    if (zoom === 1) {
      stage.scrollLeft = stage.scrollTop = 0;
    } else if (previous === 1) {
      stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
      stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
    } else {
      const ratio = zoom / previous;
      stage.scrollLeft = (stage.scrollLeft + stage.clientWidth / 2) * ratio - stage.clientWidth / 2;
      stage.scrollTop = (stage.scrollTop + stage.clientHeight / 2) * ratio - stage.clientHeight / 2;
    }
    previousZoom.current = zoom;
  }, [zoom]);

  const resetZoom = () => {
    setZoom(1);
    stageRef.current?.scrollTo({ left: 0, top: 0, behavior: 'auto' });
  };
  const updateZoom = (nextZoom: number) => {
    const next = clampCatalogZoom(nextZoom);
    setZoom(next);
    if (next === 1) stageRef.current?.scrollTo({ left: 0, top: 0, behavior: 'auto' });
  };

  const handlePrevious = () => {
    if (zoom > 1) { resetZoom(); requestAnimationFrame(() => flipbookRef.current?.previous()); return; }
    flipbookRef.current?.previous();
  };
  const handleNext = () => {
    if (zoom > 1) { resetZoom(); requestAnimationFrame(() => flipbookRef.current?.next()); return; }
    flipbookRef.current?.next();
  };
  const isAtEnd = isMobile ? currentPage >= pageCount : currentPage + 1 >= pageCount;
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); handlePrevious(); }
    if (event.key === 'ArrowRight') { event.preventDefault(); handleNext(); }
    if (event.key === '+' || event.key === '=') { event.preventDefault(); updateZoom(zoom + 0.25); }
    if (event.key === '-') { event.preventDefault(); updateZoom(zoom - 0.25); }
    if (event.key === '0') { event.preventDefault(); resetZoom(); }
  };
  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (zoom === 1) {
      // Captured at base zoom only for reduced motion; avoid PageFlip's animated
      // gesture state while preserving the existing single-page navigation.
      const touch = event.touches.length === 1 ? event.touches[0] : null;
      const insideBook = event.target instanceof Element && event.target.closest('.catalog-flipbook__host');
      touchStartX.current = touch && insideBook ? touch.clientX : null;
      touchStartY.current = touch && insideBook ? touch.clientY : null;
      return;
    }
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
    if (zoom === 1) return;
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
    if (zoom === 1) {
      const touch = event.changedTouches[0], startX = touchStartX.current, startY = touchStartY.current;
      touchStartX.current = touchStartY.current = null;
      if (!touch || startX === null || startY === null) return;
      const dx = touch.clientX - startX, dy = touch.clientY - startY;
      if (Math.abs(dy) > 40) return;
      if (Math.abs(dx) >= 40) {
        if (event.cancelable) event.preventDefault();
        if (dx < 0) handleNext(); else handlePrevious();
      } else if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
        const box = stageRef.current?.querySelector('.catalog-flipbook__host')?.getBoundingClientRect();
        if (!box || touch.clientX < box.left || touch.clientX > box.right) return;
        if (event.cancelable) event.preventDefault();
        if (touch.clientX - box.left > box.width * 0.4) handleNext(); else handlePrevious();
      }
      return;
    }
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
  return (
    <main className={`catalog-viewer${isFullscreen ? ' is-fullscreen' : ''}`} ref={viewerRef}>
      <SiteHeader />
      <section className="catalog-viewer__content" aria-labelledby="catalog-viewer-heading">
        <p className="catalog-viewer__eyebrow">EXPLORE THE COLLECTION</p>
        <h1 id="catalog-viewer-heading">Materials made to live with.</h1>
        <p className="catalog-viewer__intro">Browse the PassBlinds collection at your own pace.</p>
        <noscript><p><a href="/passblinds-catalog.pdf">Open the PDF directly</a>.</p></noscript>
        {isLoading && <div className="catalog-viewer__state" role="status">Loading catalog…</div>}
        {error && <div className="catalog-viewer__state catalog-viewer__state--error" role="alert">We couldn’t load the catalog. <a href="/passblinds-catalog.pdf" target="_blank" rel="noopener noreferrer">Open the PDF directly</a>.</div>}
        {pdf && !error && <>
          <div className="catalog-viewer__toolbar" role="group" aria-label="Catalog controls">
            <div className="catalog-viewer__controls">
              <button type="button" onClick={handlePrevious} disabled={currentPage <= 1} aria-label="Previous page"><ChevronLeft size={18} aria-hidden="true" /></button>
              <span className="catalog-viewer__page-count" aria-live="polite"><small>{isMobile || !secondPage ? 'PAGE' : 'PAGES'}</small><strong>{currentPage}{secondPage ? `–${secondPage}` : ''} <i>/</i> {pageCount}</strong></span>
              <button type="button" onClick={handleNext} disabled={isAtEnd} aria-label="Next page"><ChevronRight size={18} aria-hidden="true" /></button>
            </div>
            <div className="catalog-viewer__zoom-controls" aria-label="Zoom controls">
              <button type="button" onClick={() => updateZoom(zoom - 0.25)} disabled={zoom <= 1} aria-label="Zoom out"><Minus size={16} aria-hidden="true" /></button>
              <span aria-live="polite">{Math.round(zoom * 100)}%</span>
              <button type="button" onClick={() => updateZoom(zoom + 0.25)} disabled={zoom >= 3} aria-label="Zoom in"><Plus size={16} aria-hidden="true" /></button>
              <button type="button" className="catalog-viewer__zoom-reset" onClick={resetZoom} disabled={zoom === 1} aria-label="Fit catalog to screen" title="Fit to screen"><Maximize2 size={15} aria-hidden="true" /></button>
            </div>
            <div className="catalog-viewer__actions">
              <button type="button" className="catalog-viewer__download" onClick={toggleFullscreen} disabled={isPending} aria-pressed={isFullscreen} aria-label={isFullscreen ? 'Exit full screen' : 'Open catalog in full screen'} title={isFullscreen ? 'Exit full screen (Esc)' : 'Full screen'}>{isFullscreen ? <Shrink size={17} aria-hidden="true" /> : <Expand size={17} aria-hidden="true" />}<span>{isFullscreen ? 'EXIT FULL SCREEN' : 'FULL SCREEN'}</span></button>
              <a className="catalog-viewer__download" href="/passblinds-catalog.pdf" download="passblinds-catalog.pdf" aria-label="Download catalog PDF" title="Download PDF"><Download size={16} aria-hidden="true" /><span>DOWNLOAD PDF</span></a>
            </div>
          </div>
          <div className={`catalog-book__stage${zoom > 1 ? ' is-zoomed' : ''}`} ref={stageRef} role="region" aria-label="PassBlinds catalog pages" tabIndex={0} onKeyDown={handleKeyDown} onMouseDownCapture={(event) => { if (zoom > 1) event.stopPropagation(); }} onMouseMoveCapture={(event) => { if (zoom > 1) event.stopPropagation(); }} onMouseUpCapture={(event) => { if (zoom > 1) event.stopPropagation(); }} onTouchStartCapture={(event) => { if (zoom > 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { event.stopPropagation(); handleTouchStart(event); } }} onTouchMoveCapture={(event) => { if (zoom > 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { event.stopPropagation(); handleTouchMove(event); } }} onTouchEndCapture={(event) => { if (zoom > 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { event.stopPropagation(); handleTouchEnd(event); } }} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp}>
            <CatalogFlipbook ref={flipbookRef} pdf={pdf} page={currentPage} mobile={isMobile} zoom={zoom} onPageChange={setCurrentPage} />
          </div>
          <p className="catalog-viewer__hint">{zoom > 1 ? 'DRAG TO EXPLORE · FIT TO RETURN TO PAGE TURNING' : isMobile ? 'SWIPE OR TAP TO TURN THE PAGE · + TO ZOOM' : 'DRAG A PAGE OR CLICK TO TURN · ARROW KEYS TO BROWSE · + / − TO ZOOM'}</p>
        </>}
      </section>
    </main>
  );
}

