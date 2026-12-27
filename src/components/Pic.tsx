import { useEffect, useState } from "react";
import { picSrc } from "../caseBattleApi";

/** A picture that shows a fallback symbol instead of a broken-image icon when the file is missing. */
export default function Pic({ src, fallback = "📦", draggable = false }: { src: string | null | undefined; fallback?: string; draggable?: boolean }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  if (!src || bad) return <i className="cb-nopic">{fallback}</i>;
  return <img src={picSrc(src)} alt="" draggable={draggable} onError={() => setBad(true)} />;
}
