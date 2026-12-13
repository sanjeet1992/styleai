import type { Metadata } from "next";
import { ContactForm } from "@/components/forms/simple-forms";
import { providerStatus } from "@/server/page-data";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contact", description: "Questions, brand partnerships and privacy requests.", alternates: { canonical: "/contact" } };

export default function ContactPage() {
  return (
    <div className="page grid gap-12 pt-10 md:grid-cols-[1fr_1.4fr] md:pt-16">
      <div>
        <h1 className="text-5xl md:text-6xl">Contact us</h1>
        <p className="mt-4 max-w-sm text-lg text-ink-soft">Questions about an order go to the retailer you bought from. For everything else, we’re here.</p>
        <dl className="mt-8 grid gap-4">
          <div>
            <dt className="text-sm text-ink-soft">Email</dt>
            <dd>
              <a href={`mailto:${SITE.email}`} className="underline">
                {SITE.email}
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-sm text-ink-soft">Privacy requests</dt>
            <dd>Choose “Privacy or data request” in the form. You can also delete your data yourself from your account page.</dd>
          </div>
        </dl>
      </div>
      <ContactForm turnstileSiteKey={providerStatus().turnstileSiteKey} />
    </div>
  );
}
