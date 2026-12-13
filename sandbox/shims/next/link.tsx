import React from "react";
export default function Link({ href, children, prefetch: _p, ...rest }: { href: string; children?: unknown; prefetch?: boolean; [k: string]: unknown }) {
  return <a href={href} {...rest}>{children as never}</a>;
}
