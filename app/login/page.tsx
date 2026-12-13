import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "@/components/forms/simple-forms";
import { providerStatus } from "@/server/page-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Log in", robots: { index: false } };

export default function LoginPage() {
  return (
    <div className="page grid min-h-[70vh] gap-12 py-12 md:grid-cols-2 md:items-center">
      <div>
        <h1 className="text-5xl md:text-6xl">Welcome back.</h1>
        <p className="mt-4 max-w-sm text-lg text-ink-soft">Your wishlist, saved outfits and measurements are waiting.</p>
      </div>
      <div className="w-full max-w-md md:justify-self-end">
        <Suspense>
          <AuthForm mode="login" turnstileSiteKey={providerStatus().turnstileSiteKey} />
        </Suspense>
        <p className="mt-6 text-sm">
          New to StyleAI?{" "}
          <Link href="/register" className="underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
