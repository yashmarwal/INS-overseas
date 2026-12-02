import { lazy, Suspense, useEffect, useState } from "react";
import { christmasActive, msUntilEnd } from "@/lib/christmas";

// Outside 1 to 25 December 2026 this renders nothing and the greeting's code is never fetched. Inside the window it loads
// a moment after the first screen has painted (so it can never slow the page's first view), and it removes itself the moment
// the visitor's clock passes the end of 25 December, even if the page was left open.
const Christmas = lazy(() => import("./Christmas"));

export default function ChristmasHost() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!christmasActive()) return;
    const start = window.setTimeout(() => setOn(true), 1800);
    let end = 0;
    const watch = () => {
      // a timer holds at most about 24.8 days; when it fires early, look at the clock again
      end = window.setTimeout(() => { if (christmasActive()) watch(); else setOn(false); }, Math.min(msUntilEnd() + 500, 2 ** 31 - 1));
    };
    watch();
    // a laptop that slept past midnight: check again as soon as the tab is looked at
    const recheck = () => { if (document.visibilityState === "visible" && !christmasActive()) setOn(false); };
    document.addEventListener("visibilitychange", recheck);
    return () => { window.clearTimeout(start); window.clearTimeout(end); document.removeEventListener("visibilitychange", recheck); };
  }, []);
  return on ? <Suspense fallback={null}><Christmas /></Suspense> : null;
}
