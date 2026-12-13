// Minimal React typings for offline type-checking only (real projects use @types/react).
declare namespace React {
  type ReactNode = any;
  type ReactElement = any;
  type FormEvent<T = Element> = { preventDefault(): void; currentTarget: T; target: EventTarget | null };
  type ChangeEvent<T = Element> = { target: T; currentTarget: T };
  type CSSProperties = Record<string, string | number>;
}
declare namespace JSX {
  type Element = any;
  interface IntrinsicElements {
    [name: string]: any;
  }
  interface IntrinsicAttributes {
    key?: string | number | null;
  }
}
declare module "react" {
  export = React;
  export as namespace React;
}
declare namespace React {
  function useState<T>(init: T | (() => T)): [T, (v: T | ((prev: T) => T)) => void];
  function useState<T = undefined>(): [T | undefined, (v: T | undefined | ((prev: T | undefined) => T | undefined)) => void];
  function useEffect(fn: () => void | (() => void) | Promise<void> | undefined, deps?: unknown[]): void;
  function useRef<T>(init: T): { current: T };
  function useRef<T>(init: T | null): { current: T | null };
  function useMemo<T>(fn: () => T, deps: unknown[]): T;
  function useCallback<T extends (...a: never[]) => unknown>(fn: T, deps: unknown[]): T;
  const Suspense: (props: { children?: ReactNode; fallback?: ReactNode }) => ReactElement;
  type SVGProps<T> = Record<string, unknown> & { className?: string; fill?: string };
}
declare module "react/jsx-runtime" {
  export const jsx: any, jsxs: any, Fragment: any;
}
