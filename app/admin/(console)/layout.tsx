import { AdminHeader } from "@/features/admin/components/admin-header";

export default function ConsoleLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <AdminHeader />
      <main className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-6 px-4 py-8 md:px-8">{children}</main>
    </>
  );
}
