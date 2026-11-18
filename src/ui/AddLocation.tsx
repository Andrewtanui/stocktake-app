import { useState } from "react";
import { MapPinPlus } from "lucide-react";
import { useNav } from "../App";
import { bayOf, bayWords, layoutHint, locationCode, stackSite } from "../data/repository";
import { Sheet } from "./kit";

/**
 * Count at a valid floor location XBS didn't list — a two-bay span like A-01/02, a between-rows stack
 * like A/B-14, or any bay. We validate against the building's floor plan (locationCode), then open the
 * bay: its checklist is empty, so the counter searches the outturn and counts it as found there. The
 * location already fits the grid, so it's not off-plan — nothing special is needed at reconciliation.
 */
export function AddLocationSheet({ onClose }: { onClose: () => void }) {
  const go = useNav();
  const [input, setInput] = useState("");
  const typed = input.trim();
  const z = typed ? locationCode(typed, 1) : null; // zone 1 is a placeholder — we only need the bay here
  const bay = z ? bayOf(z) : null;

  return (
    <Sheet title="Add a location" onClose={onClose}>
      <p className="hint">
        For a stack XBS doesn’t list here — a span like <strong>A-01/02</strong>, a between-rows stack like <strong>A/B-14</strong>, or any bay. You’ll
        pick the zone and count its lots next.
      </p>
      <label className="field">
        <span className="label">Location</span>
        <input
          className="input"
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="A-01/02, A/B-14 or D5"
          autoComplete="off"
          spellCheck={false}
          style={{ fontFamily: "var(--font-code)", textTransform: "uppercase", letterSpacing: "0.02em" }}
        />
      </label>
      {typed && <p className={bay ? "hint" : "hint hint-warn"}>{bay ? bayWords(bay) : `Not a bay in this layout. Try ${layoutHint()}.`}</p>}
      <button
        className="btn btn-primary btn-lg"
        disabled={!bay}
        onClick={() => {
          onClose();
          go({ tab: "count", view: "bay", site: stackSite(z!), bay: bay! });
        }}
      >
        <MapPinPlus size={18} aria-hidden /> Start counting
      </button>
    </Sheet>
  );
}
