import { useEffect, useRef } from "react";
import { img } from "../utils";

/**
 * The coin flip animation (same motion as the old video): the coin starts tiny, grows toward you while it
 * spins, comes back to its normal size and lands on the result face.
 * `p` goes from 0 to 1. Used by the coinflip game and by the wheel's Coinflip bonus.
 */
const FLIPS = 5; // full turns before landing
const PEAK = 1.5; // biggest the coin gets (1 = normal size)
const START = 0.12; // size at the very start

const easeOut = (t: number) => 1 - Math.pow(1 - t, 2.4);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function landAngle(result: "Heads" | "Tails") {
  return 360 * FLIPS + (result === "Tails" ? 180 : 0);
}

export function flipTransform(p: number, result: "Heads" | "Tails", peak = PEAK): string {
  const t = Math.min(1, Math.max(0, p));
  const scale = t < 0.5 ? START + (peak - START) * easeOut(t / 0.5) : peak - (peak - 1) * easeInOut((t - 0.5) / 0.5);
  const angle = landAngle(result) * (1 - Math.pow(1 - t, 2.2));
  return `perspective(900px) scale(${scale.toFixed(4)}) rotateY(${angle.toFixed(2)}deg)`;
}

interface Props {
  result: "Heads" | "Tails";
  /** how long the flip lasts */
  durationMs?: number;
  /** coin size in px */
  size?: number;
  /** already landed (opened late): show the result straight away */
  instant?: boolean;
  onDone?: () => void;
}

export default function CoinFlip({ result, durationMs = 2700, size = 220, instant = false, onDone }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (instant) {
      el.style.transform = flipTransform(1, result);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / durationMs);
      el.style.transform = flipTransform(p, result);
      if (p < 1) raf = requestAnimationFrame(tick);
      else doneRef.current?.();
    };
    el.style.transform = flipTransform(0, result);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [result, durationMs, instant]);

  const face = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", backfaceVisibility: "hidden" } as const;
  return (
    <div style={{ width: size, height: size, margin: "0 auto" }}>
      <div ref={ref} style={{ position: "relative", width: "100%", height: "100%", transformStyle: "preserve-3d", willChange: "transform" }}>
        <img src={img("xmas2026heads.png")} alt="Heads" draggable={false} style={face} />
        <img src={img("xmas2026tails.png")} alt="Tails" draggable={false} style={{ ...face, transform: "rotateY(180deg)" }} />
      </div>
    </div>
  );
}
