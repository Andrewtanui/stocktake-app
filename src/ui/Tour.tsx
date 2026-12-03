import { useEffect, useState, type ReactNode } from "react";
import {
  Camera,
  Check,
  ChevronLeft,
  ClipboardList,
  Hand,
  MapPin,
  Search,
  Send,
  WifiOff,
  X,
} from "lucide-react";

// Bump when the steps change: a counter who has seen an older version is shown the tour again.
export const TOUR_VERSION = 1;
const SEEN_KEY = "ibky.tour.seen";

/** Has this phone already seen the current tour? Safe if localStorage is unavailable. */
export function tourSeen(): boolean {
  try {
    return Number(localStorage.getItem(SEEN_KEY)) >= TOUR_VERSION;
  } catch {
    return false;
  }
}
function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, String(TOUR_VERSION));
  } catch {
    /* private mode / blocked storage — the tour just shows again next time */
  }
}

type Step = { icon: ReactNode; title: string; body: ReactNode };

const STEPS: Step[] = [
  {
    icon: <Hand size={30} aria-hidden />,
    title: "Welcome to Stock Take",
    body: "A quick tour of how to count your bays. It takes about a minute — tap Next to begin.",
  },
  {
    icon: <ClipboardList size={30} aria-hidden />,
    title: "Your checklist",
    body: "The Count home screen lists the bays you've been given. A green tick means a bay is finished.",
  },
  {
    icon: <Search size={30} aria-hidden />,
    title: "Open a bay, read the tag",
    body: "Open a bay to see the outturns expected there. Find the one on your bag tag and tap it — or search the outturn to jump straight to it.",
  },
  {
    icon: <Check size={30} aria-hidden />,
    title: "Enter the count",
    body: (
      <>
        Pick the bag size, then enter the number of <strong>full bags</strong>. If there's one odd
        part-bag, put its weight in the <strong>Pocket</strong> field, then tap <strong>Save</strong>. A{" "}
        <Camera size={15} aria-hidden /> photo of the tag is optional.
      </>
    ),
  },
  {
    icon: <MapPin size={30} aria-hidden />,
    title: "Not here? Add it",
    body: "If a lot isn't in the bay, search the outturn — or use “Add a location” to record stock in a spot the list didn't show.",
  },
  {
    icon: <Send size={30} aria-hidden />,
    title: "Finish the bay",
    body: "When a bay is done, tap Submit bay (or “Nothing to count here” if it's empty). Once submitted, a bay is locked.",
  },
  {
    icon: <WifiOff size={30} aria-hidden />,
    title: "You're set",
    body: "No signal? Your counts are saved on the phone and send when you're back online. Stuck on something? Use Report to tell your supervisor. You can replay this tour any time from the ? button.",
  },
];

/** First-run / replayable welcome carousel for counters. */
export default function Tour({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const last = i === STEPS.length - 1;
  const step = STEPS[i];

  const finish = () => {
    markSeen();
    onClose();
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      else if (e.key === "ArrowRight" && !last) setI((n) => n + 1);
      else if (e.key === "ArrowLeft" && i > 0) setI((n) => n - 1);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, last]);

  return (
    <div className="tour-backdrop" role="dialog" aria-modal="true" aria-label="How to count">
      <div className="tour-card">
        <button className="tour-skip" onClick={finish}>
          Skip <X size={15} aria-hidden />
        </button>

        <div className="tour-art" aria-hidden>
          {step.icon}
        </div>
        <h2 className="tour-title">{step.title}</h2>
        <p className="tour-body">{step.body}</p>

        <div className="tour-dots" aria-hidden>
          {STEPS.map((_, d) => (
            <span key={d} className={"tour-dot" + (d === i ? " on" : "")} />
          ))}
        </div>

        <div className="tour-nav">
          <button className="tour-back" onClick={() => setI((n) => n - 1)} disabled={i === 0}>
            <ChevronLeft size={18} aria-hidden /> Back
          </button>
          <span className="tour-count">
            {i + 1} / {STEPS.length}
          </span>
          {last ? (
            <button className="tour-next" onClick={finish}>
              Got it <Check size={18} aria-hidden />
            </button>
          ) : (
            <button className="tour-next" onClick={() => setI((n) => n + 1)}>
              Next
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
