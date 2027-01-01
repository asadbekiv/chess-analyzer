import type { CSSProperties } from "react";

const DARK = "#739552";
const LIGHT = "#ebecd0";

/** Small enough to stay clear of the pieces on a phone. */
const label: CSSProperties = {
  position: "absolute",
  fontSize: "clamp(8px, 2.2vw, 12px)",
  lineHeight: 1,
  fontWeight: 600,
  userSelect: "none",
};

/** Shows the better move. Blue, because green gets lost on the green squares. */
export const ARROW_COLOR = "#1565d8";

/** The same board everywhere, in both themes. */
export const BOARD_COLORS = {
  darkSquareStyle: { backgroundColor: DARK },
  lightSquareStyle: { backgroundColor: LIGHT },
  darkSquareNotationStyle: { color: LIGHT },
  lightSquareNotationStyle: { color: "#557038" },
  alphaNotationStyle: { ...label, bottom: 2, right: 2 },
  numericNotationStyle: { ...label, top: 2, left: 2 },
  boardStyle: { borderRadius: "var(--board-radius)", overflow: "hidden" },
};
