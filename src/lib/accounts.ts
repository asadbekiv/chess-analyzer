/** Accounts searched in this browser. They never leave it. */
export interface Account {
  name: string;
  searches: number;
  /** When it was last searched, in ms since 1970. */
  last: number;
}

const KEY = "chess-analyzer:v1:accounts";
/** Kept in total, so an account can work its way up to being shown. */
const MAX_KEPT = 50;

const isSame = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Most searched first; the more recent one first when tied. */
export function readAccounts(): Account[] {
  try {
    const accounts = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Account[];
    return accounts.sort((a, b) => b.searches - a.searches || b.last - a.last);
  } catch {
    return [];
  }
}

function save(accounts: Account[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(accounts));
  } catch {
    // Storage is blocked, so nothing is remembered.
  }
}

/** Counts a search for an account that turned out to exist. */
export function rememberAccount(name: string) {
  const accounts = readAccounts();
  const known = accounts.find((a) => isSame(a.name, name));
  const others = accounts
    .filter((a) => a !== known)
    .sort((a, b) => b.last - a.last)
    .slice(0, MAX_KEPT - 1);
  save([{ name, searches: (known?.searches ?? 0) + 1, last: Date.now() }, ...others]);
}

export function forgetAccount(name: string) {
  save(readAccounts().filter((a) => !isSame(a.name, name)));
}
