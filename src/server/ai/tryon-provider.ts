import type { AppEnv } from "../types";

/**
 * Virtual try-on provider abstraction.
 * Photorealistic try-on needs a specialised external service (diffusion-based VTON).
 * We deliberately do NOT fake this: the mock provider returns a clearly-labelled
 * placeholder card, never a composited "AI" image.
 */
export interface TryOnInput {
  personImage: ArrayBuffer;
  personContentType: string;
  garmentImageUrl: string | null;
  garment: { name: string; category: string; slot: string };
}

export type TryOnOutput =
  | { kind: "image"; bytes: ArrayBuffer; contentType: string; isDemo: boolean }
  | { kind: "error"; message: string; retryable: boolean };

export interface TryOnProvider {
  readonly name: string;
  readonly isDemo: boolean;
  run(input: TryOnInput): Promise<TryOnOutput>;
}

function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
}

export class MockTryOnProvider implements TryOnProvider {
  readonly name = "mock";
  readonly isDemo = true;
  async run(input: TryOnInput): Promise<TryOnOutput> {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="1024" viewBox="0 0 768 1024">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#efe7dc"/><stop offset="1" stop-color="#d9c8b4"/></linearGradient></defs>
  <rect width="768" height="1024" fill="url(#g)"/>
  <rect x="40" y="40" width="688" height="944" fill="none" stroke="#141210" stroke-width="2" stroke-dasharray="10 8"/>
  <text x="384" y="420" text-anchor="middle" font-family="Georgia,serif" font-size="52" fill="#141210">Demo result</text>
  <text x="384" y="480" text-anchor="middle" font-family="Arial,sans-serif" font-size="24" fill="#5a524a">${escapeXml(input.garment.name.slice(0, 48))}</text>
  <text x="384" y="560" text-anchor="middle" font-family="Arial,sans-serif" font-size="20" fill="#b4532a">NOT AN AI-GENERATED IMAGE</text>
  <text x="384" y="596" text-anchor="middle" font-family="Arial,sans-serif" font-size="18" fill="#5a524a">Connect a virtual try-on provider to see real results.</text>
</svg>`;
    const bytes = new TextEncoder().encode(svg);
    return { kind: "image", bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, contentType: "image/svg+xml", isDemo: true };
  }
}

/**
 * Generic HTTP adapter template for a commercial VTON API.
 * Contract assumed: POST multipart {person_image, garment_image_url, category} → image bytes.
 * Every vendor's API differs — adapt `run()` to your chosen provider's docs before enabling.
 */
export class HttpTryOnProvider implements TryOnProvider {
  readonly name = "http";
  readonly isDemo = false;
  constructor(
    private readonly url: string,
    private readonly apiKey: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {}
  async run(input: TryOnInput): Promise<TryOnOutput> {
    if (!input.garmentImageUrl) return { kind: "error", message: "Garment image is not available to the provider.", retryable: false };
    const form = new FormData();
    form.set("person_image", new Blob([input.personImage], { type: input.personContentType }), "person");
    form.set("garment_image_url", input.garmentImageUrl);
    form.set("category", input.garment.slot);
    const res = await this.fetcher(this.url, { method: "POST", headers: { authorization: `Bearer ${this.apiKey}` }, body: form });
    if (!res.ok) return { kind: "error", message: `Provider returned ${res.status}`, retryable: res.status >= 500 || res.status === 429 };
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.startsWith("image/")) return { kind: "error", message: "Provider did not return an image.", retryable: false };
    return { kind: "image", bytes: await res.arrayBuffer(), contentType: ct.split(";")[0]!, isDemo: false };
  }
}

export function getTryOnProvider(env: AppEnv): TryOnProvider {
  if (env.TRYON_PROVIDER === "http") {
    if (!env.TRYON_API_URL || !env.TRYON_API_KEY) {
      throw new Error("TRYON_PROVIDER=http but TRYON_API_URL / TRYON_API_KEY are not configured");
    }
    return new HttpTryOnProvider(env.TRYON_API_URL, env.TRYON_API_KEY);
  }
  if (env.APP_ENV === "production" && env.TRYON_PROVIDER !== "mock") {
    throw new Error(`Unknown TRYON_PROVIDER: ${env.TRYON_PROVIDER}`);
  }
  return new MockTryOnProvider();
}
