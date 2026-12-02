import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const APP_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: "WhatsApp AI Support Console",
  description:
    "Connect your WhatsApp Business number, let AI answer common questions and hand off to humans when needed.",
  keywords: [
    "WhatsApp",
    "AI chatbot",
    "customer support",
    "auto reply",
    "WhatsApp Business",
    "conversation inbox",
    "FAQ bot",
  ],
  icons: {
    icon: "./icon.svg",
  },
  openGraph: {
    title: "WhatsApp AI Support Console",
    description:
      "AI auto-replies, human hand-off, working hours and conversation logs for WhatsApp Business.",
    url: "/",
    siteName: "WhatsApp AI Support",
    locale: "en_US",
    type: "website",
    // No images array here - the file-convention opengraph-image.tsx supplies
    // a locked 1200x630 PNG (item 4: aspect ratio reserved, zero CLS).
  },
  twitter: {
    card: "summary_large_image",
    title: "WhatsApp AI Support Console",
    description:
      "AI auto-replies, human hand-off, working hours and conversation logs for WhatsApp Business.",
  },
};

/* Item 3 - no theme flash: this tiny blocking script runs inside <head>
   BEFORE first paint. It reads the persisted theme from localStorage and
   applies the class on <html> immediately, so there is never a flash of
   the wrong theme (or of unstyled UA chrome). The light-only app defaults
   to "light"; if a dark theme lands later it slots in with zero flash. */
const themeNoFlashScript = `(function(){try{var t=localStorage.getItem("theme");var d=t==="dark";var e=document.documentElement;e.classList.toggle("dark",d);e.dataset.theme=d?"dark":"light";}catch(e){}document.documentElement.dataset.themeApplied="true";})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeNoFlashScript }} />
      </head>
      <body
        className={`${jakarta.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
