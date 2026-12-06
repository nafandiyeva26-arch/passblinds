export const origin: string;
export const pages: Record<
  '/' | '/catalog',
  { title: string; description: string; heading: string }
>;
export function metadata(path: '/' | '/catalog'): string;
export function structuredData(path: '/' | '/catalog'): unknown;
