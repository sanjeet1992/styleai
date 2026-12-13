"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="page grid min-h-[60vh] content-center gap-6 py-16">
      <h1 className="text-6xl">Something went wrong on our side.</h1>
      <p className="max-w-md text-lg text-ink-soft">
        The page couldn’t load. Try again, and if it keeps happening, contact us{error.digest ? ` with reference ${error.digest}` : ""}.
      </p>
      <div className="flex gap-3">
        <button type="button" className="btn btn-primary" onClick={reset}>
          Try again
        </button>
        <Link href="/" className="btn btn-ghost">
          Home
        </Link>
      </div>
    </div>
  );
}
