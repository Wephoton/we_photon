import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { SITE_URL } from "@/lib/site";
import JsonLd from "@/components/json-ld";
import { buildGlobalGraphJsonLd } from "@/lib/structured-data";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Wephoton · Software & Mobile App Development",
    template: "%s | Wephoton",
  },
  description:
    "Wephoton engineers enterprise software, high-performance mobile applications, and the Dawingo Multiverse SaaS product family.",
  keywords: [
    "software development",
    "mobile app development",
    "enterprise software",
    "SaaS",
    "Dawingo",
    "Wephoton",
  ],
  openGraph: {
    title: "Wephoton · Software & Mobile App Development",
    description:
      "Enterprise software, mobile applications, and the Dawingo Multiverse.",
    url: SITE_URL,
    siteName: "Wephoton",
    type: "website",
    images: [
      {
        url: "/brand/social-share.png",
        width: 1200,
        height: 630,
        alt: "Wephoton · Software & Mobile App Development",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@wephoton",
    title: "Wephoton · Software & Mobile App Development",
    description:
      "Enterprise software, mobile applications, and the Dawingo Multiverse.",
    images: [
      {
        url: "/brand/social-share.png",
        width: 1200,
        height: 630,
        alt: "Wephoton · Software & Mobile App Development",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-abyss">
        <JsonLd data={buildGlobalGraphJsonLd()} />
        {children}
      </body>
    </html>
  );
}
