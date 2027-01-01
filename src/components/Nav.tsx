import { Avatar } from "./Avatar";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

export type View = "home" | "games" | "report" | "practice";

const ITEMS: { view: View; label: string; icon: string }[] = [
  { view: "home", label: "Home", icon: "M4 11l8-7 8 7v9h-5v-6H9v6H4z" },
  { view: "games", label: "Games", icon: "M4 4h16v16H4zM4 12h16M12 4v16" },
  { view: "report", label: "Report", icon: "M5 20v-9M12 20V4M19 20v-7" },
  {
    view: "practice",
    label: "Practice",
    icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  },
];

interface Props {
  view: View;
  onChange: (view: View) => void;
  /** The connected Chess.com account, if any. */
  account: string | null;
  onAccount: () => void;
}

/** A sidebar on computers; a top bar and a row of tabs at the bottom on phones. */
export function Nav({ view, onChange, account, onAccount }: Props) {
  return (
    <>
      <header className="flex items-center justify-between gap-3 bg-panel px-3 py-2 lg:hidden">
        <p
          className={`flex items-center gap-2 text-lg font-bold tracking-tight ${account ? "shrink-0" : ""}`}
        >
          <Logo className="size-8" />
          Chess Analyzer
        </p>
        <div className="flex min-w-0 items-center gap-2">
          {account && (
            <button
              onClick={onAccount}
              aria-label={`My games: ${account}`}
              className="flex min-w-0 items-center gap-2 text-sm font-semibold"
            >
              <Avatar key={account} name={account} account={account} className="size-8" />
              <span className="truncate">{account}</span>
            </button>
          )}
          <ThemeToggle iconOnly={!!account} />
        </div>
      </header>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] lg:sticky lg:inset-auto lg:top-0 lg:flex lg:h-dvh lg:w-18 lg:shrink-0 lg:flex-col lg:border-t-0 lg:px-2 lg:py-4 xl:w-52 xl:px-3">
        <p className="mb-5 hidden items-center gap-2 px-2 font-bold tracking-tight lg:flex lg:max-xl:justify-center">
          <Logo className="size-8 shrink-0" />
          <span className="whitespace-nowrap max-xl:sr-only">Chess Analyzer</span>
        </p>
        <nav aria-label="Main" className="flex lg:flex-col lg:gap-1">
          {ITEMS.map((item) => {
            const active = item.view === view;
            return (
              <button
                key={item.view}
                onClick={() => onChange(item.view)}
                aria-current={active ? "page" : undefined}
                className={`flex flex-1 flex-col items-center gap-1 pt-2 pb-2.5 text-xs font-semibold -outline-offset-2 lg:flex-none lg:rounded-lg lg:py-2.5 xl:flex-row xl:gap-3 xl:px-3 xl:text-base ${active ? "text-ink lg:bg-raised" : "text-muted hover:text-ink"}`}
              >
                <span
                  className={`rounded-full px-4 py-0.5 lg:p-0 ${active ? "bg-accent text-accent-ink lg:bg-transparent lg:text-mark" : ""}`}
                >
                  <svg
                    aria-hidden
                    viewBox="0 0 24 24"
                    className="size-5.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d={item.icon} />
                  </svg>
                </span>
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto hidden space-y-2 lg:block">
          {account && (
            <button
              onClick={onAccount}
              aria-label={`My games: ${account}`}
              className="flex w-full items-center gap-3 rounded-lg p-2 text-left text-sm font-semibold hover:bg-raised max-xl:justify-center"
            >
              <Avatar key={account} name={account} account={account} className="size-8" />
              <span className="min-w-0 truncate max-xl:hidden">{account}</span>
            </button>
          )}
          <ThemeToggle compact />
        </div>
      </div>
    </>
  );
}
