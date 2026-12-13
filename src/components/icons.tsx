import type { SVGProps } from "react";

const base = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;
type P = SVGProps<SVGSVGElement>;

export const SearchIcon = (p: P) => (<svg {...base} aria-hidden="true" {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>);
export const HeartIcon = (p: P) => (<svg {...base} aria-hidden="true" {...p}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>);
export const UserIcon = (p: P) => (<svg {...base} aria-hidden="true" {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>);
export const MenuIcon = (p: P) => (<svg {...base} aria-hidden="true" {...p}><path d="M4 7h16M4 12h16M4 17h16" /></svg>);
export const CloseIcon = (p: P) => (<svg {...base} aria-hidden="true" {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>);
export const CameraIcon = (p: P) => (<svg {...base} aria-hidden="true" {...p}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>);
export const UploadIcon = (p: P) => (<svg {...base} aria-hidden="true" {...p}><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></svg>);
export const TapeIcon = (p: P) => (<svg {...base} aria-hidden="true" {...p}><circle cx="9" cy="12" r="6" /><circle cx="9" cy="12" r="1.5" /><path d="M15 12h6v4h-6M17 12v2M19 12v2" /></svg>);
export const SparkIcon = (p: P) => (<svg {...base} aria-hidden="true" {...p}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" /></svg>);
export const HangerIcon = (p: P) => (<svg {...base} aria-hidden="true" {...p}><path d="M12 7a2 2 0 1 1 2-2c0 1-2 1.5-2 3v1L3 16h18l-9-7" /></svg>);
export const ExternalIcon = (p: P) => (<svg {...base} aria-hidden="true" {...p}><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" /></svg>);
export const TrashIcon = (p: P) => (<svg {...base} aria-hidden="true" {...p}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>);
export const DownloadIcon = (p: P) => (<svg {...base} aria-hidden="true" {...p}><path d="M12 4v12M7 11l5 5 5-5M4 20h16" /></svg>);
export const ShieldIcon = (p: P) => (<svg {...base} aria-hidden="true" {...p}><path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z" /><path d="m9 12 2 2 4-4" /></svg>);
export const InfoIcon = (p: P) => (<svg {...base} aria-hidden="true" {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>);
