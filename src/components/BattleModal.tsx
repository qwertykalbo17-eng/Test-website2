import { useEffect, useRef, useState } from "react";
import type { Match } from "../types";
import { formatValue, img, otherSide } from "../utils";
import CoinFlip from "./CoinFlip";
import Modal from "./Modal";
import { Avatar, BetColumn } from "./parts";

interface Props {
  /** A finished match. The result is already decided and saved: this only plays the animation. */
  match: Match;
  userId: string;
  onFinish: () => void;
}

const FLIP_MS = 2700; // length of the coin flip animation
const MAX_FLIP_MS = 8000;

export default function BattleModal({ match, userId, onFinish }: Props) {
  const [done, setDone] = useState(false);
  const finished = useRef(false);

  function finishFlip() {
    if (finished.current) return;
    finished.current = true;
    setDone(true);
  }

  // Guarantee the flip ends even if the animation is interrupted.
  useEffect(() => {
    const timer = setTimeout(finishFlip, MAX_FLIP_MS);
    return () => clearTimeout(timer);
  }, []);

  const flip = match.flip ?? "Heads";
  const creatorSide = match.creator_side;
  const joinerSide = otherSide(creatorSide);
  const joinerName = match.joiner_name ?? "Bot";
  const iAmCreator = match.creator_id === userId;
  const won = iAmCreator ? match.winner === "creator" : match.winner === "joiner";

  return (
    <Modal open onClose={onFinish} locked={!done} wide>
      <div className="battle matchview">
        <div className="battle__top">
          <div className="fighter">
            <Avatar name={match.creator_name} />
            <img
              className="fighter__side"
              src={img(creatorSide === "Heads" ? "xmas2026heads.png" : "xmas2026tails.png")}
              alt={creatorSide}
            />
            <div className="fighter__name">{match.creator_name}</div>
          </div>

          <div className="stage">
            <CoinFlip result={flip} size={170} durationMs={FLIP_MS} instant={done} onDone={finishFlip} />
            {!done ? (
              <p className="stage__text">Flipping…</p>
            ) : (
              <>
                <p className="stage__text stage__text--big">{flip}</p>
                {won && match.tax_total > 0 && (
                  <p className="muted" style={{ textAlign: "center", margin: 0 }}>
                    House tax: 💎 {formatValue(match.tax_total)} (
                    {match.tax_items.map((t) => t.name).join(", ")})
                  </p>
                )}
              </>
            )}
          </div>

          <div className="fighter">
            <Avatar name={joinerName} bot={match.is_bot} />
            <img
              className="fighter__side"
              src={img(joinerSide === "Heads" ? "xmas2026heads.png" : "xmas2026tails.png")}
              alt={joinerSide}
            />
            <div className="fighter__name">{joinerName}</div>
          </div>
        </div>

        <div className="battle__hash"># {match.id}</div>

        <div className="battle__cols">
          <BetColumn title={`${match.creator_name}'s bet`} items={match.creator_items} />
          <BetColumn title={`${joinerName}'s bet`} items={match.joiner_items ?? []} />
        </div>

        {done && (
          <div className="battle__footer">
            <button className="btn btn--primary" onClick={onFinish}>
              Continue
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
