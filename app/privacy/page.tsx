import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy policy", description: "What StyleAI collects, why, and how to delete it.", alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  return (
    <article className="page prose-legal pt-10 md:pt-16">
      <h1 className="text-5xl md:text-6xl">Privacy policy</h1>
      <p className="mt-4 text-ink-soft">Draft for review by a qualified lawyer before launch. Last updated: December 2026.</p>

      <h2>Who we are</h2>
      <p>StyleAI (“we”) runs a fashion discovery service. We don’t sell products or take payments. This policy explains the personal data we process and your choices, written with India’s Digital Personal Data Protection Act, 2023 in mind.</p>

      <h2>What we collect</h2>
      <ul>
        <li>Account details: name, email and a securely hashed password.</li>
        <li>Preferences you choose to give: favourite brands, colours, styles, budget.</li>
        <li>Body measurements you enter, used only for size suggestions.</li>
        <li>Photos you upload for virtual try-on, and the results generated from them.</li>
        <li>Basic usage data: clicks on retailer links, with your IP address stored only as a one-way hash.</li>
      </ul>

      <h2 id="photos">Your try-on photos</h2>
      <ul>
        <li>We process a photo only after you tick the consent box for that upload.</li>
        <li>Photos and results are stored in private storage and are never public. Our staff cannot view them from the admin dashboard.</li>
        <li>They’re deleted automatically after 24 hours by default. You can change this to between 1 hour and 7 days, or delete them yourself at any time.</li>
        <li>If a try-on provider is connected, your photo is sent to that provider only to create your result, under a contract that forbids other use.</li>
        <li>We never estimate body measurements from your photos.</li>
      </ul>

      <h2>Why we use it</h2>
      <p>To run your account, personalise recommendations (you can turn this off), suggest sizes, create try-on images you request, keep the service secure, and understand which retailer links are used so we can be paid commissions.</p>

      <h2>Sharing</h2>
      <p>We use Cloudflare to host the service and store data. When you click “Buy at retailer”, you leave StyleAI and the retailer’s own privacy policy applies. We don’t sell your personal data.</p>

      <h2>Your rights</h2>
      <ul>
        <li>Access and correct your data on your account page.</li>
        <li>Delete your photos, or your whole account, from your account page. Deletion is immediate and permanent.</li>
        <li>Withdraw consent or ask a question by <Link href="/contact">contacting us</Link>.</li>
      </ul>

      <h2>Cookies</h2>
      <p>We use one essential cookie to keep you logged in. We don’t use advertising cookies. If we add analytics later, we’ll update this page and ask where required.</p>

      <h2>Security</h2>
      <p>Data is encrypted in transit, passwords are hashed, access is restricted by role, and administrative actions are logged.</p>
    </article>
  );
}
