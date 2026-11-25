import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Ops", template: "%s · MOTC Ops" },
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  return <div className="flex min-h-dvh flex-col bg-background">{children}</div>;
}
