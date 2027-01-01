"use client";

import { useEffect, useState } from "react";
import { fetchAvatar } from "@/lib/chesscom";

interface Props {
  name: string;
  /** Their Chess.com username, when they have one. */
  account?: string;
  className?: string;
}

/** A player's Chess.com picture, or their initial. Give it a new key for another player. */
export function Avatar({ name, account, className = "" }: Props) {
  const [src, setSrc] = useState<string>();

  useEffect(() => {
    if (!account) return;
    let current = true;
    void fetchAvatar(account).then((url) => {
      if (current) setSrc(url);
    });
    return () => {
      current = false;
    };
  }, [account]);

  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-raised font-bold ${className}`}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- a static site has no image optimizer
        <img
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setSrc(undefined)}
          className="size-full object-cover"
        />
      ) : (
        name[0]?.toUpperCase()
      )}
    </span>
  );
}
