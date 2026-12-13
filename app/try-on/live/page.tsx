import type { Metadata } from "next";
import Link from "next/link";
import { currentUser, db } from "@/server/session";
import { pickerProducts, providerStatus } from "@/server/page-data";
import { PageIntro } from "@/components/site/demo-notice";
import { CameraTryOn } from "@/components/tryon/camera-tryon";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Camera try-on", description: "Frame yourself with your camera and try a piece on from a snapshot.", alternates: { canonical: "/try-on/live" } };

export default async function LiveTryOnPage() {
  const [user, products] = await Promise.all([currentUser(), pickerProducts(db(), { tryOnOnly: true, limit: 40 })]);
  return (
    <>
      <PageIntro
        title="Camera try-on"
        aside={
          <Link href="/try-on" className="btn btn-ghost">
            Upload a photo instead
          </Link>
        }
      >
        Turn on your camera, line yourself up with the guide, and take a snapshot. Only that one frame is uploaded.
      </PageIntro>
      <div className="page">
        <CameraTryOn products={products} loggedIn={!!user} providerIsDemo={providerStatus().isDemo} />
      </div>
    </>
  );
}
