"use client";

import { useRef, useState } from "react";
import { forgetAccount, readAccounts, type Account } from "@/lib/accounts";

const SHOWN = 5;

interface Props {
  /** The account whose games are loaded, if any. */
  current?: string;
  onSearch: (username: string) => void;
  action?: string;
  placeholder?: string;
}

/** The username box. Focusing it lists the accounts searched most often. */
export function SearchBar({
  current = "",
  onSearch,
  action = "Get games",
  placeholder = "Chess.com username",
}: Props) {
  const [username, setUsername] = useState(current);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [open, setOpen] = useState(false);
  /** Whether the name in the box is being typed, rather than already searched. */
  const [typing, setTyping] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const typed = typing ? username.trim().toLowerCase() : "";
  const shown = accounts.filter((a) => a.name.toLowerCase().startsWith(typed)).slice(0, SHOWN);

  function show() {
    setAccounts(readAccounts());
    setOpen(true);
  }

  function search(name: string) {
    if (!name) return;
    setUsername(name);
    setTyping(false);
    setOpen(false);
    onSearch(name);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        search(username.trim());
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
      className="relative flex w-full max-w-xl gap-2"
    >
      <input
        ref={input}
        aria-label="Chess.com username"
        placeholder={placeholder}
        value={username}
        onFocus={show}
        onClick={show}
        onChange={(e) => {
          setUsername(e.target.value);
          setTyping(true);
          show();
        }}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        className="min-w-0 flex-1 rounded-lg border border-line bg-panel px-4 py-2.5 placeholder:text-muted"
      />
      <button type="submit" className="rounded-lg bg-accent px-5 py-2.5 font-bold text-accent-ink">
        {action}
      </button>
      {open && shown.length > 0 && (
        <section
          aria-label="Accounts you search most"
          // Keeps focus in the box, so that pressing a name doesn't close the list first.
          onMouseDown={(e) => e.preventDefault()}
          className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-xl border border-line bg-panel text-ink shadow-lg"
        >
          <p className="px-5 pt-3 pb-1 text-xs text-muted">Searched most</p>
          <ul>
            {shown.map(({ name }) => (
              <li key={name} className="flex hover:bg-raised">
                <button
                  type="button"
                  onClick={() => search(name)}
                  className="min-w-0 flex-1 truncate px-5 py-2.5 text-left font-medium -outline-offset-2"
                >
                  {name}
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${name} from this list`}
                  onClick={() => {
                    forgetAccount(name);
                    setAccounts(readAccounts());
                    input.current?.focus();
                  }}
                  className="px-4 py-2.5 text-muted -outline-offset-2 hover:text-ink"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </form>
  );
}
