import { useState } from "react";
import { Lock, PackagePlus, Search } from "lucide-react";
import { useNav } from "../App";
import { unitsOf } from "../data/calc";
import { allLines, bayOf, bayWords, expectedLotsInBay, groupByBatch, linesAt, site } from "../data/repository";
import { useStore } from "../data/store";
import { hasLayout } from "../shared/sections";
import type { Lot } from "../data/repository";
import type { SiteCode } from "../data/types";
import { ActionBar, Code, Notice, PageHead, Pill, Progress, Row, Section, Sheet, StatusIcon, n } from "../ui/kit";

/**
 * A bay (row + bay). It lists the outturns XBS expects anywhere in the bay; the counter picks one and
 * types the real zone (XBS zones are often stale). The count is saved at that zone — Level 2 matches by
 * outturn, so the entered zone is captured as the true position, not treated as a variance.
 *
 * The search box answers the counter's one question at a bag tag — "does this belong here?" — in three
 * sections: In this bay (on the checklist), Not in this bay (XBS has it elsewhere, so it moved — count it
 * here), and Not in XBS (the old "Lot not listed": found stock on manual sites, report-it on locked ones).
 */
export default function BayView({ site: code, bay }: { site: SiteCode; bay: string }) {
  const go = useNav();
  const store = useStore();
  const s = site(code);
  const lots = expectedLotsInBay(bay);

  const mine = store.counts.filter((c) => c.site === code && bayOf(c.stack) === bay);
  const entryFor = (batch: string) => mine.find((c) => c.batch === batch);
  // A lot expected here that turned up somewhere else (another bay, or counted by another counter).
  const elsewhereFor = (batch: string) => store.counts.find((c) => c.batch === batch && !(c.site === code && bayOf(c.stack) === bay));
  const extras = mine.filter((c) => (c.found || c.other) && c.by === store.me);
  const done = lots.filter((l) => entryFor(l.batch) || elsewhereFor(l.batch)).length;
  const left = lots.length - done;
  // An added location (e.g. a span A-01/02) has no XBS lots — the work there is the found counts.
  const hasWork = lots.length > 0 || extras.length > 0;
  const submitCount = lots.length > 0 ? done : extras.length;
  const zoneOf = (loc: string) => loc.split("-").pop();

  // My own stacks only — another counter's count in this bay must not control whether my bay is locked.
  const zones = [...new Set(mine.filter((c) => c.by === store.me).map((c) => c.stack))];
  const locked =
    zones.length > 0 &&
    zones.every((z) => {
      const st = store.stackState(code, z);
      return st?.state === "submitted" || st?.state === "approved";
    });

  // Outturn search. Empty box → the normal checklist; typing (≥2 chars) → the three result sections.
  const [q, setQ] = useState("");
  const t = q.trim().toUpperCase().replace(/\s+/g, "");
  const searching = t.length >= 2;
  const manual = s.manualEntry; // off (third parties): only lots XBS already holds here can be picked.
  const matchQ = (l: Lot) => l.head.o.includes(t) || (l.head.g ?? "").toUpperCase().includes(t);
  const hereBatches = new Set(lots.map((l) => l.batch));
  const hereMatches = searching ? lots.filter(matchQ) : [];
  // Locked sites: only lots XBS already holds here can be picked — but that includes blocked-for-processing
  // (type "B"), which is real XBS stock at the location, not an invented "found" lot.
  const pool = searching ? groupByBatch(manual ? allLines() : linesAt(code).filter((l) => l.t === "W" || l.t === "B")) : [];
  const elsewhereMatches = searching ? pool.filter((l) => matchQ(l) && !hereBatches.has(l.batch)).slice(0, 8) : [];
  const exact = searching && (lots.some((l) => l.head.o === t) || pool.some((l) => l.head.o === t));
  const showFound = searching && t.length >= 5 && !exact;
  const whereOf = (l: Lot) => [...new Set(l.parts.map((p) => site(p.wh).short + (hasLayout(p.wh) ? " " + p.z : "")))].join(", ");
  const countHere = (batch: string) => go({ tab: "count", view: "lot", site: code, stack: bay, batch, from: "bay", zone: 1 });

  const [confirm, setConfirm] = useState(false);
  const [comment, setComment] = useState("");

  const lotRow = (lot: Lot) => {
    const e = entryFor(lot.batch);
    const away = e ? undefined : elsewhereFor(lot.batch);
    return (
      <Row
        key={lot.batch}
        lead={<StatusIcon s={e || away ? "match" : "todo"} />}
        title={
          <>
            <Code>{lot.head.o}</Code> <span className="row-tag">{lot.head.i}</span>
          </>
        }
        sub={
          e
            ? `Counted · zone ${zoneOf(e.stack)}`
            : away
              ? `Counted · ${away.by === store.me ? "you" : away.by} at ${away.stack}`
              : [lot.head.g].filter(Boolean).join(" · ") || "Not counted yet"
        }
        trail={
          e ? (
            <span className="qty">
              <strong>{unitsOf(e)}</strong>
              <span>units</span>
            </span>
          ) : away ? (
            <span className="muted small">counted</span>
          ) : undefined
        }
        onClick={() =>
          go({
            tab: "count",
            view: "lot",
            site: code,
            stack: bay,
            batch: lot.batch,
            from: "bay",
            zone: e ? Number(e.stack.split("-").pop()) || 1 : 1,
          })
        }
      />
    );
  };

  return (
    <div className="page has-actionbar">
      <PageHead back={{ label: "Checklist", onClick: () => go({ tab: "count", view: "home" }) }} title={bay} code sub={bayWords(bay)} />

      <div className="searchbar searchbar-lg">
        <Search size={20} aria-hidden />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search outturn on the bag tag"
          aria-label="Search outturn"
          autoComplete="off"
          spellCheck={false}
        />
      </div>

      {lots.length > 0 && !searching && (
        <div className="progress-line">
          <Progress value={done} max={lots.length} />
          <span>
            {done} of {lots.length} lots
          </span>
        </div>
      )}

      {searching ? (
        <>
          {hereMatches.length > 0 && <Section title="In this bay">{hereMatches.map(lotRow)}</Section>}

          {elsewhereMatches.length > 0 && (
            <Section title="Not in this bay">
              {elsewhereMatches.map((l) => (
                <Row
                  key={"x" + l.batch}
                  lead={<StatusIcon s="todo" />}
                  title={
                    <>
                      <Code>{l.head.o}</Code> <span className="row-tag">{l.head.i}</span>
                    </>
                  }
                  sub={`XBS has it at ${whereOf(l)}`}
                  trail={<Pill tone="warn">Other bay</Pill>}
                  onClick={() => countHere(l.batch)}
                />
              ))}
            </Section>
          )}

          {showFound &&
            (manual ? (
              <Section title={`“${t}” isn’t in XBS`}>
                <Row lead={<StatusIcon s="todo" />} title="Count it as found here" sub="Your supervisor will look it up" onClick={() => countHere("FOUND:" + t)} />
              </Section>
            ) : (
              <Notice tone="neutral" icon={<Lock size={18} />}>
                Only lots XBS holds at {s.short} can be picked. Missing one? Report it.
              </Notice>
            ))}

          {!hereMatches.length && !elsewhereMatches.length && !showFound && <p className="empty">No match for “{t}”. Keep typing the outturn.</p>}
        </>
      ) : (
        <div data-tour="bay-lots">
        <Section title="Lots in this bay">
          {lots.map(lotRow)}
          {extras.map((e) => (
            <Row
              key={e.stack + e.batch}
              lead={<StatusIcon s="match" />}
              title={e.other ? e.category : <Code>{e.outturn}</Code>}
              sub={e.other ? `Found here · zone ${zoneOf(e.stack)}` : `Found here · zone ${zoneOf(e.stack)} · tap to edit`}
              trail={
                <span className="qty">
                  <strong>{unitsOf(e)}</strong>
                  <span>units</span>
                </span>
              }
              onClick={
                e.other
                  ? undefined
                  : () => go({ tab: "count", view: "lot", site: code, stack: bay, batch: e.batch, from: "bay", zone: Number(e.stack.split("-").pop()) || 1 })
              }
            />
          ))}
          {!lots.length && !extras.length && <p className="empty">No lots expected in this bay. Search the outturn to count found stock.</p>}
        </Section>
        </div>
      )}

      {!locked && !searching && (
        <div className="tile-row" data-tour="bay-other" style={{ gridTemplateColumns: "1fr" }}>
          <button className="tile" onClick={() => go({ tab: "count", view: "other", site: code, stack: `${bay}-1` })}>
            <PackagePlus size={20} aria-hidden />
            <span>Sweepings & other</span>
          </button>
        </div>
      )}

      {!locked && (
        <ActionBar>
          <button className="btn btn-primary btn-lg btn-block" disabled={left > 0 || !hasWork} onClick={() => setConfirm(true)}>
            {left > 0 ? `${left} lot${left === 1 ? "" : "s"} left to count` : `Submit bay ${bay}`}
          </button>
        </ActionBar>
      )}

      {confirm && (
        <Sheet title={`Submit bay ${bay}?`} onClose={() => setConfirm(false)}>
          <p className="muted">
            {submitCount} lot{submitCount === 1 ? "" : "s"} go to your supervisor. You can’t change them unless the bay is sent back.
          </p>
          <label className="field">
            <span className="label">Comment for the supervisor (optional)</span>
            <textarea className="input" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
          </label>
          <button
            className="btn btn-primary btn-lg"
            onClick={() => {
              store.submitBay(code, bay, comment);
              setConfirm(false);
              go({ tab: "count", view: "home" });
            }}
          >
            Submit {n(submitCount)} lot{submitCount === 1 ? "" : "s"}
          </button>
        </Sheet>
      )}
    </div>
  );
}
