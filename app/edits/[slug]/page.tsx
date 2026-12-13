import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogView, loadCatalog, parseQuery, type SearchParams } from "@/components/catalog/catalog-view";
import { PageIntro } from "@/components/site/demo-notice";
import { EDITS, getEdit } from "@/lib/edits";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }>; searchParams: SearchParams };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const e = getEdit((await params).slug);
  if (!e) return { title: "Not found" };
  return { title: e.title, description: e.intro, alternates: { canonical: `/edits/${e.slug}` }, openGraph: { title: e.title, description: e.intro } };
}

export default async function EditPage({ params, searchParams }: Props) {
  const e = getEdit((await params).slug);
  if (!e) notFound();
  const data = await loadCatalog(parseQuery(await searchParams, e.query));
  const others = EDITS.filter((x) => x.slug !== e.slug).slice(0, 6);
  return (
    <>
      <PageIntro title={e.title}>{e.intro}</PageIntro>
      <div className="page grid gap-14">
        <CatalogView basePath={`/edits/${e.slug}`} data={data} />
        <section aria-labelledby="more-edits">
          <h2 id="more-edits" className="mb-4 text-3xl">
            More edits
          </h2>
          <ul className="flex flex-wrap gap-2">
            {others.map((o) => (
              <li key={o.slug}>
                <Link href={`/edits/${o.slug}`} className="chip hover:border-ink">
                  {o.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
