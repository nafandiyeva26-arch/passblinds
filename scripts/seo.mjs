export const origin = 'https://passblinds.com';
export const pages = {
  '/': {
    title: 'Pass Blinds | Custom Window Treatments & Motorized Shades',
    description:
      'Explore custom shades, motorized blinds and premium fabrics from Pass Blinds, with free in-home measurement and professional installation.',
    heading: 'CONTROL THE LIGHT, DEFINE THE MOMENT.'
  },
  '/catalog': {
    title: 'Window Treatment Catalog | Pass Blinds',
    description:
      'Browse the Pass Blinds catalog of fabrics, colors, shade systems and motorized options. Explore the collection online or download the complete PDF.',
    heading: 'Materials made to live with.'
  }
};
export function structuredData(path) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': origin + '/#organization',
        name: 'Pass Blinds',
        url: origin + '/',
        logo: origin + '/images/passblinds-logo.webp',
        telephone: '+1-848-252-0633',
        email: 'info@passblinds.com',
        sameAs: [
          'https://www.instagram.com/passblindes/',
          'https://www.tiktok.com/@passblinds'
        ]
      },
      {
        '@type': 'Service',
        '@id': origin + '/#window-treatments',
        name: 'Custom window treatments',
        serviceType:
          'Custom shades, motorized blinds, in-home measurement and installation',
        provider: { '@id': origin + '/#organization' },
        url: origin + '/#products-heading'
      },
      {
        '@type': 'WebSite',
        '@id': origin + '/#website',
        url: origin + '/',
        name: 'Pass Blinds',
        publisher: { '@id': origin + '/#organization' }
      },
      {
        '@type': path === '/catalog' ? 'CollectionPage' : 'WebPage',
        '@id': origin + path + '#webpage',
        url: origin + path,
        name: pages[path].title,
        description: pages[path].description,
        isPartOf: { '@id': origin + '/#website' },
        about: { '@id': origin + '/#window-treatments' }
      }
    ]
  };
}
const escape = (value) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
export function metadata(path) {
  const page = pages[path],
    canonical = origin + path;
  return `<title>${escape(page.title)}</title>
    <meta name="description" content="${escape(page.description)}" />
    <meta name="robots" content="index,follow" />
    <link rel="canonical" href="${canonical}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Pass Blinds" />
    <meta property="og:locale" content="en_US" />
    <meta property="og:title" content="${escape(page.title)}" />
    <meta property="og:description" content="${escape(page.description)}" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:image" content="${origin}/images/passblinds-logo.webp" />
    <meta property="og:image:type" content="image/webp" />
    <meta property="og:image:width" content="1774" />
    <meta property="og:image:height" content="887" />
    <meta property="og:image:alt" content="PassBlinds logo" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escape(page.title)}" />
    <meta name="twitter:description" content="${escape(page.description)}" />
    <meta name="twitter:image" content="${origin}/images/passblinds-logo.webp" />
    <meta name="twitter:image:alt" content="PassBlinds logo" />
    <script type="application/ld+json">${JSON.stringify(structuredData(path)).replaceAll('<', '\\u003c')}</script>`;
}
