import type { Metadata } from "next";
import { currentUser, db } from "@/server/session";
import { pickerProducts } from "@/server/page-data";
import { userOutfits } from "@/server/handlers/collections";
import { appContext } from "@/server/runtime";
import { PageIntro } from "@/components/site/demo-notice";
import { OutfitBuilder } from "@/components/stylist/outfit-builder";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Outfit builder", description: "Mix pieces from different brands into one outfit and save it.", alternates: { canonical: "/outfit-builder" } };

export default async function OutfitBuilderPage() {
  const [user, items] = await Promise.all([currentUser(), pickerProducts(db(), { limit: 500 })]);
  const saved = user ? await userOutfits(appContext(), user.id) : [];
  return (
    <>
      <PageIntro title="Outfit builder">Mix pieces across brands. Pick a top, a bottom, shoes and a layer, see the total, and save the look.</PageIntro>
      <div className="page">
        <OutfitBuilder items={items} loggedIn={!!user} saved={saved} />
      </div>
    </>
  );
}
