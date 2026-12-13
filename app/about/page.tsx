import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/site/demo-notice";

export const metadata: Metadata = { title: "About", description: "Why StyleAI exists and how it works.", alternates: { canonical: "/about" } };

export default function AboutPage() {
  return (
    <>
      <PageIntro title="One fitting room for every label.">
        Shopping across brands means a dozen tabs, a dozen size charts and a lot of guessing. StyleAI puts them side by side.
      </PageIntro>
      <div className="page grid gap-14">
        <div className="tape" aria-hidden="true" />
        <div className="grid gap-10 md:grid-cols-3">
          {[
            ["Discover", "Browse pieces from many brands in one catalogue, filtered by what matters: size, colour, price, occasion."],
            ["Decide", "Try pieces on with a photo, compare sizes using each brand’s chart, and build outfits across labels."],
            ["Buy direct", "When you’re ready, we send you to the retailer. They handle payment, delivery and returns."],
          ].map(([t, d]) => (
            <div key={t}>
              <h2 className="text-3xl">{t}</h2>
              <p className="mt-3 text-ink-soft">{d}</p>
            </div>
          ))}
        </div>
        <section className="grid gap-4 md:grid-cols-[14rem_1fr]">
          <h2 className="text-3xl">What we won’t do</h2>
          <ul className="grid max-w-prose gap-3 text-ink-soft">
            <li>Show a price or stock level we haven’t received from the retailer or an authorised feed.</li>
            <li>Call something AI when it isn’t. Demo results are always labelled.</li>
            <li>Estimate your body from a photo, or keep your photos longer than you choose.</li>
            <li>Rank products by commission without telling you.</li>
          </ul>
        </section>
        <p>
          Run a brand and want to be listed?{" "}
          <Link href="/contact" className="underline">
            Get in touch
          </Link>
          .
        </p>
      </div>
    </>
  );
}
