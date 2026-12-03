import { MapPin, Plus } from "lucide-react";
import { useNav } from "../App";
import { useStore } from "../data/store";
import { zoneWords } from "../data/repository";
import { Code, Row, Section } from "../ui/kit";

/**
 * 100% (zero-out) receive crew home — location-first, no checklist. The receiver walks the new
 * layout: they add each new location (warehouse + bay) and count the lots they place there. This
 * screen is just the running record of locations received into, plus the "Add a location" action.
 */
export default function ReceiverHome() {
  const go = useNav();
  const store = useStore();

  // My receive counts, grouped into the new locations I've placed coffee in.
  const mine = store.counts.filter((c) => c.role === "receive" && c.by === store.me);
  const byLoc = new Map<string, { site: (typeof mine)[number]["site"]; stack: string; lots: number; bags: number }>();
  for (const c of mine) {
    const k = `${c.site}|${c.stack}`;
    const e = byLoc.get(k) ?? { site: c.site, stack: c.stack, lots: 0, bags: 0 };
    e.lots += 1;
    e.bags += c.bags;
    byLoc.set(k, e);
  }
  const locs = [...byLoc.values()].sort((a, b) => a.stack.localeCompare(b.stack));

  return (
    <>
      <section className="hero" aria-labelledby="recv-h">
        <div className="hero-top">
          <div>
            <h2 id="recv-h" className="hero-eyebrow">
              Receiving
            </h2>
            <div className="hero-title">Record where coffee lands</div>
            <p className="hero-meta">
              Add each new location, then count the lots you place there — your count is the one that's used.
            </p>
          </div>
        </div>
        <p className="hero-facts">
          <span>
            <strong>{locs.length}</strong> location{locs.length === 1 ? "" : "s"} · {mine.length} lot{mine.length === 1 ? "" : "s"} received
          </span>
        </p>
        <button className="btn btn-light btn-lg btn-block" onClick={() => go({ tab: "count", view: "newloc" })}>
          <Plus size={20} aria-hidden /> Add a location
        </button>
      </section>

      <Section title={locs.length ? `Locations you've received into · ${locs.length}` : "Locations you've received into"}>
        {locs.map((l) => (
          <Row
            key={`${l.site}|${l.stack}`}
            lead={
              <span className="avatar-icon">
                <MapPin size={18} aria-hidden />
              </span>
            }
            title={<Code>{l.stack}</Code>}
            sub={zoneWords(l.stack)}
            trail={
              <span className="muted">
                {l.lots} lot{l.lots === 1 ? "" : "s"} · {l.bags} bags
              </span>
            }
            onClick={() => go({ tab: "count", view: "recvloc", site: l.site, stack: l.stack })}
          />
        ))}
        {!locs.length && <p className="empty">No locations yet. Tap “Add a location” to start.</p>}
      </Section>
    </>
  );
}
