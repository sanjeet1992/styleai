import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "@/components/forms/simple-forms";
import { providerStatus } from "@/server/page-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Create account", robots: { index: false } };

export default function RegisterPage() {
  return (
    <div className="page grid min-h-[70vh] gap-12 py-12 md:grid-cols-2 md:items-center">
      <div>
        <h1 className="text-5xl md:text-6xl">Make it yours.</h1>
        <ul className="mt-6 grid max-w-sm gap-3 text-lg text-ink-soft">
          <li>Save pieces and outfits across brands.</li>
          <li>Store your measurements for size suggestions.</li>
          <li>Try pieces on with a private photo.</li>
        </ul>
      </div>
      <div className="w-full max-w-md md:justify-self-end">
        <Suspense>
          <AuthForm mode="register" turnstileSiteKey={providerStatus().turnstileSiteKey} />
        </Suspense>
        <p className="mt-6 text-sm">
          Already have an account?{" "}
          <Link href="/login" className="underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
