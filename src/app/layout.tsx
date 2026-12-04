import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { GeistSerif } from "geist/font/serif";
import type { Metadata, Viewport } from "next";

import { momentScript } from "@/lib/moment";

import "./globals.css";

export const metadata: Metadata = {
  title: "Vex",
  description: "Pose tes questions, un humain te répond.",
  appleWebApp: { capable: true, title: "Vex", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-moment is set by the inline script before the first paint.
    <html
      lang="fr"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable} ${GeistSerif.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: momentScript() }} />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
