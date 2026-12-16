import { BRAND } from "@/lib/brand";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Amrut Captain",
  description: `${BRAND.name} - Waiter & Captain Order Taking App`,
  manifest: "/manifest-captain.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Amrut Captain",
  },
  icons: {
    icon: "/icons/icon-captain-192.png",
    apple: "/icons/apple-touch-icon-captain.png",
  },
};

export default function CaptainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <head>
        <title>Amrut Captain</title>
        <meta name="apple-mobile-web-app-title" content="Amrut Captain" />
        <meta name="application-name" content="Amrut Captain" />
        <link rel="manifest" href="/manifest-captain.json" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon-captain.png" />
      </head>
      {children}
    </>
  );
}
