import type { Metadata } from "next";
import Link from "next/link";
import { db, requirePageUser } from "@/server/session";
import { MeasurementsForm } from "@/components/forms/account-forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My measurements", robots: { index: false } };

export default async function MeasurementsPage() {
  const user = await requirePageUser("/account/measurements");
  const m = await db().prepare("SELECT * FROM user_measurements WHERE user_id = ?").bind(user.id).first<Record<string, unknown>>();
  return (
    <div className="page grid gap-10 pt-10 md:grid-cols-[1fr_1.6fr] md:pt-16">
      <div>
        <Link href="/account" className="text-sm underline">
          Back to account
        </Link>
        <h1 className="mt-4 text-5xl">My measurements</h1>
        <p className="mt-4 text-ink-soft">Used only to suggest sizes. Leave any field blank if you’re not sure. Measurements are private and deleted with your account.</p>
        <div className="tape mt-8" aria-hidden="true" />
      </div>
      <MeasurementsForm initial={m} />
    </div>
  );
}
