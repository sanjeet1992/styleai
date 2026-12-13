import type { Metadata } from "next";
import Link from "next/link";
import { currentUser, db } from "@/server/session";
import { PageIntro } from "@/components/site/demo-notice";
import { MeasurementsForm } from "@/components/forms/account-forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Size recommendation", description: "How StyleAI recommends sizes from your measurements and each brand’s size chart.", alternates: { canonical: "/size-guide" } };

export default async function SizeGuidePage() {
  const user = await currentUser();
  const m = user ? await db().prepare("SELECT * FROM user_measurements WHERE user_id = ?").bind(user.id).first<Record<string, unknown>>() : null;
  return (
    <>
      <PageIntro title="Find your size">Sizes vary between brands. Save your measurements once and every product page compares them with that brand’s own chart.</PageIntro>
      <div className="page grid gap-14 lg:grid-cols-[1fr_1.2fr]">
        <section aria-labelledby="how" className="grid content-start gap-6">
          <h2 id="how" className="text-3xl">
            How it works
          </h2>
          <ol className="grid gap-5">
            {[
              ["Measure yourself", "Use a soft tape over light clothing. Keep it snug, not tight."],
              ["Save your numbers", "Only the measurements you enter are used. We never estimate your body from a photo."],
              ["Check any product", "We compare your numbers with that product’s size chart, adjust for the fit you like and the garment’s cut, and show how confident we are."],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-4">
                <span className="font-display text-4xl text-haldi-deep">{i + 1}</span>
                <div>
                  <p className="font-semibold">{t}</p>
                  <p className="text-ink-soft">{d}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="tape" aria-hidden="true" />
          <p className="text-sm text-ink-soft">
            Recommendations are a guide. Fabric, stretch and personal taste matter, so always check the retailer’s returns policy before buying.
          </p>
        </section>
        <section aria-labelledby="mine">
          <h2 id="mine" className="mb-6 text-3xl">
            Your measurements
          </h2>
          {user ? (
            <MeasurementsForm initial={m} />
          ) : (
            <div className="rounded-md bg-chalk p-8">
              <p>Create a free account to save your measurements. You can also enter them on any product page without an account.</p>
              <div className="mt-5 flex gap-3">
                <Link href="/register" className="btn btn-primary">
                  Create account
                </Link>
                <Link href="/login?next=/size-guide" className="btn btn-ghost">
                  Log in
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
