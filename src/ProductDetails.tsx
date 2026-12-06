import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, MoveRight, X } from 'lucide-react';
import type { Product } from './products';

export function ProductDetails({ product, onClose, onRequestQuote }: { product: Product; onClose: () => void; onRequestQuote: (product: Product) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isClosing, setIsClosing] = useState(false);
  const closing = useRef(false);
  const closeTimer = useRef<number | null>(null);
  const afterClose = useRef<(() => void) | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    if (dialog && !dialog.open) dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    };
  }, []);

  const finishClose = () => {
    const callback = afterClose.current;
    if (!callback) return;
    afterClose.current = null;
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    callback();
  };
  const requestClose = (callback = onClose) => {
    if (closing.current) return;
    closing.current = true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      callback();
      return;
    }
    afterClose.current = callback;
    if (dialogRef.current) {
      const current = window.getComputedStyle(dialogRef.current);
      dialogRef.current.style.setProperty('--details-exit-opacity', current.opacity);
      dialogRef.current.style.setProperty('--details-exit-transform', current.transform);
    }
    setIsClosing(true);
    // Keep the focus trap and backdrop until the exit finishes. The timeout
    // also completes the close if the browser interrupts the CSS animation.
    closeTimer.current = window.setTimeout(finishClose, 280);
  };

  return (
    <dialog ref={dialogRef} className={`product-details${isClosing ? ' is-closing' : ''}`} aria-labelledby="product-details-title" onCancel={(event) => { event.preventDefault(); requestClose(); }} onClose={() => { if (!closing.current) onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) requestClose(); }} onAnimationEnd={(event) => { if (event.target === event.currentTarget && event.animationName === 'product-details-exit') finishClose(); }}>
      <div className="product-details__layout">
        <button className="product-details__close" type="button" onClick={() => requestClose()} disabled={isClosing} aria-label="Close product details" autoFocus><X size={22} /></button>
        <img className="product-details__image" src={product.image} srcSet={product.imageSrcSet} sizes="(max-width: 780px) 90vw, 50vw" decoding="async" width="1122" height="1402" alt={product.imageAlt} />
        <div className="product-details__content">
          <p className="eyebrow">THE COLLECTION</p>
          <h2 id="product-details-title">{product.title}</h2>
          <p>{product.description}</p>
          <h3>Materials & options</h3>
          <ul>{product.options.map((option) => <li key={option}>{option}</li>)}</ul>
          <h3>Explore this collection</h3>
          <div className="product-details__catalog-links">{product.catalogLinks.map((link) => <a key={link.page} href={`/catalog?page=${link.page}`} target="_self">{link.label} <span>PAGE {link.page} <ArrowUpRight size={14} aria-hidden="true" /></span></a>)}</div>
          <p className="product-details__note">Images illustrate the style. See the catalog for fabric and color references. Fabric, color, and operating options are confirmed during your consultation.</p>
          <button type="button" className="lower-button" onClick={() => requestClose(() => onRequestQuote(product))} disabled={isClosing}>GET A QUOTE FOR THIS STYLE <MoveRight size={16} aria-hidden="true" /></button>
        </div>
      </div>
    </dialog>
  );
}
