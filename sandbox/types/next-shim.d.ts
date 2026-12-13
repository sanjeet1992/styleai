// Minimal Next.js typings for offline type-checking only.
declare module "next" {
  export interface Metadata {
    [k: string]: unknown;
  }
  export interface Viewport {
    [k: string]: unknown;
  }
  export interface NextConfig {
    [k: string]: unknown;
    headers?: () => Promise<{ source: string; headers: { key: string; value: string }[] }[]>;
  }
  export namespace MetadataRoute {
    type Sitemap = { url: string; lastModified?: string | Date; changeFrequency?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never"; priority?: number }[];
    type Robots = { rules: { userAgent: string; allow?: string | string[]; disallow?: string | string[] }[]; sitemap?: string };
  }
}
declare module "next/link" {
  const Link: (props: { href: string; children?: React.ReactNode; className?: string; prefetch?: boolean; rel?: string; [k: string]: unknown }) => JSX.Element;
  export default Link;
}
declare module "next/navigation" {
  export function notFound(): never;
  export function redirect(url: string): never;
  export function usePathname(): string;
  export function useSearchParams(): URLSearchParams;
  export function useRouter(): { push(url: string): void; refresh(): void; replace(url: string): void; back(): void };
}
declare module "next/headers" {
  export function cookies(): Promise<{ get(name: string): { value: string } | undefined }>;
}
declare module "next/font/google" {
  type F = (o: { subsets: string[]; variable?: string; display?: string; weight?: string | string[] }) => { variable: string; className: string };
  export const Albert_Sans: F;
  export const Bodoni_Moda: F;
}
declare module "cloudflare:workers" {
  export const env: Record<string, unknown>;
  export function waitUntil(p: Promise<unknown>): void;
}
declare module "*.css";
declare module "next/server" {
  export interface NextRequest extends Request {
    nextUrl: URL & { clone(): URL };
    cookies: { get(name: string): { value: string } | undefined };
  }
  export const NextResponse: { redirect(url: URL | string, status?: number): Response; next(): Response };
}
declare module "@mediapipe/tasks-vision" {
  export interface NormalizedLandmark { x: number; y: number; z: number; visibility?: number }
  export const FilesetResolver: { forVisionTasks(basePath: string): Promise<unknown> };
  export class PoseLandmarker {
    static createFromOptions(fileset: unknown, options: Record<string, unknown>): Promise<PoseLandmarker>;
    detectForVideo(video: HTMLVideoElement, timestampMs: number): { landmarks: NormalizedLandmark[][] };
    close(): void;
  }
}
