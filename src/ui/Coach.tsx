import { useCallback, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { Check, ChevronLeft, X } from "lucide-react";

/** One coached section: a CSS selector for the real element, plus what to say about it. */
export type CoachStep = { sel: string; title: string; body: ReactNode };

const PAD = 8; // breathing room around the highlighted element

/**
 * Spotlight walkthrough: dims the screen except a cut-out around each real section,
 * with a callout explaining it. Steps whose element isn't on screen are skipped,
 * so conditional sections (recounts banner, hero, third-party) never leave a blank hole.
 */
export default function Coach({ steps, onClose }: { steps: CoachStep[]; onClose: () => void }) {
  // Only the steps whose target is actually in the DOM right now.
  const [live] = useState(() => steps.filter((s) => document.querySelector(s.sel)));
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  const step = live[i];
  const last = i >= live.length - 1;

  const measure = useCallback(() => {
    const el = step && (document.querySelector(step.sel) as HTMLElement | null);
    setRect(el ? el.getBoundingClientRect() : null);
  }, [step]);

  // Bring the target into view, then measure (twice, to settle after the scroll).
  useLayoutEffect(() => {
    const el = step && (document.querySelector(step.sel) as HTMLElement | null);
    if (!el) {
      measure();
      return;
    }
    el.scrollIntoView({ block: "center", behavior: "auto" });
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      measure();
      r2 = requestAnimationFrame(measure); // second pass, after the scroll settles
    });
    return () => {
      cancelAnimationFrame(r1);
      if (r2) cancelAnimationFrame(r2);
    };
  }, [i, step, measure]);

  // Keep the spotlight on the element if the viewport changes.
  useEffect(() => {
    const on = () => measure();
    window.addEventListener("resize", on);
    window.addEventListener("scroll", on, true);
    return () => {
      window.removeEventListener("resize", on);
      window.removeEventListener("scroll", on, true);
    };
  }, [measure]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" && !last) setI((n) => n + 1);
      else if (e.key === "ArrowLeft" && i > 0) setI((n) => n - 1);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [i, last, onClose]);

  if (!live.length) return null;

  // Place the callout below the target when there's room, otherwise above.
  const vh = window.innerHeight;
  const below = !rect || rect.bottom < vh * 0.55;
  const spot = rect
    ? { top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }
    : null;

  return (
    <div className="coach" role="dialog" aria-modal="true" aria-label={step?.title}>
      <div className="coach-catch" onClick={() => !last && setI((n) => n + 1)} />
      {spot && <div className="coach-spot" style={spot} />}

      <div
        className={"coach-callout " + (below ? "is-below" : "is-above")}
        style={rect ? (below ? { top: rect.bottom + PAD + 10 } : { bottom: vh - rect.top + PAD + 10 }) : { top: "40%" }}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="coach-skip" onClick={onClose} aria-label="Close tour">
          <X size={16} aria-hidden />
        </button>
        <strong className="coach-title">{step?.title}</strong>
        <p className="coach-body">{step?.body}</p>
        <div className="coach-nav">
          <button className="coach-back" onClick={() => setI((n) => n - 1)} disabled={i === 0}>
            <ChevronLeft size={16} aria-hidden /> Back
          </button>
          <span className="coach-count">
            {i + 1} / {live.length}
          </span>
          {last ? (
            <button className="coach-next" onClick={onClose}>
              Done <Check size={16} aria-hidden />
            </button>
          ) : (
            <button className="coach-next" onClick={() => setI((n) => n + 1)}>
              Next
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** The Home screen, explained section by section. Conditional sections are skipped if absent. */
export const HOME_COACH: CoachStep[] = [
  { sel: '[data-tour="area"]', title: "Your day", body: "Your name and the area you've been given to count today." },
  { sel: '[data-tour="recounts"]', title: "Recounts first", body: "If your supervisor sent any bays back for a recount, they show here — do these before anything else." },
  { sel: '[data-tour="hero"]', title: "Start counting", body: "Open each bay in your checklist and count its lots. The ring shows how far along you are." },
  {
    sel: '[data-tour="checklist"]',
    title: "Your bays",
    body: (
      <>
        Every bay you've been given. The dot shows its status: <strong>grey</strong> not started,{" "}
        <strong>blue</strong> in progress, <strong>green</strong> submitted, <strong>red</strong> sent back.
      </>
    ),
  },
  { sel: '[data-tour="addloc"]', title: "Add a location", body: "Found stock in a spot the list didn't show? Add that bay here and count it." },
  { sel: '[data-tour="tabs"]', title: "More to hand", body: "My counts shows what you've saved, Recounts holds send-backs, and Report tells your supervisor about a problem." },
  { sel: '[data-tour="appbar"]', title: "Help & signal", body: "The ? replays a tour any time. The dot shows if you're online — counts still save offline and send later." },
];

const BAY_COACH: CoachStep[] = [
  { sel: ".searchbar-lg", title: "Find a lot", body: "Type the outturn on the bag tag to find it here — or to catch one that belongs in another bay." },
  {
    sel: '[data-tour="bay-lots"]',
    title: "Lots in this bay",
    body: "The lots XBS expects here. Tap one to count it; its tick turns green once the bay is submitted.",
  },
  { sel: '[data-tour="bay-other"]', title: "Sweepings & other", body: "Count sweepings, ex-office or other loose stock from here." },
  { sel: ".actionbar", title: "Submit the bay", body: "Once every lot is counted, submit the bay to your supervisor. After that it's locked." },
];

const LOT_COACH: CoachStep[] = [
  { sel: '[data-tour="lot-bagsize"]', title: "Bag size", body: "Set the sack size marked on the bag — most are 60 kg jute." },
  { sel: '[data-tour="lot-bags"]', title: "Full bags", body: "Enter how many full bags are here." },
  {
    sel: '[data-tour="lot-pocket"]',
    title: "Odd part-bag",
    body: "One partly-filled bag? Put its weight in kg here. Leave 0 if there isn't one.",
  },
  { sel: ".actionbar", title: "Check and save", body: "The total shows units and kg as you go. Tap Save when it's right." },
];

const SITE_COACH: CoachStep[] = [
  { sel: ".searchbar", title: "Go to a bay", body: "Jump straight to a bay by typing its code." },
  {
    sel: ".floor",
    title: "Floor map",
    body: "Each cell is a bay. Green means done, and a dot means stock is expected there. Tap a bay to open it.",
  },
];

const STACK_COACH: CoachStep[] = [
  { sel: ".page-head", title: "This stack", body: "The stack you're counting at this third-party site." },
  { sel: '[data-tour="stack-lots"]', title: "What you've counted", body: "Lots recorded on this stack so far. Add each one from the bag tag." },
  { sel: ".actionbar", title: "Submit the stack", body: "Submit once you've counted everything on it." },
];

const COUNTS_COACH: CoachStep[] = [
  { sel: ".page-head", title: "My counts", body: "Every lot you've saved, grouped by stack." },
  { sel: ".section", title: "Saved lots", body: "Tap a lot to see what you recorded. A cloud icon means it's still waiting to send." },
];

const RECOUNTS_COACH: CoachStep[] = [
  { sel: ".page-head", title: "Recounts", body: "Bays your supervisor sent back. You count them again without seeing the earlier figure." },
  { sel: ".section", title: "Done today", body: "Recounts you've already finished show here." },
];

const REPORT_COACH: CoachStep[] = [
  { sel: ".page-head", title: "Report a problem", body: "Tell your supervisor about anything slowing the count — the app, network, site or stock." },
  { sel: ".btn-pair", title: "Send it", body: "Pick what it's about, type a note, and send." },
];

/** Coach steps for a screen key, or undefined if that screen has no walkthrough. */
export const COACH: Record<string, CoachStep[]> = {
  home: HOME_COACH,
  bay: BAY_COACH,
  lot: LOT_COACH,
  site: SITE_COACH,
  stack: STACK_COACH,
  counts: COUNTS_COACH,
  recounts: RECOUNTS_COACH,
  report: REPORT_COACH,
};
