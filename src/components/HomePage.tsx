import { useCoin, GemIcon } from "../coin";
import { formatValue, valueToCoins } from "../utils";
import { NavIcon, type Page } from "./Navbar";
import "./home.css";

interface Props {
  /** null when nobody is logged in */
  username: string | null;
  coins: number;
  inventoryValue: number;
  profit: number;
  totalWagered: number;
  onNavigate: (page: Page) => void;
  onLogin: () => void;
}

const GAMES: { page: Page; icon: string; title: string; blurb: string; tag: string }[] = [
  { page: "crash", icon: "crash", title: "Crash", blurb: "The rocket climbs and the multiplier grows. Cash out before it crashes.", tag: "Coins" },
  { page: "wheel", icon: "wheel", title: "Wheel", blurb: "Bet on a segment. Boosts, coinflips and bonus rounds can multiply your win.", tag: "Coins" },
  { page: "casebattle", icon: "casebattle", title: "Case Battle", blurb: "Open cases against other players. The best total takes everything.", tag: "Coins" },
  { page: "coinflip", icon: "coinflip", title: "Coinflip", blurb: "Put up your items, heads or tails. The winner takes the pot.", tag: "Items" },
];

const MORE: { page: Page; icon: string; title: string; blurb: string }[] = [
  { page: "market", icon: "market", title: "Marketplace", blurb: "Buy items with coins, or sell yours for coins." },
  { page: "leaderboard", icon: "ranks", title: "Leaderboard", blurb: "See who is on top." },
];

export default function HomePage({ username, coins, inventoryValue, profit, totalWagered, onNavigate, onLogin }: Props) {
  const coin = useCoin();
  const loggedIn = username !== null;

  return (
    <div className="home">
      <section className="home-hero">
        <div className="home-hero__text">
          <span className="home-hero__eyebrow">{loggedIn ? "Welcome back" : "Welcome"}</span>
          <h1>
            {loggedIn ? (
              <>
                Hey, <span>{username}</span>
              </>
            ) : (
              <>
                Welcome to Bloxy<span>Bet</span>
              </>
            )}
          </h1>
          <p className="muted">Pick a game, play with friends and cash out. Everything is in the menu above too.</p>
          <div className="home-hero__actions">
            {loggedIn ? (
              <>
                <button className="btn btn--primary" onClick={() => onNavigate("crash")}>
                  Play Crash
                </button>
                <button className="btn btn--ghost" onClick={() => onNavigate("market")}>
                  Marketplace
                </button>
              </>
            ) : (
              <>
                <button className="btn btn--primary" onClick={onLogin}>
                  Log in / Sign up
                </button>
                <button className="btn btn--ghost" onClick={() => onNavigate("market")}>
                  Browse the marketplace
                </button>
              </>
            )}
          </div>
        </div>

        {loggedIn && (
          <div className="home-stats">
            <div className="home-stat">
              <span>Coins</span>
              <b>
                {coin} {formatValue(coins)}
              </b>
            </div>
            <div className="home-stat">
              <span>Inventory</span>
              <b><GemIcon /> {formatValue(inventoryValue)}</b>
            </div>
            <div className="home-stat">
              <span>Profit</span>
              <b className={profit < 0 ? "is-neg" : profit > 0 ? "is-pos" : ""}>
                {coin} {profit < 0 ? "-" : profit > 0 ? "+" : ""}
                {formatValue(Math.abs(valueToCoins(profit)))}
              </b>
            </div>
            <div className="home-stat">
              <span>Wagered</span>
              <b>{coin} {formatValue(valueToCoins(totalWagered))}</b>
            </div>
          </div>
        )}
      </section>

      <h2 className="home-h">Games</h2>
      <div className="home-games">
        {GAMES.map((g) => (
          <button key={g.page} className="home-game" onClick={() => onNavigate(g.page)}>
            <span className="home-game__icon">
              <NavIcon name={g.icon} size={30} />
            </span>
            <span className="home-game__tag">{g.tag}</span>
            <b className="home-game__title">{g.title}</b>
            <span className="home-game__blurb">{g.blurb}</span>
            <span className="home-game__go">Play →</span>
          </button>
        ))}
      </div>

      <h2 className="home-h">More</h2>
      <div className="home-more">
        {MORE.map((m) => (
          <button key={m.page} className="home-more__item" onClick={() => onNavigate(m.page)}>
            <span className="home-more__icon">
              <NavIcon name={m.icon} size={22} />
            </span>
            <span>
              <b>{m.title}</b>
              <small>{m.blurb}</small>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
