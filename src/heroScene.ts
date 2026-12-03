// Coordinates measured against the original 1710 × 920 hero photograph.
const panels = [
  { left: 50.7, right: 60, topLeft: 14.5, topRight: 11.4, openLeft: 39, openRight: 38, closedLeft: 73.8, closedRight: 76.6 },
  { left: 60.65, right: 72.9, topLeft: 11.3, topRight: 7, openLeft: 38, openRight: 36.6, closedLeft: 76.6, closedRight: 79.7 },
  { left: 73.4, right: 85.25, topLeft: 7, topRight: 2.7, openLeft: 36.6, openRight: 35.1, closedLeft: 79.7, closedRight: 83.3 },
  { left: 85.8, right: 100, topLeft: 2.7, topRight: 0, openLeft: 35.1, openRight: 33.8, closedLeft: 83.3, closedRight: 87.6 },
];

export function shadePanels(progress: number) {
  const amount = Math.max(0, Math.min(1, progress));
  return panels.map((panel) => {
    const leftEdge = panel.openLeft + (panel.closedLeft - panel.openLeft) * amount;
    const rightEdge = panel.openRight + (panel.closedRight - panel.openRight) * amount;
    return {
      fabric: `polygon(${panel.left}% ${panel.topLeft}%, ${panel.right}% ${panel.topRight}%, ${panel.right}% ${rightEdge}%, ${panel.left}% ${leftEdge}%)`,
      hem: `polygon(${panel.left}% ${leftEdge - 0.24}%, ${panel.right}% ${rightEdge - 0.24}%, ${panel.right}% ${rightEdge + 0.25}%, ${panel.left}% ${leftEdge + 0.25}%)`,
    };
  });
}

export function heroFrame(width: number, height: number, horizontalPosition: number) {
  const scale = Math.max(width / 1710, height / 920);
  return { width: 1710 * scale, height: 920 * scale, left: (width - 1710 * scale) * horizontalPosition, top: (height - 920 * scale) / 2 };
}

export type HeroFrameBounds = ReturnType<typeof heroFrame>;

export function mascotPlacement(frame: HeroFrameBounds, viewportWidth: number) {
  const remoteMascotScale = 1.2; // Compensate for the replacement PNG's wider transparent margins.
  const baseWidth = viewportWidth <= 780 ? 100 : Math.min(155, Math.max(120, frame.width * 0.082));
  const width = baseWidth * remoteMascotScale;
  const center = frame.left + frame.width * 0.61;
  const tabletop = frame.top + frame.height * 0.87;
  return {
    width,
    left: Math.max(16, Math.min(viewportWidth - width - 16, center - width / 2)),
    top: tabletop - width * 1086 / 1448,
  };
}
