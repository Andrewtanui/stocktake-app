import { useState } from "react";
import { Lock, Search, TriangleAlert } from "lucide-react";
import { useNav } from "../App";
import { useStore } from "../data/store";
import { allLines, closestOutturn, zoneWords } from "../data/repository";
import type { SiteCode } from "../data/types";
import { Code, Notice, PageHead, Pill, Row, Section } from "../ui/kit";

type Match = { outturn: string; batch: string; grade: string };

/**
 * 100% receiver: one new location. Seamless like the monthly count — a search bar at the top finds
 * the outturn now sitting here (blind, across all XBS); tapping it (or an existing lot) opens the
 * blind count. Counts stay editable until the location is submitted; submitting sends it to the
 * supervisor and locks it, exactly like a monthly bay.
 */
export default function ReceiveLocation({ site: code, stack }: { site: SiteCode; stack: string }) {
  const go = useNav();
  const store = useStore();
  const [q, setQ] = useState("");

  const here = store.counts.filter((c) => c.role === "receive" && c.by === store.me && c.site === code && c.stack === stack);
  const bags = here.reduce((a, c) => a + c.bags, 0);
  const st = store.stackState(code, stack);
  const locked = st?.state === "submitted" || st?.state === "approved";
  const rejected = st?.state === "rejected";

  // Blind search across all of XBS — distinct outturns, quantities never shown.
  const t = q.trim().toUpperCase().replace(/\s+/g, "");
  const byOutturn = new Map<string, Match>();
  if (t.length >= 2) {
    for (const l of allLines()) {
      if (!(l.o.includes(t) || (l.i ?? "").toUpperCase().includes(t))) continue;
      if (!byOutturn.has(l.o)) byOutturn.set(l.o, { outturn: l.o, batch: l.b, grade: l.i ?? "" });
    }
  }
  const matches = [...byOutturn.values()].slice(0, 8);
  const searching = t.length >= 2;
  const nothing = t.length >= 5 && !byOutturn.has(t) && !matches.length;
  const suggestion = nothing ? closestOutturn(t, [...new Set(allLines().map((l) => l.o))]) : null;

  const receivedOf = (outturn: string) => store.counts.find((c) => c.role === "receive" && c.by === store.me && c.outturn === outturn);
  const open = (outturn: string, batch: string) => go({ tab: "count", view: "receive", site: code, stack, outturn, batch });
  const submit = () => {
    store.submitStack(code, stack, "");
    go({ tab: "count", view: "home" });
  };

  return (
    <div className="page">
      <PageHead back={{ label: "Receiving", onClick: () => go({ tab: "count", view: "home" }) }} title={stack} code sub={zoneWords(stack)} />

      {locked && (
        <Notice tone="info" icon={<Lock size={18} />} title="Submitted — locked">
          This location is with the supervisor. Ask them to send it back if it needs changing.
        </Notice>
      )}
      {rejected && (
        <Notice tone="crit" icon={<TriangleAlert size={18} />} title="Sent back">
          {st?.comment || "Your supervisor asked you to check this location."}
        </Notice>
      )}

      {!locked && (
        <div className="searchbar searchbar-lg">
          <Search size={20} aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the outturn on the bag tag" aria-label="Outturn" autoComplete="off" spellCheck={false} />
        </div>
      )}

      {!locked && suggestion && (
        <Notice tone="warn" icon={<Search size={18} />} title={<>Did you mean <Code>{suggestion}</Code>?</>}>
          It differs by a character or two. Check the tag.
        </Notice>
      )}

      {!locked && searching && (
        <Section title="Add an outturn">
          {matches.map((m) => {
            const got = receivedOf(m.outturn);
            return (
              <Row
                key={m.outturn}
                title={<Code>{m.outturn}</Code>}
                sub={m.grade || undefined}
                trail={got ? <Pill tone={got.stack === stack ? "info" : "warn"}>{got.stack === stack ? "Here" : `At ${got.stack}`}</Pill> : undefined}
                onClick={() => open(m.outturn, m.batch)}
              />
            );
          })}
          {!matches.length && <p className="empty">No outturn matches “{t}” in XBS. Check the tag, or report it.</p>}
        </Section>
      )}

      <Section title={here.length ? `Lots here · ${here.length} · ${bags} bags` : "Lots here"}>
        {here.map((c) => (
          <Row
            key={c.id}
            title={<Code>{c.outturn}</Code>}
            sub={c.grade || undefined}
            trail={<span className="muted">{c.bags} bags</span>}
            onClick={locked ? undefined : () => open(c.outturn, c.batch)}
          />
        ))}
        {!here.length && <p className="empty">No lots here yet. Search the outturn above to add it.</p>}
      </Section>

      {here.length > 0 && !locked && (
        <button className="btn btn-primary btn-lg btn-block" onClick={submit}>
          Submit this location
        </button>
      )}
      {here.length > 0 && !locked && <p className="footnote">You can keep editing lots until you submit. After that the supervisor reviews it.</p>}
    </div>
  );
}
