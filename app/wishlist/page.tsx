import type { Metadata } from "next";
import Link from "next/link";
import { requirePageUser } from "@/server/session";
import { wishlistProducts } from "@/server/handlers/collections";
import { appContext } from "@/server/runtime";
import { PageIntro } from "@/components/site/demo-notice";
import { ProductGrid } from "@/components/catalog/product-card";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Wishlist", robots: { index: false } };

export default async function WishlistPage() {
  const user = await requirePageUser("/wishlist");
  const items = await wishlistProducts(appContext(), user.id);
  return (
    <>
      <PageIntro title="Wishlist">{items.length ? `${items.length} saved ${items.length === 1 ? "piece" : "pieces"}.` : null}</PageIntro>
      <div className="page">
        {items.length === 0 ? (
          <div className="rounded-md border border-dashed border-ink/25 p-10">
            <p className="text-lg">Nothing saved yet. Tap Save on any product to keep it here.</p>
            <Link href="/explore" className="btn btn-primary mt-5">
              Explore the catalogue
            </Link>
          </div>
        ) : (
          <ProductGrid items={items} />
        )}
      </div>
    </>
  );
}
