import type { Metadata } from "next";
import { LogoMark } from "@/components/layout/logo";
import { LoginForm } from "@/features/admin/components/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function AdminLoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <div className="flex items-center gap-3">
        <LogoMark />
        <h1 className="font-heading text-2xl font-bold">MOTC Ops</h1>
      </div>
      <p className="text-sm text-muted-foreground">Staff only. Sign in with your password and the code from your authenticator app.</p>
      <LoginForm />
    </main>
  );
}
