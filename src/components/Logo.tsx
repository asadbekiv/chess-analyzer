/** The brand's gold pawn. app/icon.svg draws the same one. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="1 1.250 34 34"
      className={`text-brand ${className}`}
      fill="currentColor"
    >
      <circle cx="18" cy="8.800" r="6.300" />
      <rect x="10.200" y="13.800" width="15.600" height="3.700" rx="1.850" />
      <path d="M14.300 16.500h7.400c.2 5.700 1.900 9 5.300 12.300H9c3.400-3.300 5.100-6.600 5.300-12.300z" />
      <rect x="6.500" y="28" width="23" height="6" rx="2" />
    </svg>
  );
}

export function BrandName({ className = "" }: { className?: string }) {
  return (
    <span className={`font-extrabold whitespace-nowrap ${className}`}>
      Re<span className="text-brand">Chess</span>
    </span>
  );
}
