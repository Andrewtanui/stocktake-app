import { useState } from "react";
import { ChevronDown, EyeOff, Lock, PackageSearch, Shuffle, TriangleAlert, Users } from "lucide-react";
import { useNav } from "../App";
import { bags60, kgOf, pocketProblem, pocketWarning, unitsOf, withPocket, type Qty } from "../data/calc";
import {
  PACK_TYPES,
  REASONS,
  allLines,
  bayOf,
  defaultPack,
  elsewhere,
  expectedLots,
  expectedLotsInBay,
  groupByBatch,
  site,
  type Lot,
} from "../data/repository";
import { hasLayout } from "../shared/sections";
import { useStore } from "../data/store";
import type { PackType, SiteCode, StockCategory, VarianceReason } from "../data/types";
import { ActionBar, Notice, PageHead, Pill, Segmented, Stepper, n } from "../ui/kit";
import { PhotoField } from "../ui/PhotoField";
import type { Photo } from "../data/photo";

// Blind counting: counters never see XBS quantities or whether their count
// matches. If they could, a count of 101 bags could be "corrected" to the 133
// XBS shows to avoid a recount. Only supervisors see differences.

const GRADES = ["AA", "AB", "PB", "C", "E", "TT", "T", "MH", "ML", "UG1", "CLEAN 1", "BULK", "LIGHTS"];

export default function CountLot({
  site: code,
  stack,
  batch,
  recount,
  from,
  zone: propZone,
}: {
  site: SiteCode;
  stack: string;
  batch: string;
  recount?: string;
  /** "find" = opened from "Count an outturn" (save returns there for the next tag); "stack" = opened from the
   * location's own outturn search (save returns to that location); "bay" = opened from a bay's checklist, where
   * `stack` is the bay and the counter sets the zone on this form. Either way there's no next-lot auto-advance. */
  from?: "find" | "stack" | "bay";
  /** Starting zone (stack position) when opened from a bay. */
  zone?: number;
}) {
  const go = useNav();
  const store = useStore();
  const s = site(code);
  const task = recount ? store.recount(recount) : undefined;

  // In a bay the counter sets the zone (stack position) here on the form, not in a pop-up first.
  // `bay` is the row+bay (e.g. "B-07"); `loc` is the full location the count is saved at ("B-07-4").
  // Everything below keys off `loc`.
  const bayMode = from === "bay";
  const bay = bayMode ? stack : bayOf(stack);
  // My existing count of this lot anywhere in the bay — so editing (incl. correcting the zone) updates
  // that one record instead of creating a second, and its zone pre-fills the stepper.
  const bayEntry = bayMode
    ? store.counts.find((c) => c.site === code && c.batch === batch && c.by === store.me && bayOf(c.stack) === bay)
    : undefined;
  const [zone, setZone] = useState<number>(() =>
    bayMode ? (bayEntry ? Number(bayEntry.stack.split("-").pop()) || 1 : propZone ?? 1) : 0,
  );
  const loc = bayMode ? `${bay}-${zone}` : stack;

  // Which lot is this? Expected here, found here but expected elsewhere, or not in XBS at all.
  const here = bayMode ? expectedLotsInBay(bay) : expectedLots(code, loc);
  const expected = here.find((l) => l.batch === batch);
  const isUnknown = batch.startsWith("FOUND:");
  const foundLot: Lot | undefined = expected || isUnknown ? undefined : groupByBatch(allLines().filter((l) => l.b === batch))[0];
  const lot = expected ?? foundLot;
  const isFound = !expected;
  // A found / not-listed lot's outturn is editable before submission — the counter may have mistyped it.
  const [foundOutturn, setFoundOutturn] = useState(isUnknown ? batch.slice(6) : "");
  const outturn = isUnknown ? foundOutturn.trim().toUpperCase().replace(/\s+/g, "") : lot!.head.o;
  const saveBatch = isUnknown ? "FOUND:" + outturn : batch;

  const mine = bayMode ? bayEntry : store.entry(code, loc, batch);
  const theirs = store.entriesAt(code, loc).find((e) => e.batch === batch && e.by !== store.me);
  const countedElsewhere = store.otherCounts(outturn, code, loc);
  const xbsElsewhere = lot ? elsewhere(lot.head).filter((x) => !(x.wh === code && (!hasLayout(code) || x.z === loc))) : [];

  const [grade, setGrade] = useState(mine?.grade ?? lot?.head.i ?? "AA");
  // Bag size: pre-selected from how XBS packs this lot (no warning shown).
  const xbsPackKg = lot && lot.bags ? Math.round((lot.kg - lot.pockets) / lot.bags) : undefined;
  const startPack = PACK_TYPES.find((p) => p.kg === xbsPackKg)?.id ?? defaultPack(lot?.head.i ?? grade);
  const [q, setQ] = useState<Qty>(
    mine && !task
      ? { pack: mine.pack, bags: mine.bags, pocketBags: mine.pocketBags, pocketKg: mine.pocketKg }
      : { pack: startPack, bags: 0, pocketBags: 0, pocketKg: 0 },
  );
  const [touched, setTouched] = useState(!!mine && !task);
  // Stock type isn't shown to counters any more; it's derived (blocked lots count as Processing stock).
  const category: StockCategory = mine?.category ?? (lot?.parts.some((p) => p.t === "B") ? "Processing stock" : "Current stock");
  const [reason, setReason] = useState<VarianceReason | undefined>(mine?.reason ?? (isFound ? "Bags moved here, not yet received in XBS" : undefined));
  const [note, setNote] = useState(mine?.note ?? "");
  const [photo, setPhoto] = useState<Photo | undefined>(task ? undefined : mine?.photo);
  const [more, setMore] = useState(false);
  const [unusual, setUnusual] = useState(!!mine?.reason);

  const set = (patch: Partial<Qty>) => {
    setQ((x) => ({ ...x, ...patch }));
    setTouched(true);
  };
  const units = unitsOf(q);
  const kg = kgOf(q);
  const problem = pocketProblem(q);
  // A pocket over two full bags is saved only once the counter confirms that weight.
  const warning = pocketWarning(q);
  const [okPocketKg, setOkPocketKg] = useState<number | null>(mine && !task ? mine.pocketKg : null);
  const needsConfirm = !!warning && okPocketKg !== q.pocketKg;
  const blind = !!task;
  // A submitted (or approved) count is read-only: it can only change after the supervisor sends the bay
  // back (which reopens it as rejected). A sanctioned recount task is always editable; a sent-back
  // (rejected) stack stays editable so the counter can fix it.
  const lockStack = mine?.stack ?? loc;
  const lockState = store.stackState(code, lockStack)?.state;
  const submittedLock = !task && (lockState === "submitted" || lockState === "approved");
  const canSave = touched && !problem && !needsConfirm && !submittedLock && (!isUnknown || outturn.length >= 4);
  const nextLot = !s.thirdParty && !from
    ? here.find((l) => l.batch !== batch && !store.entriesAt(code, loc).some((e) => e.batch === l.batch))
    : undefined;

  const save = (next?: boolean) => {
    store.saveCount({
      id: mine?.id,
      site: code,
      stack: loc,
      batch: saveBatch,
      outturn,
      grade,
      category,
      ...q,
      reason,
      note: note.trim() || undefined,
      photo,
      found: isFound || undefined,
      recount,
    });
    if (task) go({ tab: "recounts" });
    else if (from === "find") go({ tab: "count", view: "find" });
    else if (from === "stack") go({ tab: "count", view: "stack", site: code, stack: loc });
    else if (from === "bay") go({ tab: "count", view: "bay", site: code, bay });
    else if (next && nextLot) go({ tab: "count", view: "lot", site: code, stack: loc, batch: nextLot.batch });
    else go({ tab: "count", view: "stack", site: code, stack: loc });
  };

  const status = !touched ? <Pill>Not counted yet</Pill> : <Pill tone="info">Ready to save</Pill>;

  return (
    <div className="page has-actionbar has-summary">
      <PageHead
        back={
          task
            ? { label: "Recounts", onClick: () => go({ tab: "recounts" }) }
            : from === "find"
              ? { label: "Outturn", onClick: () => go({ tab: "count", view: "find" }) }
              : from === "bay"
                ? { label: bay, onClick: () => go({ tab: "count", view: "bay", site: code, bay }) }
                : { label: stack, onClick: () => go({ tab: "count", view: "stack", site: code, stack }) }
        }
        title={outturn}
        code
        sub={[from ? `at ${loc}` : undefined, lot?.head.i ?? grade, lot?.head.g].filter(Boolean).join(" · ")}
      />

      {blind && (
        <Notice tone="info" icon={<EyeOff size={18} />} title="Blind recount">
          {task!.why}
        </Notice>
      )}
      {submittedLock && (
        <Notice tone="info" icon={<Lock size={18} />} title="Submitted — locked">
          This {bayMode ? "bay was" : "count was"} already submitted. Ask your supervisor to send it back if it needs to change.
        </Notice>
      )}
      {theirs && !task && (
        <Notice tone="crit" icon={<Users size={18} />} title={`${theirs.by} already counted this lot`}>
          At {theirs.at}. Only count again if they asked you to check.
        </Notice>
      )}
      {!theirs && !task && countedElsewhere.length > 0 && (
        <Notice tone="warn" icon={<Shuffle size={18} />} title="Already counted elsewhere">
          {countedElsewhere.map((c) => `${c.stack} by ${c.by === store.me ? "you" : c.by}`).join(", ")}. Count only the bags here.
        </Notice>
      )}
      {xbsElsewhere.length > 0 && (
        <Notice tone="warn" icon={<Shuffle size={18} />} title="Split lot">
          This outturn is also at {[...new Set(xbsElsewhere.map((x) => `${site(x.wh).short}${hasLayout(x.wh) ? " " + x.z : ""}`))].slice(0, 3).join(", ")}. Count
          only the bags here.
        </Notice>
      )}
      {/* No "not expected here" notice: whether a lot belongs here is worked out in the background
          (saved with found=true) and surfaced to the supervisor at Level 1, never to the blind counter. */}

      {/* When submitted, every input is disabled (not just Save) so the figures can't be touched. */}
      <fieldset className="form-lock" disabled={submittedLock}>
      <section className="card">
        {isUnknown && (
          <label className="field">
            <span className="label">Outturn on the bag tag</span>
            <input
              className="input"
              value={foundOutturn}
              onChange={(e) => {
                setFoundOutturn(e.target.value);
                setTouched(true);
              }}
              placeholder="e.g. 12KN0015"
              autoComplete="off"
              spellCheck={false}
              style={{ fontFamily: "var(--font-code)", textTransform: "uppercase", letterSpacing: "0.02em" }}
            />
          </label>
        )}
        {isUnknown && (
          <label className="field">
            <span className="label">Grade on the bag</span>
            <select className="input" value={grade} onChange={(e) => setGrade(e.target.value)}>
              {GRADES.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
        )}

        {bayMode && (
          <Stepper
            id="zone"
            size="md"
            label="Zone (stack position)"
            value={zone}
            onChange={(v) => setZone(Math.max(1, Math.min(18, Math.round(v))))}
            hint="Where the bags actually are · 1–18"
          />
        )}

        <div className="field" data-tour="lot-bagsize">
          <span className="label">Bag size</span>
          <Segmented<PackType["id"]>
            label="Bag size"
            value={q.pack}
            onChange={(v) => set({ pack: v })}
            options={PACK_TYPES.map((p) => [p.id, `${p.kg} kg jute`])}
          />
        </div>

        <div data-tour="lot-bags">
        <Stepper
          id="bags"
          label="Full bags"
          value={q.bags}
          onChange={(v) => set({ bags: v })}
        />
        </div>

        <div data-tour="lot-pocket">
        <Stepper
          id="pocketKg"
          size="md"
          label="Pocket weight (kg)"
          value={q.pocketKg}
          onChange={(v) => set(withPocket(q, Math.round(v)))}
          hint="One odd bag, whole kg · 0 if none"
        />
        </div>

        {problem && (
          <p className="hint hint-crit" role="alert">
            <TriangleAlert size={15} aria-hidden /> {problem}
          </p>
        )}
        {warning && (
          <div className="hint hint-warn" role="alert">
            <TriangleAlert size={15} aria-hidden />
            <span>
              {warning}{" "}
              {needsConfirm ? (
                <button type="button" className="link" onClick={() => setOkPocketKg(q.pocketKg)}>
                  Yes, {q.pocketKg} kg is right
                </button>
              ) : (
                "Confirmed."
              )}
            </span>
          </div>
        )}
      </section>

      {/* Can't find an expected lot here? A prominent, full-width button right under the count so it's
          seen at once — tapping it lets the counter save the lot as not found (0), instead of skipping it. */}
      {!touched && !isFound && !submittedLock && !s.thirdParty && (
        <button type="button" className="btn btn-outline btn-lg btn-block" onClick={() => setTouched(true)}>
          <PackageSearch size={20} aria-hidden /> I can't find this lot
        </button>
      )}

      {/* Optional on every lot, so it says nothing about whether the count matches. */}
      <section className="section">
        <button type="button" className="disclosure" aria-expanded={unusual} onClick={() => setUnusual((v) => !v)}>
          <span>{reason ? `Unusual: ${reason}` : "Anything unusual about this lot?"}</span>
          <ChevronDown size={18} aria-hidden />
        </button>
        {unusual && (
          <div className="group" role="radiogroup" aria-label="Anything unusual">
            {[undefined, ...REASONS].map((r) => (
              <label key={r ?? "none"} className="row row-radio">
                <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} />
                <span className="row-main">
                  <span className="row-title">{r ?? "Nothing unusual"}</span>
                </span>
              </label>
            ))}
          </div>
        )}
      </section>

      <section className="section">
        <button type="button" className="disclosure" aria-expanded={more} onClick={() => setMore((v) => !v)}>
          <span>Note and photo</span>
          <ChevronDown size={18} aria-hidden />
        </button>
        {more && (
          <div className="card">
            <label className="field">
              <span className="label">Note for the supervisor</span>
              <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Torn bags, re-stacked, tag faded…" />
            </label>
            <PhotoField label="Photo of the tag (optional)" name={`${outturn} ${loc}`} value={photo} saved={!task && mine?.hasPhoto} onChange={setPhoto} />
          </div>
        )}
      </section>
      </fieldset>

      {mine && !task && !submittedLock && <p className="footnote">You saved this at {mine.at}. Saving again replaces it.</p>}

      <ActionBar
        summary={
          <>
            <span className="sum-figures">
              <strong>{n(units)}</strong> units · <strong>{n(kg, 1)}</strong> kg
              <span className="sum-sub">{n(bags60(kg), 2)} × 60 kg</span>
            </span>
            {status}
          </>
        }
      >
        {!task && nextLot && (
          <button className="btn btn-soft btn-lg" disabled={!canSave} onClick={() => save(false)}>
            Save
          </button>
        )}
        <button className="btn btn-primary btn-lg btn-grow" disabled={!canSave} onClick={() => save(true)}>
          {task ? "Save recount" : from === "find" ? "Save & next outturn" : nextLot ? "Save & next lot" : "Save"}
        </button>
      </ActionBar>
    </div>
  );
}
