import type { Metadata } from "next";
import Link from "next/link";
import { currentUser, db } from "@/server/session";
import { pickerProducts, providerStatus } from "@/server/page-data";
import { PageIntro } from "@/components/site/demo-notice";
import { CameraTryOn } from "@/components/tryon/camera-tryon";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Live AR try-on", description: "Real-time AR try-on: your camera detects your body and fits the piece to you, on-device.", alternates: { canonical: "/try-on/live" } };

export default async function LiveTryOnPage() {
  const [user, products] = await Promise.all([currentUser(), pickerProducts(db(), { tryOnOnly: true, arOnly: true, limit: 60 })]);
  return (
    <>
      <PageIntro
        title="Live AR try-on"
        aside={
          <Link href="/try-on" className="btn btn-ghost">
            Upload a photo instead
          </Link>
        }
      >
        Stand in front of your camera — we detect your body and put the piece on you in real time. Everything runs on your device.
      </PageIntro>
      <div className="page">
        <CameraTryOn products={products} loggedIn={!!user} providerIsDemo={providerStatus().isDemo} />
      </div>
    </>
  );
}
