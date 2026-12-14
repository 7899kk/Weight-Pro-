import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import Script from "next/script";
import { Toaster } from "sonner";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "WEIGHT PRO - Smart Calorie & Health Tracker",
  description: "Track calories, nutrition, weight, sleep, hydration, vitals and more. AI-powered health insights with Indian food database. Made by Karthik - Scorpio Productions.",
  keywords: ["health", "calorie tracker", "nutrition", "weight loss", "fitness", "Indian food", "weight pro", "Scorpio Productions"],
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "WEIGHT PRO",
  },
  applicationName: "WEIGHT PRO",
  authors: [{ name: "Karthik", url: "https://scorpio-productions.app" }],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#6366f1",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="apple-touch-icon" href="/app-logo.png" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="WEIGHT PRO" />
        {/* APK AI bridge: answers /api/ai calls directly on the device when
            there is no server (static export inside the APK). It passes real
            server responses through untouched. */}
        <Script src="/wp-ai-bridge.js" strategy="beforeInteractive" />
      </head>
      <body className={`${geistSans.variable} antialiased bg-background text-foreground`}>
        {children}
        <Toaster position="top-center" richColors closeButton />
        {/* Service Worker Registration for PWA/APK */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').catch(function() {});
                });
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
