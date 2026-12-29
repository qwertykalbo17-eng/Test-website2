import { Fragment, createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useCoin } from "../coin";
import {
  DEFAULT_ITEM_COLOR,
  MODES,
  cbCallBots,
  cbCreate,
  cbGet,
  cbJoin,
  cbListCases,
  cbLobby,
  type CbBattle,
  type CbCase,
  type CbLobby,
  type CbMode,
  type CbItem,
  type CbVariant,
} from "../caseBattleApi";
import { formatValue } from "../utils";
import CaseAdminPanel from "./CaseAdminPanel";
import Pic from "./Pic";
import "./casebattle.css";

interface Props {
  loggedIn: boolean;
  /** the logged-in user's id ("" when nobody is logged in) */
  userId: string;
  coins: number;
  isAdmin: boolean;
  onLogin: () => void;
  /** reload the coin balance */
  onCoinsChanged: () => void;
  /** keep this many coins out of the shown balance (winnings still spinning) */
  onHideCoins: (amount: number) => void;
  onError: (message: string) => void;
}

/* ---------- reel geometry (the reel spins from the bottom up) ---------- */

const TILE = 90; // px, one reward tile
const VIEW = 3; // tiles visible
// tiles in one strip. Keep these small: if the reel moves close to one tile per screen frame,
// the eye reads it as spinning the wrong way
const MAX_CASES = 50; // cases in one battle (the cb_create database function must allow it too)
const SHOWN_ROUNDS = 5; // case chips visible above the reels
// three spin types: slow, normal, fast. More tiles in the same time = a faster spin
const STRIP_LENS = [18, 30, 44];
const FAST_STRIP_LENS = [10, 14, 19]; // used while "Fast spin" is on
const LAND = 4; // the winning tile is this far from the END of the strip, because the strip moves UP

const PLAYER_COLORS = ["#ff4d7d", "#3ea6ff", "#ffb020", "#7dff5c"];

const SPIN_MS = 5200;
const HOLD_MS = 1300;
const FAST_SPIN_MS = 1300;
const FAST_HOLD_MS = 450;
// the last part of the spin time: the reel slides the winning tile to the middle of the line
const SETTLE_MS = 450;
const FAST_SETTLE_MS = 200;

interface ReelItem {
  name: string;
  image: string;
  value: number;
  color: string;
  chance: number;
}

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Small seeded random generator: every viewer sees the same filler tiles for the same battle. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted(pool: ReelItem[], rnd: () => number): ReelItem {
  const total = pool.reduce((s, i) => s + i.chance, 0);
  let r = rnd() * total;
  for (const it of pool) {
    r -= it.chance;
    if (r <= 0) return it;
  }
  return pool[pool.length - 1];
}

function buildTiles(seed: string, len: number, pool: ReelItem[], landing: ReelItem | null, prev: ReelItem | null): ReelItem[] {
  const rnd = mulberry32(hashSeed(seed));
  const safe = pool.length ? pool : landing ? [landing] : [{ name: "?", image: "", value: 0, color: DEFAULT_ITEM_COLOR, chance: 1 }];
  const tiles = Array.from({ length: len }, () => pickWeighted(safe, rnd));
  if (landing) tiles[len - 1 - LAND] = landing;
  if (prev) tiles[1] = prev; // the new spin starts on what the last spin landed on: no jump
  return tiles;
}

/* ---------- one vertical reel ---------- */

function Strip({
  tiles,
  landIdx,
  animate,
  ms,
  settle,
  landed,
  nudge,
}: {
  tiles: ReelItem[];
  landIdx: number | null;
  animate: boolean;
  ms: number;
  settle: number;
  landed: boolean;
  nudge: number;
}) {
  const coin = useCoin();
  const ref = useRef<HTMLDivElement>(null);
  const V = TILE * VIEW;
  const restIdx = landIdx ?? Math.floor(tiles.length / 2);
  const ty0 = V / 2 - 1.5 * TILE; // one tile is left above, so there is no empty gap
  const center = V / 2 - (restIdx + 0.5) * TILE; // the tile exactly in the middle of the line
  const stop = center + (landIdx != null ? nudge * TILE : 0); // where the spin first comes to rest

  // decided once, when the strip appears
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.transition = "none";
    if (!animate || landIdx == null) {
      el.style.transform = `translateY(${center}px)`;
      return;
    }
    el.style.transform = `translateY(${ty0}px)`;
    void el.offsetHeight;

    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let under: Element | undefined;
    let began = 0;
    // enlarge whichever tile is under the line while the reel moves
    const follow = (now: number) => {
      const y = new DOMMatrix(getComputedStyle(el).transform).m42;
      const next = el.children[Math.floor((V / 2 - y) / TILE)];
      if (next !== under) {
        under?.classList.remove("is-center");
        next?.classList.add("is-center");
        under = next;
      }
      if (now - began < ms + 100) frame = requestAnimationFrame(follow);
      else under?.classList.remove("is-center"); // done: "is-landed" marks the winner from here
    };

    frame = requestAnimationFrame((now) => {
      began = now;
      el.style.transition = `transform ${ms - settle}ms cubic-bezier(0.25, 0.5, 0.35, 1)`;
      el.style.transform = `translateY(${stop}px)`;
      timer = setTimeout(() => {
        el.style.transition = `transform ${settle}ms ease-in-out`;
        el.style.transform = `translateY(${center}px)`;
      }, ms - settle);
      frame = requestAnimationFrame(follow);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="cb-strip" ref={ref}>
      {tiles.map((t, i) => (
        <div
          key={i}
          className={`cb-tile ${landed && i === landIdx ? "is-landed" : ""}`}
          style={{ height: TILE, "--tb": t.color } as CSSProperties}
        >
          <Pic src={t.image} fallback="◆" />
          <div className="cb-tile__info">
            <span className="cb-tile__name">{t.name}</span>
            <b className="cb-tile__val">
              {coin} {formatValue(t.value)}
            </b>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- helpers ---------- */

/** A coin amount that counts up or down when it changes. */
function CountingValue({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (from === value) return;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - start) / 1200));
      current.current = Math.round(from + (value - from) * (1 - (1 - k) ** 3));
      setShown(current.current);
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{formatValue(shown)}</>;
}

function useCases() {
  const [cases, setCases] = useState<CbCase[]>([]);
  const [loaded, setLoaded] = useState(false);
  const reload = useCallback(async () => {
    try {
      setCases(await cbListCases(false));
    } catch (e) {
      console.error("Error loading cases:", e);
    } finally {
      setLoaded(true);
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  return { cases, loaded, reload };
}

function itemPool(bc: CbBattle["cases"][number], cases: CbCase[], pulls: CbBattle["pulls"]): ReelItem[] {
  const c = cases.find((x) => x.id === bc.case_id);
  if (c && c.items.length) {
    return c.items.map((i) => ({ name: i.name, image: i.image, value: i.value, chance: i.chance, color: i.color || DEFAULT_ITEM_COLOR }));
  }
  // the case was deleted: use what was pulled in that round as filler
  const seen = new Map<string, ReelItem>();
  for (const p of pulls.filter((x) => x.round === bc.round)) {
    if (!seen.has(p.name)) seen.set(p.name, { name: p.name, image: p.image, value: p.value, chance: 1, color: DEFAULT_ITEM_COLOR });
  }
  return [...seen.values()];
}

function modeSeats(mode: CbMode) {
  return MODES.find((m) => m.id === mode)?.seats ?? 2;
}

function teamOf(mode: CbMode, slot: number) {
  return mode === "2v2" ? Math.floor(slot / 2) : slot;
}

function Chips({ battle }: { battle: CbBattle }) {
  return (
    <>
      <span className="cb-chip">{battle.mode}</span>
      <span className={`cb-chip ${battle.variant === "crazy" ? "cb-chip--crazy" : "cb-chip--normal"}`}>
        {battle.variant === "crazy" ? "CRAZY" : "NORMAL"}
      </span>
    </>
  );
}

/** The 3 most expensive boxes of a battle, then "+N" for the rest. */
function CaseThumbs({ battle }: { battle: CbBattle }) {
  const { show } = useContext(CaseInfoCtx);
  const top = [...battle.cases].sort((a, b) => b.price - a.price).slice(0, 3);
  const extra = battle.cases.length - top.length;
  return (
    <div className="cb-boxes">
      {top.map((c) => (
        <span className="cb-box" key={c.round} title={c.name} {...infoHandlers(show, c.case_id)}>
          <Pic src={c.image} />
        </span>
      ))}
      {extra > 0 && <b className="cb-boxes__more">+{extra}</b>}
    </div>
  );
}

/* ---------- the room (one battle) ---------- */

function Room({
  battleId,
  userId,
  loggedIn,
  coins,
  cases,
  fast,
  onToggleFast,
  onBack,
  onLogin,
  onCoinsChanged,
  onHideCoins,
  onError,
}: {
  battleId: number;
  userId: string;
  loggedIn: boolean;
  coins: number;
  cases: CbCase[];
  fast: boolean;
  onToggleFast: () => void;
  onBack: () => void;
  onLogin: () => void;
  onCoinsChanged: () => void;
  onHideCoins: (amount: number) => void;
  onError: (m: string) => void;
}) {
  const coin = useCoin();
  const [battle, setBattle] = useState<CbBattle | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(-1); // -1 = not started, r = round r is spinning, R = all rounds shown
  const [landed, setLanded] = useState(0); // rounds whose result is on screen

  const [quick, setQuick] = useState(false); // the speed of the round that is spinning
  const fastRef = useRef(fast);
  fastRef.current = fast;
  const freshRef = useRef<boolean | null>(null); // true when the battle has only just been paid out
  const startedRef = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const statusRef = useRef<string>("waiting");
  const { show: showInfo } = useContext(CaseInfoCtx);
  const coinsCb = useRef(onCoinsChanged);
  coinsCb.current = onCoinsChanged;

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  // a different battle: start from scratch
  useEffect(() => {
    clearTimers();
    setBattle(null);
    setMissing(false);
    setStep(-1);
    setLanded(0);
    freshRef.current = null;
    startedRef.current = false;
    statusRef.current = "waiting";
    return clearTimers;
  }, [battleId]);

  const load = useCallback(async () => {
    try {
      const res = await cbGet(battleId);
      if (!res.battle) {
        setMissing(true);
        return;
      }
      const b = res.battle;
      if (freshRef.current === null) {
        freshRef.current =
          b.status === "waiting" || (b.status === "done" && b.started_at != null && res.now - b.started_at < 4000);
      }
      statusRef.current = b.status;
      setBattle(b);
    } catch (e) {
      console.error("Error loading battle:", e);
    }
  }, [battleId]);

  useEffect(() => {
    load();
    const t = setInterval(() => {
      if (!document.hidden && statusRef.current === "waiting") load();
    }, 1500);
    return () => clearInterval(t);
  }, [load]);

  // play the battle once it is done
  useEffect(() => {
    if (!battle || battle.status !== "done" || startedRef.current) return;
    startedRef.current = true;
    const R = battle.cases.length;
    coinsCb.current(); // the winnings stay hidden until the last round lands
    const play = (r: number) => {
      const isFast = fastRef.current;
      setQuick(isFast);
      setStep(r);
      const spin = isFast ? FAST_SPIN_MS : SPIN_MS;
      const hold = isFast ? FAST_HOLD_MS : HOLD_MS;
      timers.current.push(setTimeout(() => setLanded(r + 1), spin));
      timers.current.push(
        setTimeout(() => {
          if (r + 1 >= R) {
            setStep(R);
            coinsCb.current();
          } else play(r + 1);
        }, spin + hold),
      );
    };
    timers.current.push(setTimeout(() => play(0), 450));
  }, [battle]);

  const myWin = battle?.players.find((p) => p.user_id === userId && userId !== "")?.payout ?? 0;
  const hidden = freshRef.current && battle?.status === "done" && landed < battle.cases.length ? myWin : 0;
  useEffect(() => {
    onHideCoins(hidden);
    return () => onHideCoins(0);
  }, [hidden, onHideCoins]);

  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      await load();
      onCoinsChanged();
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const R = battle?.cases.length ?? 0;
  const seats = battle?.slots ?? 2;
  const done = battle?.status === "done";
  const pulls = battle?.pulls ?? [];

  const pullOf = useCallback(
    (round: number, slot: number) => pulls.find((p) => p.round === round && p.slot === slot) ?? null,
    [pulls],
  );

  // everything a reel needs, per round
  const pools = useMemo(
    () => (battle ? battle.cases.map((bc) => itemPool(bc, cases, pulls)) : []),
    [battle, cases, pulls],
  );

  if (missing) {
    return (
      <section className="panel">
        <p className="muted">This battle is gone.</p>
        <button className="btn btn--ghost" onClick={onBack}>
          Back to battles
        </button>
      </section>
    );
  }
  if (!battle) return <section className="panel muted">Loading battle…</section>;

  const me = battle.players.find((p) => p.user_id === userId && userId !== "");
  const isCreator = battle.creator_id === userId && userId !== "";
  const free = Array.from({ length: seats }, (_, s) => s).filter((s) => !battle.players.some((p) => p.slot === s));
  const curRound = Math.max(0, Math.min(step, R - 1));
  const finished = done && landed >= R;
  // the chip row slides so the case being opened stays in the middle
  const firstShown = Math.max(0, Math.min(curRound - Math.floor(SHOWN_ROUNDS / 2), R - SHOWN_ROUNDS));

  const totalFor = (slot: number) => {
    let t = 0;
    for (let r = 1; r <= Math.min(landed, R); r++) t += pullOf(r, slot)?.value ?? 0;
    return t;
  };

  // reels and player columns share one layout, so they line up
  const columns = { gridTemplateColumns: `repeat(${seats}, minmax(0, 1fr))` };

  return (
    <div className={`cb-room ${battle.variant === "crazy" ? "is-crazy" : ""}`}>
      <div className="cb-room__top">
        <button className="btn btn--ghost btn--sm" onClick={onBack}>
          ← Battles
        </button>
        <div className="cb-room__title">
          <Chips battle={battle} />
          <span className="cb-room__cost">
            {coin} {formatValue(battle.cost)} each
          </span>
          {finished && <span className="cb-room__pot">Pot {coin} {formatValue(battle.pot)}</span>}
        </div>
        <button className={`btn btn--sm cb-fast ${fast ? "is-on" : ""}`} onClick={onToggleFast} title="Skip the slow spin">
          ⚡ Fast spin {fast ? "ON" : "OFF"}
        </button>
      </div>

      <div className="cb-rounds">
        {battle.cases.slice(firstShown, firstShown + SHOWN_ROUNDS).map((c, k) => {
          const i = firstShown + k;
          return (
            <span
              key={i}
              {...infoHandlers(showInfo, c.case_id)}
              className={`cb-round ${done && step === i ? "is-now" : ""} ${done && landed > i ? "is-done" : ""}`}
              title={c.name}
            >
              <Pic src={c.image} />
              <span>{c.name}</span>
            </span>
          );
        })}
        {R > SHOWN_ROUNDS && (
          <span className="cb-rounds__count">
            {curRound + 1}/{R}
          </span>
        )}
      </div>

      <p className="cb-rule muted">
        {battle.variant === "crazy" ? "Crazy: the LOWEST total wins everything." : "Normal: the HIGHEST total wins everything."}
        {battle.mode === "2v2" ? " Teams add their totals together and split the win." : ""}
      </p>

      <div className="cb-board">
        <div className="cb-stage" style={{ height: TILE * VIEW }}>
          <div className="cb-lanes" style={columns}>
            {Array.from({ length: seats }, (_, slot) => {
              const p = battle.players.find((x) => x.slot === slot);
              const landing = done && p ? pullOf(curRound + 1, slot) : null;
              const prevPull = done && p && curRound > 0 ? pullOf(curRound, slot) : null;
              const pool = pools[curRound] ?? [];
              const toItem = (x: typeof landing): ReelItem | null =>
                x
                  ? {
                      name: x.name,
                      image: x.image,
                      value: x.value,
                      chance: 1,
                      color: pool.find((i) => i.name === x.name)?.color ?? DEFAULT_ITEM_COLOR,
                    }
                  : null;
              const speed = Math.floor(mulberry32(hashSeed(`${battle.id}:s:${curRound}:${slot}`))() * 3);
              const len = (quick ? FAST_STRIP_LENS : STRIP_LENS)[speed];
              const roll = mulberry32(hashSeed(`${battle.id}:n:${curRound}:${slot}`))();
              // about half the spins "edge": the next item almost reaches the line, then the reel slips back.
              // The rest stop a bit short, so the final slide goes upward. The result is the same either way
              const edge = roll < 0.5;
              const nudge = edge ? -(0.4 + roll * 0.14) : (roll - 0.5) * 0.9;
              return (
                <div className="cb-reel" key={slot}>
                  {p ? (
                    <Strip
                      key={`${step < 0 ? "idle" : "play"}:${curRound}:${slot}`}
                      tiles={buildTiles(
                        `${battle.id}:${curRound}:${slot}`,
                        len,
                        pool,
                        step >= 0 ? toItem(landing) : null,
                        step >= 0 ? toItem(prevPull) : null,
                      )}
                      landIdx={step >= 0 && landing ? len - 1 - LAND : null}
                      animate={step >= 0 && step < R}
                      ms={quick ? FAST_SPIN_MS : SPIN_MS}
                      settle={(quick ? FAST_SETTLE_MS : SETTLE_MS) * (edge ? 1.8 : 1)}
                      landed={landed > curRound && step >= 0}
                      nudge={nudge}
                    />
                  ) : (
                    <div className="cb-seat">
                      {battle.status === "waiting" && !me && free.includes(slot) ? (
                        loggedIn ? (
                          <button
                            className="btn btn--primary"
                            disabled={busy || coins < battle.cost}
                            onClick={() => act(() => cbJoin(battle.id, slot))}
                          >
                            Join · {coin} {formatValue(battle.cost)}
                          </button>
                        ) : (
                          <button className="btn btn--primary" onClick={onLogin}>
                            Log in to join
                          </button>
                        )
                      ) : battle.status === "waiting" && isCreator && free.includes(slot) ? (
                        <button className="btn btn--primary" disabled={busy} onClick={() => act(() => cbCallBots(battle.id, slot))}>
                          Call bot
                        </button>
                      ) : (
                        <span className="muted">{battle.status === "waiting" ? "Waiting…" : "—"}</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="cb-line" aria-hidden="true" />
          {/* a badge on the line between opposing sides */}
          {Array.from({ length: seats - 1 }, (_, i) => i + 1)
            .filter((i) => teamOf(battle.mode, i) !== teamOf(battle.mode, i - 1))
            .map((i) => (
              <span className="cb-vs" key={i} style={{ left: `${(i / seats) * 100}%` }} aria-hidden="true">
                <i>{"\u2694\uFE0E"}</i>
              </span>
            ))}
        </div>
      </div>

      <div className="cb-board cb-cols" style={columns}>
        {Array.from({ length: seats }, (_, slot) => {
          const p = battle.players.find((x) => x.slot === slot);
          const team = teamOf(battle.mode, slot);
          const isWinner = finished && battle.winners.includes(team);
          const isLoser = finished && !isWinner;
          const shown = done && p ? Math.min(landed, R) : 0;
          return (
            <div
              key={slot}
              className={`cb-col ${isWinner ? "is-winner" : ""} ${isLoser ? "is-loser" : ""} ${
                p?.user_id && p.user_id === userId ? "is-me" : ""
              }`}
            >
              <div className="cb-player">
                <span className="cb-player__avatar" style={{ borderColor: PLAYER_COLORS[slot % PLAYER_COLORS.length] }}>
                  {p ? p.name.slice(0, 1).toUpperCase() : "?"}
                </span>
                <span className="cb-player__info">
                  <b>{p ? p.name : "Empty seat"}</b>
                  <span>
                    {coin}{" "}
                    {/* at the end the coins move to the winners: they show their share of the pot, losers 0 */}
                    {done ? <CountingValue value={finished && p ? (p.payout ?? 0) : totalFor(slot)} /> : "–"}
                  </span>
                </span>
                <span className="cb-player__tags">
                  {battle.mode === "2v2" && <small>TEAM {team + 1}</small>}
                </span>
              </div>

              {/* newest pull first */}
              {Array.from({ length: shown }, (_, k) => {
                const r = shown - 1 - k;
                const x = pullOf(r + 1, slot);
                if (!x) return null;
                const pool = pools[r] ?? [];
                const item = pool.find((i) => i.name === x.name);
                const total = pool.reduce((sum, i) => sum + i.chance, 0);
                // no percentage when the case was deleted: its real chances are unknown
                const known = item && cases.some((c) => c.id === battle.cases[r].case_id);
                return (
                  <div className="cb-pull" key={r} title={x.name} style={{ "--tb": item?.color ?? DEFAULT_ITEM_COLOR } as CSSProperties}>
                    <Pic src={x.image} fallback="◆" />
                    <span className="cb-pull__info">
                      <b>{x.name}</b>
                      <span>
                        {coin} {formatValue(x.value)}
                      </span>
                    </span>
                    {known && total > 0 && <em>{Math.round((item.chance / total) * 1000) / 10}%</em>}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {battle.status === "waiting" && (
        <div className="cb-actions">
          <span className="muted">
            {battle.players.length}/{seats} players · waiting for others…
          </span>
        </div>
      )}

      {battle.status === "cancelled" && <p className="cb-banner">This battle was cancelled. Everyone got their coins back.</p>}

    </div>
  );
}

/* ---------- create a battle ---------- */

function CreatePanel({
  cases,
  coins,
  busy,
  onCreate,
  onClose,
}: {
  cases: CbCase[];
  coins: number;
  busy: boolean;
  onCreate: (mode: CbMode, variant: CbVariant, ids: number[]) => void;
  onClose: () => void;
}) {
  const coin = useCoin();
  const { show } = useContext(CaseInfoCtx);
  const [mode, setMode] = useState<CbMode>("1v1");
  const [variant, setVariant] = useState<CbVariant>("normal");
  const [picked, setPicked] = useState<number[]>([]);

  const cost = picked.reduce((s, id) => s + (cases.find((c) => c.id === id)?.price ?? 0), 0);
  const add = (id: number) => setPicked((p) => (p.length >= MAX_CASES ? p : [...p, id]));
  const removeAt = (i: number) => setPicked((p) => p.filter((_, k) => k !== i));

  return (
    <div className="cb-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cb-create panel">
        <div className="cb-create__head">
          <h2>Create battle</h2>
          <span className={`cb-wallet ${coins < cost ? "is-short" : ""}`} title="Your balance">
            <small>Balance</small>
            <b>
              {coin} {formatValue(coins)}
            </b>
          </span>
          <button className="btn btn--ghost btn--sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="cb-create__foot">
          <span>
            Cost per player:{" "}
            <b>
              {coin} {formatValue(cost)}
            </b>
          </span>
          <button
            className="btn btn--primary"
            disabled={busy || picked.length === 0 || coins < cost}
            onClick={() => onCreate(mode, variant, picked)}
          >
            {coins < cost ? "Not enough coins" : "Create battle"}
          </button>
        </div>

        <div className="cb-field">
          <label>Mode</label>
          <div className="cb-seg">
            {MODES.map((m) => (
              <button key={m.id} className={mode === m.id ? "is-on" : ""} onClick={() => setMode(m.id)}>
                <b>{m.label}</b>
              </button>
            ))}
          </div>
        </div>

        <div className="cb-field">
          <label>Game type</label>
          <div className="cb-seg">
            <button className={variant === "normal" ? "is-on" : ""} onClick={() => setVariant("normal")}>
              <b>Normal</b>
            </button>
            <button className={`cb-seg--crazy ${variant === "crazy" ? "is-on" : ""}`} onClick={() => setVariant("crazy")}>
              <b>Crazy</b>
            </button>
          </div>
        </div>

        <div className="cb-field">
          <label>Cases</label>
          {cases.length === 0 ? (
            <p className="muted">No cases yet. {`An admin can add them under "Manage cases".`}</p>
          ) : (
            <div className="cb-case-grid">
              {cases.map((c) => (
                <button
                  key={c.id}
                  className="cb-case"
                  onClick={() => add(c.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    show(c.id);
                  }}
                  onDoubleClick={() => {
                    // the two taps also added the case twice: take those back, then show what is inside
                    setPicked((p) => {
                      const out = [...p];
                      for (let n = 0; n < 2; n++) {
                        const at = out.lastIndexOf(c.id);
                        if (at >= 0) out.splice(at, 1);
                      }
                      return out;
                    });
                    show(c.id);
                  }}
                  title="Click to add · right click or double tap to see what is inside"
                >
                  <Pic src={c.image} />
                  <b>{c.name}</b>
                  <span>
                    {coin} {formatValue(c.price)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="cb-field">
          <label>Your battle ({picked.length}/{MAX_CASES})</label>
          <div className="cb-picked">
            {picked.length === 0 && <span className="muted">Nothing picked yet</span>}
            {picked.map((id, i) => {
              const c = cases.find((x) => x.id === id);
              return (
                <button key={i} className="cb-picked__item" onClick={() => removeAt(i)} title="Remove">
                  <Pic src={c?.image} />
                  <span>{c?.name}</span>
                  <em>✕</em>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- lobby ---------- */

function BattleCard({
  b,
  userId,
  loggedIn,
  coins,
  busy,
  onOpen,
  onJoin,
}: {
  b: CbBattle;
  userId: string;
  loggedIn: boolean;
  coins: number;
  busy: boolean;
  onOpen: () => void;
  onJoin: () => void;
}) {
  const coin = useCoin();
  const seats = modeSeats(b.mode);
  const mine = userId !== "" && b.players.some((p) => p.user_id === userId);
  const open = b.status === "waiting";
  return (
    <div className={`cb-row ${b.variant === "crazy" ? "is-crazy" : ""}`}>
      <div className="cb-row__main">
        <span className="cb-row__status">{open ? "Open" : "Ended"}</span>
        <div className="cb-row__value">
          <b>
            {coin} {formatValue(open ? b.cost * seats : b.pot)}
          </b>
          <span>Total Value</span>
        </div>
        <CaseThumbs battle={b} />
        <div className="cb-row__seats">
          {Array.from({ length: seats }, (_, s) => {
            const p = b.players.find((x) => x.slot === s);
            const win = b.status === "done" && b.winners.includes(teamOf(b.mode, s));
            return (
              <Fragment key={s}>
                {s > 0 && teamOf(b.mode, s) !== teamOf(b.mode, s - 1) && <i className="cb-row__vs">{"\u2694\uFE0E"}</i>}
                <span
                  className={`cb-face ${p ? "is-taken" : ""} ${win ? "is-win" : ""}`}
                  style={p ? { borderColor: PLAYER_COLORS[s % PLAYER_COLORS.length] } : undefined}
                  title={p?.name ?? "Open seat"}
                >
                  {p ? p.name.slice(0, 1).toUpperCase() : "+"}
                </span>
              </Fragment>
            );
          })}
        </div>
        <div className="cb-row__actions">
          <button className="btn btn--primary btn--sm" disabled={!open || mine || !loggedIn || busy || coins < b.cost} onClick={onJoin}>
            {open ? <>Join · {coin} {formatValue(b.cost)}</> : "Join battle"}
          </button>
          <button className="btn btn--ghost btn--sm" onClick={onOpen}>
            View battle
          </button>
        </div>
      </div>
      <div className="cb-row__foot">
        <span>{"\u2694\uFE0E"} {b.mode} · {b.variant === "crazy" ? "Crazy" : "Normal"}</span>
        <span>{seats} Players</span>
        <span>{b.cases.length} {b.cases.length === 1 ? "Round" : "Rounds"}</span>
      </div>
    </div>
  );
}

/* ---------- case contents popup (right click on a PC, double tap on a phone) ---------- */

const CaseInfoCtx = createContext<{ show: (caseId: number | null | undefined) => void }>({ show: () => {} });

/** right click on a PC, double tap on a phone: spread on anything that stands for a case */
function infoHandlers(show: (id: number | null | undefined) => void, caseId: number | null | undefined) {
  return {
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      show(caseId);
    },
    onDoubleClick: () => show(caseId),
  };
}

function CaseInfoModal({ c, onClose }: { c: CbCase; onClose: () => void }) {
  const coin = useCoin();
  const total = c.items.reduce((s, i) => s + (i.chance > 0 ? i.chance : 0), 0);
  const rows: CbItem[] = [...c.items].sort((a, b) => b.chance - a.chance);
  return (
    <div className="cb-overlay cb-overlay--top" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cb-info panel">
        <div className="cb-info__head">
          <span className="cb-info__pic">
            <Pic src={c.image} />
          </span>
          <div>
            <h3>{c.name}</h3>
            <span className="muted">
              {coin} {formatValue(c.price)} · {rows.length} reward{rows.length === 1 ? "" : "s"}
            </span>
          </div>
          <button className="btn btn--ghost btn--sm" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="cb-info__list">
          {rows.map((it, i) => {
            const pct = total > 0 ? (it.chance / total) * 100 : 0;
            return (
              <div className="cb-info__row" key={it.id ?? i} style={{ borderLeftColor: it.color || DEFAULT_ITEM_COLOR }}>
                <span className="cb-info__img">
                  <Pic src={it.image} />
                </span>
                <b>{it.name}</b>
                <span className="cb-info__val">
                  {coin} {formatValue(it.value)}
                </span>
                <span className="cb-info__pct">{pct >= 10 ? pct.toFixed(1) : pct >= 1 ? pct.toFixed(2) : pct.toFixed(3)}%</span>
              </div>
            );
          })}
        </div>
        <p className="muted cb-info__hint">Right click (or double tap on a phone) any case to see this.</p>
      </div>
    </div>
  );
}


/* ---------- the page ---------- */

export default function CaseBattlePage({ loggedIn, userId, coins, isAdmin, onLogin, onCoinsChanged, onHideCoins, onError }: Props) {
  const [roomId, setRoomId] = useState<number | null>(null);
  const [lobby, setLobby] = useState<CbLobby | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const { cases, loaded, reload } = useCases();
  const [infoId, setInfoId] = useState<number | null>(null);
  const infoCase = infoId == null ? null : cases.find((c) => c.id === infoId) ?? null;
  const infoCtx = useMemo(() => ({ show: (id: number | null | undefined) => id != null && setInfoId(id) }), []);
  const [fast, setFast] = useState(() => {
    try {
      return localStorage.getItem("cb_fast") === "1";
    } catch {
      return false;
    }
  });

  const toggleFast = () =>
    setFast((f) => {
      const n = !f;
      try {
        localStorage.setItem("cb_fast", n ? "1" : "0");
      } catch {
        /* private window: the choice just is not remembered */
      }
      return n;
    });

  const loadLobby = useCallback(async () => {
    try {
      setLobby(await cbLobby());
    } catch (e) {
      console.error("Error loading battles:", e);
    }
  }, []);

  useEffect(() => {
    if (roomId != null) return;
    loadLobby();
    const t = setInterval(() => {
      if (!document.hidden) loadLobby();
    }, 2500);
    return () => clearInterval(t);
  }, [roomId, loadLobby]);

  async function create(mode: CbMode, variant: CbVariant, ids: number[]) {
    setBusy(true);
    try {
      const id = await cbCreate(mode, variant, ids);
      setCreating(false);
      onCoinsChanged();
      setRoomId(id);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function quickJoin(b: CbBattle) {
    const taken = new Set(b.players.map((p) => p.slot));
    const slot = Array.from({ length: modeSeats(b.mode) }, (_, s) => s).find((s) => !taken.has(s));
    if (slot == null) return;
    setBusy(true);
    try {
      await cbJoin(b.id, slot);
      setRoomId(b.id); // the room reloads the balance
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
      loadLobby();
    } finally {
      setBusy(false);
    }
  }

  if (roomId != null) {
    return (
      <CaseInfoCtx.Provider value={infoCtx}>
      <Room
        battleId={roomId}
        userId={userId}
        loggedIn={loggedIn}
        coins={coins}
        cases={cases}
        fast={fast}
        onToggleFast={toggleFast}
        onBack={() => setRoomId(null)}
        onLogin={onLogin}
        onCoinsChanged={onCoinsChanged}
        onHideCoins={onHideCoins}
        onError={onError}
      />
      {infoCase && <CaseInfoModal c={infoCase} onClose={() => setInfoId(null)} />}
      </CaseInfoCtx.Provider>
    );
  }

  return (
    <CaseInfoCtx.Provider value={infoCtx}>
    <div className="cb-page">
      <div className="hero">
        <div>
          <h1>Case Battles</h1>
          <p className="muted">Open cases against other players. Highest total takes it all (or lowest, in Crazy).</p>
        </div>
        <div className="hero__actions">
          <button className={`btn btn--sm cb-fast ${fast ? "is-on" : ""}`} onClick={toggleFast}>
            ⚡ Fast spin {fast ? "ON" : "OFF"}
          </button>
          <button className="btn btn--primary" onClick={() => (loggedIn ? setCreating(true) : onLogin())}>
            Create battle
          </button>
        </div>
      </div>

      {isAdmin && <CaseAdminPanel onChanged={reload} onError={onError} />}

      <div className="cb-list">
        {!lobby ? (
          <p className="muted">Loading…</p>
        ) : lobby.open.length + lobby.recent.length === 0 ? (
          <p className="muted">
            No battles yet.{" "}
            {loaded && cases.length === 0
              ? isAdmin
                ? "Add your first case under “Manage cases” above."
                : "No cases have been added yet."
              : "Create one!"}
          </p>
        ) : (
          [...lobby.open, ...lobby.recent].map((b) => (
            <BattleCard
              key={b.id}
              b={b}
              userId={userId}
              loggedIn={loggedIn}
              coins={coins}
              busy={busy}
              onOpen={() => setRoomId(b.id)}
              onJoin={() => quickJoin(b)}
            />
          ))
        )}
      </div>

      {creating && (
        <CreatePanel cases={cases} coins={coins} busy={busy} onCreate={create} onClose={() => setCreating(false)} />
      )}
      {infoCase && <CaseInfoModal c={infoCase} onClose={() => setInfoId(null)} />}
    </div>
    </CaseInfoCtx.Provider>
  );
}
