import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Page } from "./Navbar";

export const GAMES: { page: Page; icon: string; label: string; blurb: string }[] = [
  { page: "crash", icon: "🚀", label: "Crash", blurb: "Cash out before it flies off" },
  { page: "wheel", icon: "🎡", label: "Wheel", blurb: "Spin with boosts and Crazy Time" },
  { page: "coinflip", icon: "🪙", label: "Coinflip", blurb: "Heads or tails, 1v1" },
  { page: "casebattle", icon: "📦", label: "Case Battle", blurb: "Open cases against others" },
];

export const GAME_PAGES: Page[] = GAMES.map((g) => g.page);

interface Props {
  page: Page;
  onNavigate: (page: Page) => void;
  /** "top" = the dropdown in the top bar, "tabbar" = the button in the phone bottom bar */
  variant: "top" | "tabbar";
}

/**
 * The game selector. The menu is drawn in document.body with position: fixed, because the nav row
 * scrolls sideways (it would cut an ordinary dropdown off) and the navbar's blur makes fixed children
 * position themselves against the navbar instead of the screen.
 */
export default function GamesMenu({ page, onNavigate, variant }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number }>({ left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const active = GAME_PAGES.includes(page);
  const current = GAMES.find((g) => g.page === page);

  function toggle() {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      if (variant === "top") setPos({ left: Math.max(8, r.left), top: r.bottom + 8 });
      else setPos({ left: Math.max(8, Math.min(r.left - 40, window.innerWidth - 248)), bottom: window.innerHeight - r.top + 8 });
    }
    setOpen((o) => !o);
  }

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const menu =
    open &&
    createPortal(
    <>
      <div className="games-backdrop" onClick={() => setOpen(false)} />
      <div className="games-menu" style={pos} role="menu">
        {GAMES.map((g) => (
          <button
            key={g.page}
            role="menuitem"
            className={`games-menu__item ${page === g.page ? "is-active" : ""}`}
            onClick={() => {
              setOpen(false);
              onNavigate(g.page);
            }}
          >
            <span className="games-menu__icon" aria-hidden="true">
              {g.icon}
            </span>
            <span className="games-menu__text">
              <b>{g.label}</b>
              <small>{g.blurb}</small>
            </span>
          </button>
        ))}
      </div>
    </>,
    document.body,
  );

  if (variant === "tabbar") {
    return (
      <>
        <button ref={btnRef} className={`tabbar__item ${active ? "is-active" : ""}`} onClick={toggle} aria-expanded={open}>
          <span className="tabbar__icon">{current?.icon ?? "🎮"}</span>
          <span>{current?.label ?? "Games"}</span>
        </button>
        {menu}
      </>
    );
  }

  return (
    <>
      <button
        ref={btnRef}
        className={`nav-link nav-link--games ${active ? "is-active" : ""}`}
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Games"
      >
        <span aria-hidden="true">{current?.icon ?? "🎮"}</span> <span className="nav-link__text">{current?.label ?? "Games"}</span>
        <span className="games-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {menu}
    </>
  );
}
