import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/shared/lib/auth-context";
import { AuthGuard } from "@/features/auth/AuthGuard";

export const metadata: Metadata = {
  title: "Monitoring System — APTIKA",
  description: "Dashboard pemantauan aplikasi APTIKA, Diskominfo Jawa Barat",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body className="font-sans antialiased">
        <AuthProvider>
          <AuthGuard>{children}</AuthGuard>
        </AuthProvider>
      </body>
    </html>
  );
}
