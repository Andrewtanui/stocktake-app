import { useState } from "react";
import { EyeOff, Lock, PackageCheck, Shuffle, TriangleAlert } from "lucide-react";
import { useNav } from "../App";
import { bags60, kgOf, pocketProblem, pocketWarning, unitsOf, withPocket, type Qty } from "../data/calc";
import { PACK_TYPES, defaultPack, linesForOutturn } from "../data/repository";
import { hasLayout } from "../shared/sections";
import { useStore } from "../data/store";
import type { PackType, SiteCode } from "../data/types";
import { ActionBar, Notice, PageHead, Pill, Segmented, Stepper, n } from "../ui/kit";

/**
 * 100% receiver: count one outturn into the new location (reached from the location screen's search
 * or an existing lot). Blind — no XBS or dispatcher figure. Editable until the location is submitted;
 * once submitted it's read-only until a supervisor sends it back, exactly like a monthly count.
 */
export default function ReceiveLot({ site: code, stack, outturn, batch }: { site: SiteCode; stack: string; outturn: string; batch: string }) {
  const go = useNav();
  const store = useStore();
  const back = () => go({ tab: "count", view: "recvloc", site: code, stack });

  const mine = store.counts.find((c) => c.role === "receive" && c.by === store.me && c.site === code && c.stack === stack && c.outturn === outturn);
  const elsewhere = store.counts.find((c) => c.role === "receive" && c.by === store.me && c.outturn === outturn && !(c.site === code && c.stack === stack));
  const grade = mine?.grade ?? linesForOutturn(outturn)[0]?.i ?? "AA";
  const was = [...new Set(linesForOutturn(outturn).filter((l) => hasLayout(l.wh) && l.z).map((l) => l.z!))];

  const lockState = store.stackState(code, stack)?.state;
  const locked = lockState === "submitted" || lockState === "approved";

  const [qty, setQty] = useState<Qty>(
    mine ? { pack: mine.pack, bags: mine.bags, pocketBags: mine.pocketBags, pocketKg: mine.pocketKg } : { pack: defaultPack(grade), bags: 0, pocketBags: 0, pocketKg: 0 },
  );
  const [touched, setTouched] = useState(!!mine);
  const [okPk, setOkPk] = useState<number | null>(mine ? mine.pocketKg : null);

  const set = (patch: Partial<Qty>) => {
    setQty((x) => ({ ...x, ...patch }));
    setTouched(true);
  };
  const units = unitsOf(qty);
  const kg = kgOf(qty);
  const problem = pocketProblem(qty);
  const warning = pocketWarning(qty);
  const needsConfirm = !!warning && okPk !== qty.pocketKg;
  const canSave = touched && !problem && !needsConfirm && !locked;

  const save = () => {
    store.saveCount({ id: mine?.id, site: code, stack, batch: mine?.batch ?? batch, outturn, grade, category: "Current stock", ...qty });
    back();
  };

  return (
    <div className="page has-actionbar has-summary">
      <PageHead
        back={{ label: stack, onClick: back }}
        title={outturn}
        code
        sub={[grade, was.length ? `XBS: ${was.slice(0, 2).join(", ")}` : "Not located in XBS"].filter(Boolean).join(" · ")}
      />

      {locked ? (
        <Notice tone="info" icon={<Lock size={18} />} title="Submitted — locked">
          {stack} is with the supervisor. Ask them to send it back if this needs to change.
        </Notice>
      ) : (
        <Notice tone="info" icon={<EyeOff size={18} />} title="Blind count">
          Count the bags and pockets in {stack}. You won't see the XBS or dispatcher figure — your count is the one that's used.
        </Notice>
      )}

      {elsewhere && !locked && (
        <Notice tone="warn" icon={<Shuffle size={18} />} title="Already received elsewhere">
          You received this outturn at {elsewhere.stack}. Only add it here if some of its bags are really in this location.
        </Notice>
      )}

      <fieldset className="form-lock" disabled={locked}>
        <section className="card">
          <div className="field">
            <span className="label">Bag size</span>
            <Segmented<PackType["id"]> label="Bag size" value={qty.pack} onChange={(v) => set({ pack: v })} options={PACK_TYPES.map((p) => [p.id, `${p.kg} kg jute`])} />
          </div>
          <Stepper id="bags" label="Full bags" value={qty.bags} onChange={(v) => set({ bags: v })} />
          <Stepper id="pocketKg" size="md" label="Pocket weight (kg)" value={qty.pocketKg} onChange={(v) => set(withPocket(qty, Math.round(v)))} hint="One odd bag, whole kg · 0 if none" />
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
                  <button type="button" className="link" onClick={() => setOkPk(qty.pocketKg)}>
                    Yes, {qty.pocketKg} kg is right
                  </button>
                ) : (
                  "Confirmed."
                )}
              </span>
            </div>
          )}
        </section>
      </fieldset>

      {mine && !locked && <p className="footnote">You received this here at {mine.at}. Confirming again replaces it.</p>}

      <ActionBar
        summary={
          <>
            <span className="sum-figures">
              <strong>{n(units)}</strong> units · <strong>{n(kg, 1)}</strong> kg
              <span className="sum-sub">{n(bags60(kg), 2)} × 60 kg</span>
            </span>
            {locked ? <Pill tone="ok">Submitted</Pill> : touched ? <Pill tone="info">Ready to confirm</Pill> : <Pill>Count the bags</Pill>}
          </>
        }
      >
        <button className="btn btn-primary btn-lg btn-grow" disabled={!canSave} onClick={save}>
          <PackageCheck size={20} aria-hidden /> Confirm into {stack}
        </button>
      </ActionBar>
    </div>
  );
}
  ``