import { useCallback, useEffect, useState } from "react";
import { useCoin } from "../coin";
import { DEFAULT_ITEM_COLOR, ITEM_COLORS, cbAdminDeleteCase, cbAdminSaveCase, cbListCases, type CbCase } from "../caseBattleApi";
import Pic from "./Pic";
import { formatValue } from "../utils";

interface Props {
  /** a case was saved or deleted: the page reloads its list */
  onChanged: () => void;
  onError: (message: string) => void;
}

interface Row {
  name: string;
  image: string;
  value: string;
  chance: string;
  color: string;
}

interface Draft {
  id: number | null;
  name: string;
  price: string;
  image: string;
  active: boolean;
  sort: string;
  items: Row[];
}

const emptyRow = (): Row => ({ name: "", image: "", value: "", chance: "", color: DEFAULT_ITEM_COLOR });

const emptyDraft = (): Draft => ({
  id: null,
  name: "",
  price: "",
  image: "",
  active: true,
  sort: "0",
  items: [emptyRow(), emptyRow()],
});

const toDraft = (c: CbCase): Draft => ({
  id: c.id,
  name: c.name,
  price: String(c.price),
  image: c.image,
  active: c.active,
  sort: String(c.sort),
  items: c.items.map((i) => ({ name: i.name, image: i.image, value: String(i.value), chance: String(i.chance), color: i.color || DEFAULT_ITEM_COLOR })),
});

/** Admin only: create, edit and delete the cases (name, price, picture, rewards + their % chance). */
export default function CaseAdminPanel({ onChanged, onError }: Props) {
  const coin = useCoin();
  const [open, setOpen] = useState(false);
  const [cases, setCases] = useState<CbCase[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setCases(await cbListCases(true));
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    }
  }, [onError]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const num = (s: string) => {
    const n = Number(s.replace(",", "."));
    return Number.isFinite(n) ? n : NaN;
  };

  // numbers shown under the editor
  const price = draft ? num(draft.price) : 0;
  const rows = draft ? draft.items : [];
  const chanceSum = rows.reduce((s, r) => s + (num(r.chance) > 0 ? num(r.chance) : 0), 0);
  const expected = chanceSum > 0 ? rows.reduce((s, r) => s + ((num(r.chance) > 0 ? num(r.chance) : 0) / chanceSum) * (num(r.value) || 0), 0) : 0;
  const rtp = price > 0 ? (expected / price) * 100 : 0;

  function patchRow(i: number, p: Partial<Row>) {
    setDraft((d) => (d ? { ...d, items: d.items.map((r, k) => (k === i ? { ...r, ...p } : r)) } : d));
  }

  function normalise() {
    if (!draft || chanceSum <= 0) return;
    setDraft({
      ...draft,
      items: draft.items.map((r) => {
        const c = num(r.chance);
        return c > 0 ? { ...r, chance: String(Math.round((c / chanceSum) * 100 * 10000) / 10000) } : r;
      }),
    });
  }

  async function save() {
    if (!draft) return;
    const items = draft.items.filter((r) => r.name.trim() !== "" || r.value !== "" || r.chance !== "");
    for (const [i, r] of items.entries()) {
      if (!r.name.trim()) return onError(`Reward ${i + 1} needs a name`);
      if (!(num(r.value) >= 0)) return onError(`Reward ${i + 1} needs a value (0 or more)`);
      if (!(num(r.chance) > 0)) return onError(`Reward ${i + 1} needs a chance above 0`);
    }
    if (!draft.name.trim()) return onError("Give the case a name");
    if (!(num(draft.price) >= 0)) return onError("The price must be 0 or more");
    if (items.length === 0) return onError("Add at least one reward");

    setBusy(true);
    try {
      await cbAdminSaveCase({
        id: draft.id,
        name: draft.name.trim(),
        price: Math.floor(num(draft.price)),
        image: draft.image.trim(),
        active: draft.active,
        sort: Math.floor(num(draft.sort)) || 0,
        items: items.map((r) => ({
          name: r.name.trim(),
          image: r.image.trim(),
          value: Math.floor(num(r.value)),
          chance: num(r.chance),
          color: r.color,
        })),
      });
      setDraft(null);
      await load();
      onChanged();
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(c: CbCase) {
    if (!window.confirm(`Delete the case "${c.name}"? Battles that are already finished keep their results.`)) return;
    setBusy(true);
    try {
      await cbAdminDeleteCase(c.id);
      await load();
      onChanged();
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel cb-admin">
      <div className="panel__head">
        <h2>🛠 Manage cases</h2>
        <button className="btn btn--ghost btn--sm" onClick={() => setOpen((o) => !o)}>
          {open ? "Hide" : "Show"}
        </button>
      </div>

      {open && !draft && (
        <>
          <div className="cb-admin__list">
            {cases.length === 0 && <p className="muted">No cases yet. Press “New case”.</p>}
            {cases.map((c) => (
              <div key={c.id} className={`cb-admin__row ${c.active ? "" : "is-off"}`}>
                <Pic src={c.image} />
                <div className="cb-admin__info">
                  <b>{c.name}</b>
                  <span className="muted">
                    {coin} {formatValue(c.price)} · {c.items.length} rewards{c.active ? "" : " · hidden"}
                  </span>
                </div>
                <button className="btn btn--ghost btn--sm" onClick={() => setDraft(toDraft(c))}>
                  Edit
                </button>
                <button className="btn btn--ghost btn--sm" disabled={busy} onClick={() => remove(c)}>
                  Delete
                </button>
              </div>
            ))}
          </div>
          <button className="btn btn--primary btn--sm" onClick={() => setDraft(emptyDraft())}>
            + New case
          </button>
        </>
      )}

      {open && draft && (
        <div className="cb-editor">
          <div className="cb-editor__grid">
            <label>
              Name
              <input className="input" value={draft.name} maxLength={40} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </label>
            <label>
              Price ({coin})
              <input
                className="input"
                inputMode="numeric"
                value={draft.price}
                onChange={(e) => setDraft({ ...draft, price: e.target.value.replace(/[^0-9]/g, "") })}
              />
            </label>
            <label className="cb-editor__wide">
              Case image (file name in /public, or a link)
              <span className="cb-editor__img">
                <input
                  className="input"
                  placeholder="starter-case.png"
                  value={draft.image}
                  onChange={(e) => setDraft({ ...draft, image: e.target.value })}
                />
                {draft.image && <Pic src={draft.image} />}
              </span>
            </label>
            <label>
              Order in the list
              <input
                className="input"
                inputMode="numeric"
                value={draft.sort}
                onChange={(e) => setDraft({ ...draft, sort: e.target.value.replace(/[^0-9-]/g, "") })}
              />
            </label>
            <label className="cb-editor__check">
              <input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} />
              Available to players
            </label>
          </div>

          <h3 className="cb-editor__h">Rewards</h3>
          <div className="cb-editor__rows">
            <div className="cb-editor__rowhead">
              <span>Name</span>
              <span>Image</span>
              <span>Reward ({coin})</span>
              <span>Chance %</span>
              <span>Color</span>
              <span />
            </div>
            {draft.items.map((r, i) => (
              <div className="cb-editor__row" key={i}>
                <input className="input" placeholder="Name" value={r.name} maxLength={40} onChange={(e) => patchRow(i, { name: e.target.value })} />
                <span className="cb-editor__img">
                  <input className="input" placeholder="file or link" value={r.image} onChange={(e) => patchRow(i, { image: e.target.value })} />
                  {r.image && <Pic src={r.image} />}
                </span>
                <input
                  className="input"
                  inputMode="numeric"
                  placeholder="0"
                  value={r.value}
                  onChange={(e) => patchRow(i, { value: e.target.value.replace(/[^0-9]/g, "") })}
                />
                <input
                  className="input"
                  inputMode="decimal"
                  placeholder="0"
                  value={r.chance}
                  onChange={(e) => patchRow(i, { chance: e.target.value.replace(/[^0-9.,]/g, "") })}
                />
                <span className="cb-swatches" role="group" aria-label="Background color">
                  {ITEM_COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      className={`cb-swatch ${r.color === c.value ? "is-on" : ""}`}
                      style={{ background: c.value }}
                      onClick={() => patchRow(i, { color: c.value })}
                      title={c.name}
                      aria-label={c.name}
                      aria-pressed={r.color === c.value}
                    />
                  ))}
                </span>
                <button
                  className="btn btn--ghost btn--sm"
                  disabled={draft.items.length <= 1}
                  onClick={() => setDraft({ ...draft, items: draft.items.filter((_, k) => k !== i) })}
                  title="Remove reward"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          <div className="cb-editor__stats">
            <span className={Math.abs(chanceSum - 100) < 0.0001 ? "ok" : "warn"}>Chances add up to {Math.round(chanceSum * 10000) / 10000}%</span>
            <span className={rtp > 100 ? "warn" : ""} title="What players get back on average for every coin they spend">
              Average payout: {price > 0 ? `${rtp.toFixed(1)}% of the price` : "set a price"}
            </span>
            <button className="btn btn--ghost btn--sm" onClick={normalise} disabled={chanceSum <= 0}>
              Make it exactly 100%
            </button>
            <button className="btn btn--ghost btn--sm" onClick={() => setDraft({ ...draft, items: [...draft.items, emptyRow()] })}>
              + Add reward
            </button>
          </div>

          <div className="cb-editor__foot">
            <button className="btn btn--ghost" onClick={() => setDraft(null)} disabled={busy}>
              Cancel
            </button>
            <button className="btn btn--primary" onClick={save} disabled={busy}>
              {busy ? "Saving…" : draft.id ? "Save changes" : "Create case"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
