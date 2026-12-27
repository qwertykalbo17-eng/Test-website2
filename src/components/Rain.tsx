import { useCallback, useEffect, useRef, useState } from "react";
import { useCoin } from "../coin";
import { supabase } from "../supabase";
import { formatValue } from "../utils";
import "./rain.css";

interface State {
  round: number;
  pot: number;
  seconds_left: number;
  joined: boolean;
  players: number;
  last_share: number;
  last_players: number;
}

interface Props {
  loggedIn: boolean;
  onLogin: () => void;
  /** a rain was paid out: reload the coin balance */
  onPaid: () => void;
  onError: (message: string) => void;
}

const JOIN_SECONDS = 120;

export default function Rain({ loggedIn, onLogin, onPaid, onError }: Props) {
  const coin = useCoin();
  const [state, setState] = useState<State | null>(null);
  const [left, setLeft] = useState(0);
  const round = useRef<number | null>(null);
  const paid = useRef(onPaid);
  paid.current = onPaid;

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("rain_state");
    if (error) return console.error("Error loading rain:", error);
    const s = data as State;
    if (round.current !== null && s.round !== round.current) paid.current();
    round.current = s.round;
    setState(s);
    setLeft(s.seconds_left);
  }, []);

  useEffect(() => {
    load();
    const poll = setInterval(() => {
      if (!document.hidden) load();
    }, 5000);
    const tick = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [load, loggedIn]);

  async function join() {
    if (!loggedIn) return onLogin();
    const { error } = await supabase.rpc("rain_join");
    if (error) onError(error.message);
    load();
  }

  if (!state) return null;
  const open = left > 0 && left <= JOIN_SECONDS;
  const wait = open ? left : Math.max(0, left - JOIN_SECONDS);
  const clock = `${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, "0")}`;

  return (
    <div className={`rain ${open ? "is-open" : ""}`}>
      <div className="rain__pot">
        <span>Rain</span>
        <b>
          {coin} {formatValue(state.pot)}
        </b>
      </div>
      <span className="rain__info">
        {open ? `${state.players} joined · ends in ${clock}` : `Opens in ${clock}`}
        {!open && state.last_players > 0 && ` · last rain: ${formatValue(state.last_share)} each to ${state.last_players}`}
      </span>
      <button className="btn btn--primary btn--sm" disabled={!open || state.joined} onClick={join}>
        {state.joined ? "Joined" : "Join rain"}
      </button>
    </div>
  );
}
