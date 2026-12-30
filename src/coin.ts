import { createContext, createElement, useContext, type ReactNode } from "react";

/**
 * The coin picture used everywhere (balances, bets, game modes, nav): the same line coin as the old nav icon
 * (a circle with a $ sign). It takes the size of the text around it and is the site green.
 */
export function CoinIcon({ size = "1.15em" }: { size?: string | number }) {
  return createElement(
    "svg",
    {
      className: "coin-ico",
      viewBox: "0 0 24 24",
      width: size,
      height: size,
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.8,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": true,
      style: { display: "inline-block", flex: "none", verticalAlign: "-0.2em", color: "var(--accent, #00f5b4)" },
    },
    createElement("circle", { cx: 12, cy: 12, r: 8.5 }),
    createElement("path", {
      d: "M12 7.5v9M9.5 9.8c.6-.9 1.6-1.3 2.6-1.3 1.4 0 2.4.7 2.4 1.7 0 2.2-5 1.1-5 3.4 0 1 1.1 1.8 2.6 1.8 1.1 0 2.1-.4 2.7-1.3",
    }),
  );
}

/**
 * What every `{coin}` on the site shows. A picture (or, in the Christmas / Halloween themes, an emoji).
 * Use it inside JSX: {coin} 100.  In plain text strings it can't be used, put the JSX around it instead.
 */
export const CoinContext = createContext<ReactNode>(createElement(CoinIcon));

export function useCoin(): ReactNode {
  return useContext(CoinContext);
}

/** The item-value icon (replaces the diamond emoji): a line gem in the site colour, like the coin. */
export function GemIcon({ size = "1.05em" }: { size?: string | number }) {
  return createElement(
    "svg",
    {
      viewBox: "0 0 24 24",
      width: size,
      height: size,
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.8,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": true,
      style: { display: "inline-block", flex: "none", verticalAlign: "-0.18em", color: "var(--accent, #00f5b4)" },
    },
    createElement("path", { d: "M6.5 4h11l4 5.2L12 20.5 2.5 9.2z" }),
    createElement("path", { d: "M2.5 9.2h19M9.2 4 7.6 9.2 12 20.5M14.8 4l1.6 5.2L12 20.5" })
  );
}
