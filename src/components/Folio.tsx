import type { ReactNode } from "react";

interface FolioProps {
  label: string;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  compact?: boolean;
}

export function Folio({ label, title, children, actions, compact = false }: FolioProps) {
  return (
    <div className={compact ? "folio p-5 sm:px-7 sm:py-5" : "folio p-5 sm:px-8 sm:py-6"}>
      <div className={compact ? "flex flex-col gap-4 md:flex-row md:items-center md:justify-between" : "md:max-w-[61%]"}>
        <div className="min-w-0">
          <p className="eyebrow">{label}</p>
          <h1 className={compact ? "workspace-title my-1.5" : "workspace-title my-2"}>{title}</h1>
          <div className="text-sm">{children}</div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>
      {!compact && (
        <svg viewBox="0 0 300 170" fill="none" aria-hidden="true">
          <circle cx="178" cy="119" r="109" fill="#1e5546"/>
          {[65,83,101,119,137].map(r => <circle key={r} cx="178" cy="119" r={r} stroke="#bdeea5" opacity=".2"/>)}
          <g transform="rotate(-13 128 96)">
            <rect x="81" y="40" width="102" height="138" rx="7" fill="#9dc9b6" stroke="#123f34" strokeWidth="2"/>
          </g>
          <g transform="rotate(10 167 101)">
            <rect x="112" y="27" width="106" height="147" rx="7" fill="#fafaf0" stroke="#123f34" strokeWidth="2"/>
            <circle cx="138" cy="53" r="12" fill="#c8f364"/>
            <path d="M159 50h40m-40 8h24M128 80h30m-30 36h26" stroke="#123f34" strokeWidth="4" strokeLinecap="round"/>
            <path d="M128 90h73m-73 7h60m-60 29h73m-73 7h55m-55 7h65" stroke="#80a895" strokeWidth="3" strokeLinecap="round"/>
          </g>
          <circle cx="220" cy="117" r="30" fill="#d2fa70" stroke="#123f34" strokeWidth="3"/>
          <path d="m206 117 10 10 18-21" stroke="#123f34" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="m249 31 4 13 12 4-12 4-4 13-4-13-12-4 12-4Z" fill="#ffbd91"/>
        </svg>
      )}
    </div>
  );
}
