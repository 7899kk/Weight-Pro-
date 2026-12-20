'use client';

// Small building blocks for the Edge-style home screen.

export function Ring({
  value, max, size = 92, stroke = 9, color, track = 'rgba(255,255,255,0.09)', children,
}: {
  value: number; max: number; size?: number; stroke?: number; color: string; track?: string; children?: React.ReactNode;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          style={{ transition: 'stroke-dashoffset .6s cubic-bezier(.4,0,.2,1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center" style={{ color }}>
        {children}
      </div>
    </div>
  );
}

export function Tile({
  icon, iconBg, iconColor, title, value, unit, foot, onClick,
}: {
  icon: React.ReactNode; iconBg: string; iconColor: string; title: string; value: string; unit?: string; foot?: string; onClick?: () => void;
}) {
  return (
    <button onClick={onClick} className="edge-card w-full text-left p-4 active:scale-[0.985] transition-transform">
      <div className="flex items-center gap-2">
        <span className="grid h-7 w-7 place-items-center rounded-full" style={{ background: iconBg, color: iconColor }}>
          {icon}
        </span>
        <span className="text-[13px] font-medium text-[#9aa4b6]">{title}</span>
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="text-[26px] font-semibold leading-none tracking-tight text-white tabular-nums">{value}</span>
        {unit && <span className="text-[13px] font-medium text-[#9aa4b6]">{unit}</span>}
      </div>
      {foot && <p className="mt-1 text-[12px] text-[#7b8598]">{foot}</p>}
    </button>
  );
}

export function PlanRow({
  icon, tint, title, sub, right, onClick,
}: {
  icon: React.ReactNode; tint: string; title: string; sub: string; right?: string; onClick: () => void;
}) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:opacity-70 transition-opacity">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px]" style={{ background: tint, color: '#fff' }}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold text-white truncate">{title}</span>
        <span className="block text-[12px] text-[#7b8598] truncate">{sub}</span>
      </span>
      {right ? <span className="shrink-0 text-[12px] font-medium text-[#9aa4b6]">{right}</span> : null}
    </button>
  );
}

export function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}
