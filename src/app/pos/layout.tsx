import { BRAND } from "@/lib/brand";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Amrut POS",
  description: `${BRAND.name} - Cashier POS & Billing Terminal`,
  manifest: "/manifest-pos.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Amrut POS",
  },
  icons: {
    icon: "/icons/icon-pos-192.png",
    apple: "/icons/apple-touch-icon-pos.png",
  },
};

export default function PosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <head>
        <title>Amrut POS</title>
        <meta name="apple-mobile-web-app-title" content="Amrut POS" />
        <meta name="application-name" content="Amrut POS" />
        <link rel="manifest" href="/manifest-pos.json" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon-pos.png" />
      </head>
      {children}
    </>
  );
}
