import { BRAND } from "@/lib/brand";
import type { Metadata } from "next";
import AdminShell from "@/components/admin/AdminShell";

export const metadata: Metadata = {
  title: "Amrut Admin",
  description: `${BRAND.name} - Owner & Admin Management App`,
  manifest: "/manifest-owner.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Amrut Admin",
  },
  icons: {
    icon: "/icons/icon-admin-192.png",
    apple: "/icons/apple-touch-icon-admin.png",
  },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <head>
        <title>Amrut Admin</title>
        <meta name="apple-mobile-web-app-title" content="Amrut Admin" />
        <meta name="application-name" content="Amrut Admin" />
        <link rel="manifest" href="/manifest-owner.json" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon-admin.png" />
      </head>
      <AdminShell>{children}</AdminShell>
    </>
  );
}
