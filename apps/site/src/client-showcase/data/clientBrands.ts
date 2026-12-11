import type { ClientBrand } from '../domain/ClientBrand';

export const CLIENT_BRANDS: readonly ClientBrand[] = [
  {
    id: 'moven',
    name: 'MOVEN',
    href: 'https://somosmoven.org',
    altKey: 'client_showcase.brands.moven.alt',
    ctaKey: 'client_showcase.cta',
    logos: {
      light: '/brands/moven/logo-light.png',
      dark: '/brands/moven/logo-dark.png',
      original: '/brands/moven/logo-original.png',
    },
    width: 520,
    height: 194,
  },
];
