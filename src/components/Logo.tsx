/** The knight from src/app/icon.svg. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="4 5 36 36" className={className} fill="currentColor">
      <path d="M22 10c10.500 1 16.500 8 16 29H15c0-9 10-6.500 8-21" />
      <path d="M24 18c.38 2.910-5.550 7.370-8 9-3 2-2.820 4.340-5 4-1.042-.94 1.410-3.040 0-3-1 0 .19 1.230-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.890-1.900 2-3.500c-.73-.994-.5-2-.5-3 1-1 3 2.500 3 2.500h2s.78-1.992 2.500-3c1 0 1 3 1 3" />
      <circle cx="15" cy="15.500" r="1.300" fill="var(--panel)" />
    </svg>
  );
}
