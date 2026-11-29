import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Enzo · Comando RD",
  description: "Aprovação humana e fila cadenciada de e-mails",
  manifest: "/manifest.webmanifest",
};

export default function EnzoLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
