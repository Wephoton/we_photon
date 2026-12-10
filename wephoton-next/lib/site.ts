/** Canonical site origin used across metadata, sitemap, and robots.txt. */
export const SITE_URL = "https://wephoton.in" as const;

export const SITE_ORG = {
  name: "Wephoton",
  legalName: "Wephoton",
  url: SITE_URL,
  logo: `${SITE_URL}/brand/wephoton-logo-dark-text.png`,
  description:
    "Wephoton engineers enterprise software, high-performance mobile applications, and the Dawingo Multiverse SaaS product family.",
  email: "support@wephoton.in",
  telephone: "+91-89391-29202",
  address: {
    streetAddress: "No 26, Pillayar Koil Street, Govinthapuram",
    addressLocality: "Maraimalai Nagar",
    addressRegion: "Tamil Nadu",
    postalCode: "603204",
    addressCountry: "IN",
  },
  socials: [
    "https://www.instagram.com/wephoton.in/",
    "https://www.facebook.com/profile.php?id=61571233043872",
    "https://x.com/wephoton",
    "https://linkedin.com/company/wephoton",
    "https://pinterest.com/wephoton",
    "https://youtube.com/@wephoton",
  ],
} as const;
