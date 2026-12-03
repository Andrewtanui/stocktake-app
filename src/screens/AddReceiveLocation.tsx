import { useState } from "react";
import { MapPin } from "lucide-react";
import { useNav } from "../App";
import { layoutHint, layoutSites, locationCode, site, zoneWords } from "../data/repository";
import type { SiteCode } from "../data/types";
import { Code, PageHead, Segmented, Stepper } from "../ui/kit";

/**
 * 100% receiver: create the new location coffee is being re-stacked into. Warehouse first
 * (Ibero Export / Mill Export), then the bay and zone — validated against that building's floor
 * plan. Opening it goes to the location screen, where the receiver adds and counts its lots.
 */
export default function AddReceiveLocation() {
  const go = useNav();
  const builds = layoutSites();
  const [at, setAt] = useState<SiteCode>(builds[0]?.code ?? "IBR");
  const [where, setWhere] = useState("");
  const [zone, setZone] = useState(1);

  const code = where.trim() ? locationCode(where, zone, at) : null;
  const open = () => {
    if (code) go({ tab: "count", view: "recvloc", site: at, stack: code });
  };

  return (
    <div className="page">
      <PageHead back={{ label: "Receiving", onClick: () => go({ tab: "count", view: "home" }) }} title="Add a location" sub="Where are you placing the coffee?" />

      {builds.length > 1 && (
        <section className="card">
          <div className="field">
            <span className="label">Warehouse</span>
            <Segmented<SiteCode> label="Warehouse" value={at} onChange={setAt} options={builds.map((b) => [b.code, b.short])} />
          </div>
        </section>
      )}

      <section className="card">
        <label className="field">
          <span className="label">Bay</span>
          <input
            className="input code"
            value={where}
            onChange={(e) => setWhere(e.target.value)}
            placeholder={at === "IBM" ? "e.g. D-20, D20 or A/B-22" : "e.g. D-05, D5 or A/B-14"}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <Stepper id="zone" size="md" label="Zone (stack position)" value={zone} onChange={(v) => setZone(Math.max(1, Math.min(18, Math.round(v))))} hint="Where the stack sits · 1–18" />
        {where.trim() && !code && <p className="hint hint-warn">Not a bay in {site(at).short}. Type {layoutHint(at)}, and a zone 1–18.</p>}
        {code && (
          <p className="hint">
            <MapPin size={15} aria-hidden /> {zoneWords(code)} — <Code>{code}</Code>
          </p>
        )}
        <button className="btn btn-primary btn-lg btn-block" disabled={!code} onClick={open}>
          Open this location
        </button>
      </section>
    </div>
  );
}
