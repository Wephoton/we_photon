import { SITE_ORG, SITE_URL } from "@/lib/site";
import type { FaqItem } from "@/lib/faq";

const ORG_ID = `${SITE_URL}/#organization`;
const WEBSITE_ID = `${SITE_URL}/#website`;

/** Escapes `<` to prevent `</script>` breakout XSS inside JSON-LD script tags. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function buildGlobalGraphJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": ORG_ID,
        name: SITE_ORG.name,
        legalName: SITE_ORG.legalName,
        url: SITE_ORG.url,
        logo: SITE_ORG.logo,
        description: SITE_ORG.description,
        email: SITE_ORG.email,
        telephone: SITE_ORG.telephone,
        address: {
          "@type": "PostalAddress",
          ...SITE_ORG.address,
        },
        sameAs: [...SITE_ORG.socials],
      },
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        url: SITE_URL,
        name: SITE_ORG.name,
        publisher: { "@id": ORG_ID },
      },
    ],
  };
}

export function buildServicesCatalogJsonLd(): Record<string, unknown> {
  const offers = [
    {
      name: "Custom Website Development",
      description:
        "Fast, secure, search-ready websites engineered on modern frameworks.",
      price: "4000",
    },
    {
      name: "Mobile App Development",
      description:
        "High-performance iOS & Android apps, native or cross-platform.",
      price: "55000",
    },
    {
      name: "Enterprise E-commerce Platforms",
      description:
        "Full-scale commerce architecture built for catalogue depth and traffic.",
      price: "85000",
    },
  ];

  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: "Software, Web & Mobile App Development",
    provider: { "@id": ORG_ID },
    areaServed: "Worldwide",
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: "Wephoton Development Tiers",
      itemListElement: offers.map((offer) => ({
        "@type": "Offer",
        name: offer.name,
        description: offer.description,
        priceCurrency: "INR",
        price: offer.price,
        priceSpecification: {
          "@type": "UnitPriceSpecification",
          priceCurrency: "INR",
          minPrice: Number(offer.price),
          valueAddedTaxIncluded: false,
        },
        url: `${SITE_URL}/contact`,
      })),
    },
  };
}

export function buildDawingoCollectionJsonLd(): Record<string, unknown> {
  const apps = [
    {
      name: "Dawingo Resto",
      description:
        "Restaurant Management — orders, kitchen displays, billing, inventory, and analytics for restaurants.",
      applicationCategory: "BusinessApplication",
      url: "https://dawingo.run.place",
      image: `${SITE_URL}/brand/dawingo-resto-v2.png`,
    },
    {
      name: "Dawingo Radiowaves",
      description:
        "Live Radio & Podcasts — thousands of live stations and podcasts streamed free in the browser.",
      applicationCategory: "MultimediaApplication",
      url: "https://radiowaves.dawingo.run.place",
      image: `${SITE_URL}/brand/dawingo-radiowaves.png`,
    },
  ];

  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "The Dawingo Multiverse",
    url: `${SITE_URL}/dawingo`,
    description:
      "Wephoton's SaaS product family including Dawingo Resto and Dawingo Radiowaves.",
    isPartOf: { "@id": WEBSITE_ID },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: apps.map((app, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "SoftwareApplication",
          name: app.name,
          description: app.description,
          applicationCategory: app.applicationCategory,
          operatingSystem: "Web",
          url: app.url,
          image: app.image,
          publisher: { "@id": ORG_ID },
        },
      })),
    },
  };
}

export function buildFaqPageJsonLd(
  items: readonly FaqItem[]
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    url: `${SITE_URL}/contact`,
    mainEntity: items.map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: {
        "@type": "Answer",
        text: a,
      },
    })),
  };
}
