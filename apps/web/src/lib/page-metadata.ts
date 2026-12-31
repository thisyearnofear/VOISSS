import type { Metadata } from "next";

const siteUrl = new URL(
  process.env.NEXT_PUBLIC_BASE_URL || "https://voisss.famile.xyz"
);

export type PageMetadata = {
  title: string;
  description: string;
  ogImage?: string;
  canonical?: string;
};

export const PAGE_METADATA: Record<string, PageMetadata> = {
  '/': {
    title: 'VOISSS | Voice Marketplace — Describe the Voice, Get Ranked Matches',
    description: 'Type what you need in plain English. Catalog voices are scored, ranked, and explained by an auditable matching rubric. Preview instantly and inspect machine-readable rights before generation.',
  },
  '/marketplace': {
    title: 'Discover | VOISSS Voice Marketplace',
    description: 'Describe the voice you need. Compare provider and contributor inventory, preview samples, inspect license manifests, and choose the right generation or license path.',
  },
  '/generate': {
    title: 'Workspace | VOISSS Voice Generation',
    description: 'Turn text into speech with catalog voices. Free browser previews, metered generation, and license evidence that distinguishes provider terms from contributor licenses.',
  },
  '/sell': {
    title: 'License Your Voice | VOISSS Contributors',
    description: 'Record original audio you are authorized to license and prepare a contributor listing. License purchases split 70% contributor / 30% protocol on Base.',
  },
  '/sell/import': {
    title: 'Import Paused | VOISSS Contributors',
    description: 'ElevenLabs voice import is paused until ownership, provider terms, contributor consent, and publication can be verified end-to-end.',
  },
  '/sell/dashboard': {
    title: 'Dashboard | VOISSS Contributor',
    description: 'Manage contributor listings, pricing, sales counts, and provenance state.',
  },
  '/developers': {
    title: 'API | VOISSS for Developers',
    description: 'Integrate voice generation with machine-readable license evidence. REST API, x402 payment, OpenAPI discovery, manifests, and generation receipts.',
  },
  '/benchmarks': {
    title: 'Benchmarks Retired | VOISSS',
    description: 'The public model-comparison benchmark was retired; production voice matching uses the focused marketplace matching path.',
  },
  '/help': {
    title: 'Help | VOISSS FAQ & Support',
    description: 'Frequently asked questions about VOISSS voice licensing, payments, and API integration.',
  },
  '/contact': {
    title: 'Contact | VOISSS',
    description: 'Get in touch with the VOISSS team. Questions about voice licensing, partnerships, or API access.',
  },
  '/privacy': {
    title: 'Privacy | VOISSS',
    description: 'Read how VOISSS handles voice, account, and payment data.',
  },
};

/** Build complete, route-specific Next.js metadata from the public URL. */
export function getPageMetadata(pathname: keyof typeof PAGE_METADATA): Metadata {
  const page = PAGE_METADATA[pathname];
  const canonical = new URL(pathname, siteUrl).toString();

  return {
    title: page.title,
    description: page.description,
    alternates: { canonical },
    openGraph: {
      title: page.title,
      description: page.description,
      url: canonical,
      siteName: "VOISSS",
      locale: "en_US",
      type: "website",
      images: [{ url: "/og-image.png", width: 1200, height: 630, alt: page.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: page.title,
      description: page.description,
      images: ["/og-image.png"],
    },
  };
}
