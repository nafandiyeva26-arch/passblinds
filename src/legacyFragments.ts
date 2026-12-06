// Verified legacy section IDs from migration/legacy-inventory.json.
// HTTP never receives fragments; normalize only equivalent sections in the browser.
export const legacyFragments: Readonly<Record<string, string>> = {
  products: 'collection',
  'clinox-about': 'approach',
  'clinox-why-choose': 'approach',
  'clinox-catalog-anchor': 'catalog',
  'clinox-contact': 'contact'
};
