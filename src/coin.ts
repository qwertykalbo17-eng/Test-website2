import { createContext, createElement, useContext, type ReactNode } from "react";

/**
 * The coin picture used everywhere (balances, bets, game modes, nav). Drawn in code, so it stays sharp at any
 * size and takes the size of the text around it. Flat colours only, so it also works inside hidden panels.
 */
export function CoinIcon({ size = "1.15em" }: { size?: string | number }) {
  return createElement(
    "svg",
    {
      className: "coin-ico",
      viewBox: "0 0 24 24",
      width: size,
      height: size,
      "aria-hidden": true,
      style: { display: "inline-block", flex: "none", verticalAlign: "-0.22em" },
    },
    createElement("circle", { cx: 12, cy: 12, r: 11, fill: "#00f5b4" }),
    createElement("circle", { cx: 12, cy: 12, r: 11, fill: "none", stroke: "#00a67d", strokeWidth: 1.2 }),
    createElement("circle", { cx: 12, cy: 12, r: 8.2, fill: "#00c896", stroke: "#008f6c", strokeWidth: 0.9 }),
    // the "B" of BloxyBet
    createElement("path", {
      d: "M9.4 7v10M9.4 7h3.1a2.55 2.55 0 010 5.1H9.4M9.4 12.1h3.8a2.45 2.45 0 010 4.9H9.4",
      fill: "none",
      stroke: "#053b2c",
      strokeWidth: 2,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    }),
    // a small shine
    createElement("path", { d: "M5.6 9.2A7 7 0 019.6 5.4", fill: "none", stroke: "#ffffff", strokeOpacity: 0.7, strokeWidth: 1.3, strokeLinecap: "round" }),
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
