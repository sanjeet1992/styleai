import Link from "next/link";
import { InfoIcon } from "../icons";

export function DemoNotice({ children }: { children?: React.ReactNode }) {
  return (
    <div role="note" className="flex gap-3 rounded-md border border-ink/15 bg-chalk p-4 text-sm text-ink-soft">
      <InfoIcon className="mt-0.5 shrink-0 text-ink" />
      <p>
        {children ?? (
          <>
            You’re looking at demo data: fictional brands, sample prices and illustrated placeholders. Real products, prices and shopping links appear once retailer feeds are connected.{" "}
            <Link href="/affiliate-disclosure" className="underline">
              Learn more
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

export function PageIntro({ title, children, aside }: { title: string; children?: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="page pb-8 pt-10 md:pt-16">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-2xl">
          <h1 className="text-5xl md:text-6xl">{title}</h1>
          {children && <div className="mt-4 max-w-xl text-lg text-ink-soft">{children}</div>}
        </div>
        {aside}
      </div>
    </div>
  );
}
