export interface ClientBrandLogos {
  readonly light: string;
  readonly dark: string;
  readonly original: string;
}

export interface ClientBrand {
  readonly id: string;
  readonly name: string;
  readonly href: string;
  readonly altKey: string;
  readonly ctaKey: string;
  readonly logos: ClientBrandLogos;
  readonly width: number;
  readonly height: number;
}
