"use client";

import { useTheme } from "@/lib/theme";

interface Props {
  /** For the sidebar, which has no room for the words when it's narrow. */
  compact?: boolean;
  /** Never shows the words. */
  iconOnly?: boolean;
}

/** Offers the theme that is not in use. */
export function ThemeToggle({ compact = false, iconOnly = false }: Props) {
  const [theme, setTheme] = useTheme();
  const other = theme === "dark" ? "light" : "dark";
  return (
    <button
      onClick={() => setTheme(other)}
      className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold text-muted hover:text-ink ${compact ? "w-full max-xl:justify-center" : "bg-raised"}`}
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className={iconOnly ? "size-5" : "size-4"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {other === "dark" ? (
          <path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z" />
        ) : (
          <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M2 12h2M20 12h2M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400" />
        )}
      </svg>
      <span className={iconOnly ? "sr-only" : compact ? "max-xl:sr-only" : ""}>
        {other === "dark" ? "Dark mode" : "Light mode"}
      </span>
    </button>
  );
}
