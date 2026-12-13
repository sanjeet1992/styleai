import type { Metadata } from "next";

export const metadata: Metadata = { title: "Affiliate disclosure", alternates: { canonical: "/affiliate-disclosure" } };

export default function AffiliatePage() {
  return (
    <article className="page prose-legal pt-10 md:pt-16">
      <h1 className="text-5xl md:text-6xl">Affiliate disclosure</h1>
      <h2>How StyleAI earns money</h2>
      <p>When you click “Buy at retailer” and then make a purchase, the retailer or an affiliate network may pay us a commission. You pay the same price either way.</p>
      <h2>What that means for you</h2>
      <ul>
        <li>Retailer links are marked as sponsored and open the retailer’s own site.</li>
        <li>Prices, discounts and stock are set by the retailer. We show the last values we received and when we received them.</li>
        <li>Commission never changes your size suggestion or try-on result.</li>
        <li>We record that a link was clicked (with your IP address stored only as a hash) so we can reconcile commissions.</li>
      </ul>
      <h2>Demo data</h2>
      <p>While we connect retailer feeds, parts of the catalogue are demo data: fictional brands, sample prices and illustrated placeholders. These are labelled “Demo” and have no shopping links.</p>
      <h2>Product data sources</h2>
      <p>We only use product information from official retailer APIs, authorised affiliate feeds, licensed sources or brands that send it to us. We don’t scrape websites without permission.</p>
    </article>
  );
}
