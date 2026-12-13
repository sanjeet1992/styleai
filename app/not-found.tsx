import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page grid min-h-[60vh] content-center gap-6 py-16">
      <div className="tape max-w-md" aria-hidden="true" />
      <h1 className="text-6xl md:text-7xl">This page doesn’t fit.</h1>
      <p className="max-w-md text-lg text-ink-soft">The link may be old, or the product is no longer listed. Try searching instead.</p>
      <form action="/explore" method="get" role="search" className="flex max-w-md gap-2">
        <label htmlFor="nf-q" className="sr-only">
          Search
        </label>
        <input id="nf-q" name="q" className="input" placeholder="Search the catalogue" />
        <button className="btn btn-primary">Search</button>
      </form>
      <Link href="/" className="underline">
        Go to the home page
      </Link>
    </div>
  );
}
