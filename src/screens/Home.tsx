import { useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  Info,
  Map as MapIcon,
  Plus,
  RotateCcw,
  Warehouse,
} from "lucide-react";
import { useNav } from "../App";
import {
  SITES,
  STOCK_TAKE,
  bayOf,
  bayWords,
  expectedLotsInBay,
  layoutAssignments,
  linesAt,
  myAreaWords,
  myRole,
  mySites,
  myStacks,
  site,
  stackSite,
} from "../data/repository";
import type { Site, SiteCode, StackStatus } from "../data/types";
import { useStore } from "../data/store";
import ReceiverHome from "./ReceiverHome";
import { hasLayout } from "../shared/sections";
import { AddLocationSheet } from "../ui/AddLocation";
import { SLOGAN } from "../shared/brand";
import { useWho } from "../PowerProvider";
import { Code, Ring, Row, Section, StatusIcon, n } from "../ui/kit";

const SHOW = 8;

/** By the phone's clock: morning until noon, afternoon until 17:00, then evening. */
const greeting = (h = new Date().getHours()) =>
  h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";

export default function Home() {
  const go = useNav();
  const who = useWho();
  const store = useStore();
  const [all, setAll] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [showOther, setShowOther] = useState(false);
  const [addLoc, setAddLoc] = useState(false);
  const ibero = layoutAssignments().length > 0;
  const tpMine = mySites();

  // Checklist: every bay (row + bay) in my area, with how many of its lots have been counted (never quantities).
  const bayMap = new Map<string, SiteCode>();
  for (const z of myStacks()) if (!bayMap.has(bayOf(z))) bayMap.set(bayOf(z), stackSite(z));
  // Locations the counter added themselves (found stock in a bay XBS didn't list, e.g. a span A-01/02).
  // Only this counter's own counts — otherwise another counter's bays would leak onto this checklist.
  for (const c of store.counts) {
    if (c.by !== store.me) continue;
    const b = bayOf(c.stack);
    if (hasLayout(c.site) && b && !bayMap.has(b)) bayMap.set(b, c.site);
  }
  const mine = [...bayMap.entries()].map(([bay, at]) => {
    const lots = expectedLotsInBay(bay);
    // My own counts in this bay only. Another counter counting a lot in my bay must not add a zone I
    // can't submit (and have no submitted-state for on my device), which would re-open my finished bay.
    const here = store.counts.filter((c) => c.site === at && bayOf(c.stack) === bay && c.by === store.me);
    // A lot counts wherever it was found, so a counter isn't stuck on one that turned up in another's area.
    const counted = lots.filter((l) => store.counts.some((c) => c.batch === l.batch)).length;
    const zones = [...new Set(here.map((c) => c.stack))];
    const subs = zones.map((z) => store.stackState(at, z)?.state);
    // XBS bays: done when every expected lot is counted. Found-only bays (no XBS lots, e.g. an added
    // span): done once their own zones are submitted. Both still require any local zones to be submitted.
    const localDone = zones.length === 0 || subs.every((st) => st === "submitted" || st === "approved");
    const allCounted = lots.length > 0 ? counted === lots.length : here.length > 0;
    const s: StackStatus = subs.includes("rejected")
      ? "variance"
      : allCounted && localDone
        ? "done"
        : counted > 0 || here.length > 0
          ? "active"
          : "todo";
    return { bay, at, s, lots: lots.length, counted, found: here.length };
  });
  const order = { variance: 0, active: 1, todo: 2, done: 3 } as const;
  const open = mine.filter((x) => x.s !== "done").sort((a, b) => order[a.s] - order[b.s]);
  const done = mine.filter((x) => x.s === "done");
  // Progress by outturn (the unit of work): how many of the lots XBS expects in my area have been counted.
  const totalLots = mine.reduce((a, b) => a + b.lots, 0);
  const countedLots = mine.reduce((a, b) => a + b.counted, 0);
  const recounts = store.recountsOpen();
  const tpOther = SITES.filter((s) => s.thirdParty && !tpMine.includes(s.code));
  // 100% (zero-out) count: this counter is on the dispatch or receive crew (a paired, blind double-count).
  const role = myRole();
  // A receiver works location-first (add a location, count the lots in it), not the XBS bay checklist.
  const receiving = role === "receive";

  const siteRow = (s: Site, sub: string) => (
    <Row
      key={s.code}
      lead={
        <span className="avatar-icon">
          <Warehouse size={18} aria-hidden />
        </span>
      }
      title={s.name}
      sub={sub}
      onClick={() => go({ tab: "count", view: "site", site: s.code })}
    />
  );
  const lotsAt = (s: Site) =>
    `${n(linesAt(s.code).filter((l) => l.t === "W").length)} lots`;

  const bayRow = ({ bay, at, s, lots, counted, found }: (typeof mine)[number]) => (
    <Row
      key={bay}
      lead={<StatusIcon s={s} />}
      title={<Code>{bay}</Code>}
      sub={s === "variance" ? <span className="t-crit">Sent back — open it to see why</span> : bayWords(bay)}
      trail={
        <span className="muted">
          {lots === 0 ? `${found} found` : s === "done" ? `${lots} lots` : `${counted} of ${lots} lots`}
        </span>
      }
      onClick={() => go({ tab: "count", view: "bay", site: at, bay })}
    />
  );

  return (
    <div className="page">
      <header className="greeting" data-tour="area">
        <p className="eyebrow">{STOCK_TAKE.countDate}</p>
        <h1 className="title">
          {greeting()}, {who.name.split(" ")[0]}
        </h1>
        <p className="subtitle">{myAreaWords()}</p>
      </header>

      {role && (
        <div className="notice notice-info">
          <span className="notice-icon">
            <Info size={18} aria-hidden />
          </span>
          <span className="notice-body">
            <strong className="notice-title">100% count · You're on the {role === "dispatch" ? "Dispatch" : "Receive"} crew</strong>
            <span className="notice-text">
              {role === "dispatch"
                ? "Count every lot in your area as the bags leave the stack. The receiver counts them again at the other end — you won't see each other's numbers until a supervisor checks them."
                : "Receive each lot the dispatcher sends you (listed below), give it its new location, and count the bags and pockets yourself. You won't see the dispatcher's number — your count is the one that's used."}
            </span>
          </span>
        </div>
      )}

      {store.closedNote() && (
        <div className="notice notice-info">
          <span className="notice-icon">
            <Info size={18} aria-hidden />
          </span>
          <span className="notice-body">
            <strong className="notice-title">Demonstration</strong>
            <span className="notice-text">{store.closedNote()}</span>
          </span>
        </div>
      )}

      {recounts.length > 0 && (
        <button
          className="notice notice-warn notice-btn"
          data-tour="recounts"
          onClick={() => go({ tab: "recounts" })}
        >
          <span className="notice-icon">
            <RotateCcw size={18} aria-hidden />
          </span>
          <span className="notice-body">
            <strong className="notice-title">
              {recounts.length} recount{recounts.length === 1 ? "" : "s"} from
              your supervisor
            </strong>
            <span className="notice-text">Do these first</span>
          </span>
          <ArrowRight size={18} aria-hidden />
        </button>
      )}

      {ibero && receiving && <ReceiverHome />}

      {ibero && !receiving && (
        <section className="hero" aria-labelledby="count-h" data-tour="hero">
          <div className="hero-top">
            <div>
              <h2 id="count-h" className="hero-eyebrow">
                Read the tag
              </h2>
              <div className="hero-title">Count your bays</div>
              <p className="hero-meta">
                Open each bay in your checklist below and count its lots.
              </p>
            </div>
            <Ring value={countedLots} max={totalLots} light />
          </div>
          <p className="hero-facts">
            <span>
              <strong>{countedLots}</strong> of {totalLots} outturns counted · {done.length}/{mine.length} bays done
            </span>
          </p>
        </section>
      )}

      {!ibero && tpMine.length > 0 && (
        <section className="hero" aria-labelledby="count-h" data-tour="hero">
          <div className="hero-top">
            <div>
              <h2 id="count-h" className="hero-eyebrow">
                Your site
              </h2>
              <div className="hero-title">Count at {site(tpMine[0]).short}</div>
              <p className="hero-meta">
                Record each stack with a landmark, then count its lots.
              </p>
            </div>
          </div>
          <button
            className="btn btn-light btn-lg btn-block"
            onClick={() => go({ tab: "count", view: "site", site: tpMine[0] })}
          >
            <Warehouse size={20} aria-hidden />
            Open {site(tpMine[0]).short}
          </button>
        </section>
      )}

      {ibero && !receiving && (
        <div data-tour="checklist">
        <Section
          title={`Checklist · ${open.length} bay${open.length === 1 ? "" : "s"} to finish`}
          action={
            <button
              className="text-btn"
              onClick={() => go({ tab: "count", view: "site", site: layoutAssignments()[0].site })}
            >
              <MapIcon size={16} aria-hidden /> Floor map
            </button>
          }
        >
          {(all ? open : open.slice(0, SHOW)).map(bayRow)}
          {!open.length && (
            <p className="empty">Every bay in your area is submitted.</p>
          )}
          {open.length > SHOW && (
            <button
              type="button"
              className="text-btn center"
              onClick={() => setAll((v) => !v)}
            >
              {all ? "Show fewer" : `Show all ${open.length}`}
            </button>
          )}
          <button type="button" className="text-btn center" data-tour="addloc" onClick={() => setAddLoc(true)}>
            <Plus size={16} aria-hidden /> Add a location
          </button>
        </Section>
        </div>
      )}

      {ibero && !receiving && done.length > 0 && (
        <section className="section">
          <button
            type="button"
            className="disclosure"
            aria-expanded={showDone}
            onClick={() => setShowDone((v) => !v)}
          >
            <span>Submitted · {done.length}</span>
            <ChevronDown size={18} aria-hidden />
          </button>
          {showDone && <div className="group">{done.map(bayRow)}</div>}
        </section>
      )}

      {tpMine.length > 0 && (
        <Section title={ibero ? "Your third-party sites" : "Your sites"}>
          {tpMine.map((c) =>
            siteRow(site(c), `Assigned to you · ${lotsAt(site(c))}`),
          )}
        </Section>
      )}

      {tpOther.length > 0 && (
        <section className="section">
          <button
            type="button"
            className="disclosure"
            aria-expanded={showOther}
            onClick={() => setShowOther((v) => !v)}
          >
            <span>Other sites · {tpOther.length}</span>
            <ChevronDown size={18} aria-hidden />
          </button>
          {showOther && (
            <div className="group">
              {tpOther.map((s) =>
                siteRow(s, `Not assigned to you · ${lotsAt(s)}`),
              )}
            </div>
          )}
        </section>
      )}

      <p className="footnote">
        {store.source === "mock"
          ? `Design preview · expected stock from the ${STOCK_TAKE.snapshot} · counts stay in this tab. Tap “Online” to try offline mode.`
          : `Expected stock from the ${STOCK_TAKE.snapshot} · counts are saved to Dataverse.`}
      </p>
      <p className="slogan">{SLOGAN}</p>

      {addLoc && <AddLocationSheet onClose={() => setAddLoc(false)} />}
    </div>
  );
}
