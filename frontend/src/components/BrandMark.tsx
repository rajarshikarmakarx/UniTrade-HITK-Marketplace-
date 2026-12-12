export function BrandMark({
  size = 32,
  variant = 'light',
}: {
  size?: number;
  variant?: 'light' | 'dark';
}) {
  return (
    <span className="inline-flex items-center gap-2.5 shrink-0">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect width="36" height="36" rx="10" fill="#DEF38E" />
        {/* Top arrow pointing right */}
        <path
          d="M11 14H24.5M24.5 14L20.5 10M24.5 14L20.5 18"
          stroke="#202235"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Bottom arrow pointing left */}
        <path
          d="M25 22H11.5M11.5 22L15.5 18M11.5 22L15.5 26"
          stroke="#202235"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={`text-[19px] font-bold tracking-tight ${
          variant === 'dark' ? 'text-white' : 'text-navy'
        }`}
      >
        UniTrade
      </span>
    </span>
  );
}
