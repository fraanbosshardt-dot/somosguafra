import type { Metadata, Viewport } from "next";
import { Fredoka, Roboto } from "next/font/google";
import { SITE } from "@/lib/seo";
import { PwaRegister } from "@/components/pwa";
import "./globals.css";
import { PREFERENCE_SCRIPT } from "@/lib/preference-script";

const roboto = Roboto({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-roboto", display: "swap", preload: false }); // la web pública usa Inter: que no baje esta
// Letra del nombre "somosguafra" junto al logo (redondeada, como la del logo).
const brand = Fredoka({ subsets: ["latin"], weight: ["600"], variable: "--font-brand", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: SITE.title, template: "%s · Somos Guafra" },
  description: SITE.description,
  applicationName: SITE.name,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: SITE.name, title: SITE.title, description: SITE.description, url: "/", locale: "es_419" },
  twitter: { card: "summary_large_image", title: SITE.title, description: SITE.description },
  robots: { index: true, follow: true },
  appleWebApp: { capable: true, title: "Somos Guafra", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#16493A" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning className={`${roboto.variable} ${brand.variable}`}>
      <body>
        <script id="somosguafra-preferences" dangerouslySetInnerHTML={{ __html: PREFERENCE_SCRIPT }} />
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
