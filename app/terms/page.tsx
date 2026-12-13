import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Terms and conditions", alternates: { canonical: "/terms" } };

export default function TermsPage() {
  return (
    <article className="page prose-legal pt-10 md:pt-16">
      <h1 className="text-5xl md:text-6xl">Terms and conditions</h1>
      <p className="mt-4 text-ink-soft">Draft for review by a qualified lawyer before launch. Last updated: December 2026.</p>
      <h2>The service</h2>
      <p>StyleAI helps you discover clothing from third-party brands and retailers. We are not the seller. Purchases, payments, delivery, returns and refunds are between you and the retailer.</p>
      <h2>Information accuracy</h2>
      <p>Product details, prices and availability come from retailers or authorised feeds and can change. The retailer’s site is the final word. Items marked “Demo” are illustrative and not for sale.</p>
      <h2>Try-on and size suggestions</h2>
      <p>Virtual try-on images and size suggestions are visual and informational aids. They can be inaccurate and are not a guarantee of fit or appearance.</p>
      <h2>Your account</h2>
      <ul>
        <li>Keep your password safe. You’re responsible for activity on your account.</li>
        <li>Only upload photos of yourself, or of someone who has given you permission.</li>
        <li>Don’t upload unlawful, sexual or harmful content, or try to disrupt the service.</li>
      </ul>
      <h2>Affiliate links</h2>
      <p>
        Some links earn us a commission. See the <Link href="/affiliate-disclosure">affiliate disclosure</Link>.
      </p>
      <h2>Liability</h2>
      <p>To the extent permitted by law, StyleAI is not liable for retailer products or services, or for decisions made using try-on images or size suggestions.</p>
      <h2>Changes and law</h2>
      <p>We may update these terms and will note the date above. These terms are governed by the laws of India.</p>
    </article>
  );
}
