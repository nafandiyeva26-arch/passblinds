import { imageAssets } from './imageAssets';

export type Product = {
  id: string;
  title: string;
  image: string;
  imageSrcSet: string;
  imageAlt: string;
  description: string;
  options: string[];
  catalogLinks: { label: string; page: number }[];
};

export const categories: Product[] = [
  {
    id: 'lohas-shades', title: 'Lohas Shades', image: imageAssets.lohas.src, imageSrcSet: imageAssets.lohas.srcSet,
    imageAlt: 'Cream vertical shades beside full-height living room windows',
    description: 'Soft vertical fabric panels combine sheer and solid sections for an airy, curtain-like finish. Explore textures and colors in the Natural Lohas, Lohas, and New Lohas collections.',
    options: ['Natural Lohas, Lohas, and New Lohas fabric ranges', 'Side-opening and center-split rail configurations', 'Optional motor rail shown in the catalog; compatibility confirmed during consultation'],
    catalogLinks: [{ label: 'Lohas system & rail options', page: 4 }, { label: 'Natural Lohas fabrics', page: 5 }, { label: 'Lohas colors', page: 6 }, { label: 'New Lohas fabrics', page: 7 }],
  },
  {
    id: 'triple-shades', title: 'Triple Shades', image: imageAssets.triple.src, imageSrcSet: imageAssets.triple.srcSet,
    imageAlt: 'Soft white triple shades filtering daylight in a neutral bedroom',
    description: 'Horizontal fabric vanes sit between sheer layers, offering a soft view through the window or greater coverage when closed. The collection includes light-filtering and blackout fabric ranges.',
    options: ['Solus, Leno, Natural, New Triple, and 75 Triple collections', 'Blackout Solus, Blackout Triple, and Zenith Blackout ranges', '55 mm, 70 mm, and 75 mm styles appear across selected ranges; options vary by fabric'],
    catalogLinks: [{ label: 'Triple Shade system', page: 9 }, { label: 'Blackout Solus', page: 10 }, { label: 'Leno Triple Shade', page: 14 }, { label: 'New Triple Shade colors', page: 16 }],
  },
  {
    id: 'zebra-shades', title: 'Zebra Shades', image: imageAssets.zebra.src, imageSrcSet: imageAssets.zebra.srcSet,
    imageAlt: 'Zebra shades with alternating sheer and solid fabric bands in a residential interior',
    description: 'Alternating sheer and solid fabric bands let you adjust light and privacy by changing their alignment. Listed as Combi Shades in the catalog, this family offers a wide range of textures and colors.',
    options: ['White Combi, Aspen, Dove, Dolce, Linen Combi, and other fabric ranges', 'Blackout ranges including Verse, Vella, Brisa, Cielo, Primo, Hit, Best, and Magma', 'Cordless and motor-insert options shown for selected headrails; confirm compatibility with our team'],
    catalogLinks: [{ label: 'Combi / Zebra system', page: 19 }, { label: 'White Combi fabrics', page: 20 }, { label: 'Blackout Verse', page: 22 }, { label: 'Linen Combi', page: 40 }],
  },
  {
    id: 'roller-shades', title: 'Roller Shades', image: imageAssets.roller.src, imageSrcSet: imageAssets.roller.srcSet,
    imageAlt: 'Roller shades in a softly lit residential interior',
    description: 'A single fabric panel creates a clean, simple window covering. Choose from textured fabrics, blackout ranges, and solar screen fabrics to suit the room’s light and privacy needs.',
    options: ['Blackout fabric ranges including SDB, PNB, WLB, LPB, and LNB', 'Sun Screen fabrics with 1% and 3% openness', 'Textured collections including Paron, Win, Woodlook, T/C, and Amunzen', 'Cordless and motor-insert options shown for selected systems'],
    catalogLinks: [{ label: 'Roller Shade system', page: 45 }, { label: 'Blackout fabrics', page: 46 }, { label: 'Solar screen 1% / 3%', page: 50 }, { label: 'Textured fabrics', page: 51 }],
  },
  {
    id: 'honeycomb-shades', title: 'Honeycomb Shades', image: imageAssets.honeycomb.src, imageSrcSet: imageAssets.honeycomb.srcSet,
    imageAlt: 'Cream cellular shade above a reading chair beside a wood-framed window',
    description: 'Also known as cellular shades, this collection has a pleated honeycomb structure. Explore 26 mm Duo Tone, Full Tone, and Blackout fabrics, along with several opening configurations.',
    options: ['26 mm Duo Tone, Full Tone, and Blackout color ranges', 'Top-down configurations shown in the catalog', 'Cordless and pole-stick configurations shown; availability confirmed during consultation'],
    catalogLinks: [{ label: 'Honeycomb systems', page: 59 }, { label: 'Duo Tone colors', page: 60 }, { label: 'Full Tone & Blackout colors', page: 61 }],
  },
  {
    id: 'wood-blinds', title: 'Wood Blinds', image: imageAssets.wood.src, imageSrcSet: imageAssets.wood.srcSet,
    imageAlt: 'Warm wood and neutral horizontal blinds in a bright residential interior',
    description: 'Horizontal wood slats bring a warm, structured look to the window. Explore natural wood finishes and painted colors in the catalog, then review the right finish for your space with our team.',
    options: ['Natural wood-look finishes and neutral painted colors', 'Individual finish codes shown beside each catalog swatch', 'Final dimensions, finish, and operating options confirmed during consultation'],
    catalogLinks: [{ label: 'Wood Blind collection', page: 62 }, { label: 'Wood finishes & colors', page: 63 }, { label: 'Additional finishes', page: 64 }],
  },
];
