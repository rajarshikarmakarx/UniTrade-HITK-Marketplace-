export function BrandMark({ size = 28 }: { size?: number }) {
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
        <circle cx="18" cy="18" r="16" fill="#F4E6E7" />
        <path
          d="M11.5 18C11.5 14.41 14.41 11.5 18 11.5C20.38 11.5 22.46 12.78 23.59 14.69"
          stroke="#7A1C24"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M24.5 18C24.5 21.59 21.59 24.5 18 24.5C15.62 24.5 13.54 23.22 12.41 21.31"
          stroke="#7A1C24"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M21.8 14.8H24.6V12"
          stroke="#7A1C24"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14.2 21.2H11.4V24"
          stroke="#7A1C24"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="text-[20px] font-extrabold tracking-tight text-brand">
        UniTrade
      </span>
    </span>
  );
}
