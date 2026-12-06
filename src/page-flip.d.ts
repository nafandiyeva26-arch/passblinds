declare module 'page-flip' {
  export class PageFlip {
    constructor(element: HTMLElement, settings: {
      width: number; height: number; size: 'fixed' | 'stretch';
      minWidth: number; maxWidth: number; minHeight: number; maxHeight: number;
      startPage: number; usePortrait: boolean; showCover: boolean; autoSize: boolean;
      drawShadow: boolean; maxShadowOpacity: number; flippingTime: number;
      showPageCorners: boolean; useMouseEvents: boolean; mobileScrollSupport: boolean;
      swipeDistance: number; disableFlipByClick: boolean;
    });
    on(event: 'flip', callback: (event: { data: number; object: PageFlip }) => void): void;
    loadFromHTML(pages: NodeListOf<HTMLElement>): void;
    getCurrentPageIndex(): number;
    getPageCount(): number;
    getOrientation(): 'portrait' | 'landscape';
    turnToPage(page: number): void;
    getSettings(): { minWidth: number };
    getState(): 'read' | 'flipping' | 'user_fold' | 'fold_corner';
    update(): void;
    flipPrev(corner: 'top' | 'bottom'): void;
    flipNext(corner: 'top' | 'bottom'): void;
    destroy(): void;
  }
}
