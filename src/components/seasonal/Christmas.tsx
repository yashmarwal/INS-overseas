import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Bell, BellOff, X } from "lucide-react";
import { requestCategory } from "@/lib/categoryRequest";
import { bellsMuted, setBellsMuted } from "@/lib/christmas";
import { createBells } from "./sleighBells";

// The seasonal greeting, on every visit: a closed gift that opens into a greeting card with three seconds of sleigh bells, plus paper
// snow for seven seconds. Loaded only from 1 to 25 December 2026 (see lib/christmas.ts). Nothing here blocks the page: the snow ignores
// the pointer, and the gift and the card float with no backdrop, so the page behind them still scrolls and clicks.
const EASE = [0.16, 1, 0.3, 1] as [number, number, number, number];
const CARD_MS = 14000; // how long the open card stays (it waits while the pointer or keyboard is on it)
const GIFT_MS = 20000; // how long an ignored gift waits before it folds away
const SNOW_MS = 7000;  // how long the snow falls, including the last 1.5 seconds in which it fades away
const SNOW_FADE_MS = 1500;

// a repeatable pseudo-random number between 0 and 1, so every flake keeps its own size, speed and place
const rnd = (i: number, k: number) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const star = (cx: number, cy: number, R: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? r : R;
    return `${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`;
  }).join(" ");

const CSS = `
.xmas-snow{position:fixed;inset:0;z-index:35;pointer-events:none;overflow:hidden;animation:xmas-in .8s ease both}
.xmas-snow.xmas-out{animation:xmas-out ${SNOW_FADE_MS}ms ease forwards}
.xmas-fall{position:absolute;top:-40px;animation:xmas-fall linear infinite;will-change:transform}
.xmas-sway{display:block;animation:xmas-sway ease-in-out infinite alternate;will-change:transform}
.xmas-spin{display:block;animation:xmas-spin linear infinite}
.xmas-dot{display:block;border-radius:50%;background:#fffdf7;box-shadow:0 0 0 .6px rgba(176,128,58,.5),0 1px 3px rgba(110,78,34,.5)}
@keyframes xmas-in{from{opacity:0}to{opacity:1}}
@keyframes xmas-out{from{opacity:1}to{opacity:0}}
@keyframes xmas-fall{from{transform:translate3d(0,0,0)}to{transform:translate3d(0,calc(100vh + 80px),0)}}
@keyframes xmas-sway{from{transform:translate3d(calc(var(--sx) * -1),0,0)}to{transform:translate3d(var(--sx),0,0)}}
@keyframes xmas-spin{to{transform:rotate(360deg)}}
.xmas-paper{position:absolute;inset:0;border-radius:4px;background:radial-gradient(120% 90% at 18% 0%,#fffaf0 0%,#fbf6ea 55%,#f2e8d2 100%);filter:url(#xmas-deckle) drop-shadow(0 18px 26px rgba(26,20,16,.30))}
.xmas-frame{position:absolute;inset:9px;border:1px solid rgba(181,120,42,.5);border-radius:2px;pointer-events:none}
.xmas-foil{margin:0;font-family:var(--font-display);font-weight:600;line-height:1;font-size:clamp(30px,9.4vw,40px);letter-spacing:.005em;background:linear-gradient(100deg,#5f3a0b 0%,#8f5c17 24%,#b5782a 40%,#8f5c17 58%,#5f3a0b 100%);background-size:240% 100%;background-position:0 0;-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;animation:xmas-sheen 6s ease-in-out infinite alternate}
@keyframes xmas-sheen{to{background-position:100% 0}}
.xmas-tw{transform-box:fill-box;transform-origin:center;animation:xmas-tw 2.6s ease-in-out infinite}
@keyframes xmas-tw{0%,100%{opacity:.4;transform:scale(.75)}50%{opacity:1;transform:scale(1.15)}}
.xmas-ring{transform-origin:50% 8%;animation:xmas-ring .42s ease-in-out infinite alternate}
@keyframes xmas-ring{from{transform:rotate(-16deg)}to{transform:rotate(16deg)}}
.xmas-bob{animation:xmas-bob 2.6s ease-in-out infinite}
@keyframes xmas-bob{0%,100%{transform:translateY(0) rotate(-1.5deg)}50%{transform:translateY(-7px) rotate(1.5deg)}}
.xmas-glow{transform-origin:50% 50%;animation:xmas-glow 2.6s ease-in-out infinite}
@keyframes xmas-glow{0%,100%{opacity:.4;transform:scale(.92)}50%{opacity:.85;transform:scale(1.06)}}
@media (prefers-reduced-motion:reduce){.xmas-foil,.xmas-tw,.xmas-ring,.xmas-bob,.xmas-glow{animation:none}.xmas-snow{display:none}}
`;

/** The shapes every flake reuses, and the rough paper edge of the card. */
function Defs() {
  const arms = [0, 60, 120, 180, 240, 300].map((a) => <use key={a} href="#xmas-arm" transform={`rotate(${a} 12 12)`} />);
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: "absolute" }}>
      <defs>
        <g id="xmas-arm"><path d="M12 12V2.2M12 6.6 9.2 4.2M12 6.6l2.8-2.4M12 9.6 9.9 7.9M12 9.6l2.1-1.7" /></g>
        <g id="xmas-flake" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <g stroke="rgba(130,92,38,.62)" strokeWidth="3" transform="translate(0 .9)">{arms}</g>
          <g stroke="#fffdf7" strokeWidth="1.5">{arms}</g>
        </g>
        <filter id="xmas-deckle" x="-4%" y="-4%" width="108%" height="108%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="7" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="7" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  );
}

/** Paper snow: soft cut-paper dots and six-armed flakes, drifting down at different speeds. */
function Snow({ out }: { out: boolean }) {
  const mobile = useMemo(() => window.matchMedia("(max-width: 767px)").matches, []);
  const flakes = useMemo(
    () =>
      Array.from({ length: mobile ? 14 : 28 }, (_, i) => {
        const isFlake = rnd(i, 1) < 0.42;
        const size = isFlake ? 14 + rnd(i, 2) * 18 : 4 + rnd(i, 2) * 7;
        const dur = 11 + (1 - (size - 4) / 28) * 12 + rnd(i, 3) * 5; // bigger and closer falls faster
        return { i, isFlake, size, left: rnd(i, 4) * 100, dur, delay: -rnd(i, 5) * dur, sway: 10 + rnd(i, 6) * 38, swayDur: 3 + rnd(i, 7) * 4, spin: 9 + rnd(i, 8) * 12, op: 0.6 + rnd(i, 9) * 0.38 };
      }),
    [mobile],
  );
  return (
    <div className={`xmas-snow${out ? " xmas-out" : ""}`} aria-hidden="true">
      {flakes.map((f) => (
        <span key={f.i} className="xmas-fall" style={{ left: `${f.left}%`, opacity: f.op, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s` }}>
          <span className="xmas-sway" style={{ "--sx": `${f.sway}px`, animationDuration: `${f.swayDur}s` } as CSSProperties}>
            {f.isFlake ? (
              <svg className="xmas-spin" width={f.size} height={f.size} viewBox="0 0 24 24" style={{ animationDuration: `${f.spin}s` }}><use href="#xmas-flake" /></svg>
            ) : (
              <i className="xmas-dot" style={{ width: f.size, height: f.size }} />
            )}
          </span>
        </span>
      ))}
    </div>
  );
}

/** A tree of folded honeycomb paper (the kind INS makes), with a gold star and a few baubles. */
function Tree({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 120 150" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="xmas-hex" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 4.5 4.5 0 9 4.5 4.5 9Z" fill="none" stroke="rgba(255,255,255,.26)" strokeWidth=".8" /></pattern>
      </defs>
      <ellipse cx="60" cy="142" rx="34" ry="4.5" fill="rgba(26,20,16,.14)" />
      <rect x="53" y="122" width="14" height="16" rx="1.5" fill="#7a4b26" />
      {[
        { d: "M60 20 86 64H34Z", f: "#2a6a4e" },
        { d: "M60 44 95 96H25Z", f: "#235c43" },
        { d: "M60 70 104 126H16Z", f: "#1d4f39" },
      ].map((t) => (
        <g key={t.d}>
          <path d={t.d} fill={t.f} />
          <path d={t.d} fill="url(#xmas-hex)" />
          <path d={t.d} fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="1" strokeLinejoin="round" />
        </g>
      ))}
      <polygon points={star(60, 15, 11, 4.6)} fill="#d9a63e" stroke="#b5782a" strokeWidth=".8" strokeLinejoin="round" />
      <circle cx="49" cy="58" r="3.2" fill="#b3262e" /><circle cx="73" cy="84" r="3.4" fill="#d9a63e" />
      <circle cx="42" cy="106" r="3.4" fill="#d9a63e" /><circle cx="80" cy="110" r="3.2" fill="#b3262e" />
      <circle cx="60" cy="92" r="2.8" fill="#fbf6ea" />
      {[[22, 40, 0], [100, 58, 0.9], [14, 96, 1.5], [108, 100, 0.4]].map(([x, y, d]) => (
        <path key={`${x}-${y}`} className="xmas-tw" style={{ animationDelay: `${d}s` }} d={`M${x} ${y - 5}Q${x} ${y} ${x + 5} ${y}Q${x} ${y} ${x} ${y + 5}Q${x} ${y} ${x - 5} ${y}Q${x} ${y} ${x} ${y - 5}Z`} fill="#d9a63e" />
      ))}
    </svg>
  );
}

/** The closed gift: a small box of folded honeycomb paper with a gold ribbon. Tapping it opens the card and rings the bells in the same tap. */
function Gift({ onOpen, onClose, holdProps }: { onOpen: () => void; onClose: () => void; holdProps: Record<string, () => void> }) {
  return (
    <motion.div
      className="relative pointer-events-auto"
      initial={{ opacity: 0, y: 22, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -16, scale: 1.14 }}
      transition={{ duration: 0.45, ease: EASE }}
      {...holdProps}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label="Open our Christmas greeting"
        className="block text-center rounded-3xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold [-webkit-tap-highlight-color:transparent]"
      >
        <svg className="xmas-bob block w-[230px] sm:w-[250px] mx-auto" viewBox="0 0 160 150" aria-hidden="true" focusable="false" style={{ filter: "drop-shadow(0 12px 14px rgba(26,20,16,.38))" }}>
          <defs>
            <radialGradient id="xmas-gl"><stop offset="0" stopColor="#f2cf72" stopOpacity=".75" /><stop offset="1" stopColor="#f2cf72" stopOpacity="0" /></radialGradient>
            <pattern id="xmas-hex2" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 4.5 4.5 0 9 4.5 4.5 9Z" fill="none" stroke="rgba(255,255,255,.24)" strokeWidth=".8" /></pattern>
          </defs>
          <circle className="xmas-glow" cx="80" cy="84" r="70" fill="url(#xmas-gl)" />
          <ellipse cx="80" cy="137" rx="48" ry="6" fill="rgba(26,20,16,.2)" />
          <rect x="32" y="76" width="96" height="58" rx="4" fill="#1f5a43" /><rect x="32" y="76" width="96" height="58" rx="4" fill="url(#xmas-hex2)" />
          <rect x="26" y="60" width="108" height="22" rx="4" fill="#27694f" /><rect x="26" y="60" width="108" height="22" rx="4" fill="url(#xmas-hex2)" />
          <rect x="26" y="80" width="108" height="3" fill="rgba(0,0,0,.2)" />
          <rect x="70" y="60" width="20" height="74" fill="#d9a63e" stroke="#b5782a" strokeWidth=".8" />
          <path d="M77 66 64 90l9-4 4 8Z M83 66 96 90l-9-4-4 8Z" fill="#cf9b32" stroke="#b5782a" strokeWidth=".6" strokeLinejoin="round" />
          <path d="M80 60C62 34 36 40 46 55 52 64 70 62 80 60Z" fill="#e8bd50" stroke="#b5782a" strokeWidth=".8" strokeLinejoin="round" />
          <path d="M80 60C98 34 124 40 114 55 108 64 90 62 80 60Z" fill="#e8bd50" stroke="#b5782a" strokeWidth=".8" strokeLinejoin="round" />
          <circle cx="80" cy="60" r="6.5" fill="#d9a63e" stroke="#b5782a" strokeWidth=".8" />
          {[[20, 50, 0], [142, 46, 0.8], [26, 112, 1.4], [138, 108, 0.3]].map(([x, y, d]) => (
            <path key={`${x}-${y}`} className="xmas-tw" style={{ animationDelay: `${d}s` }} d={`M${x} ${y - 6}Q${x} ${y} ${x + 6} ${y}Q${x} ${y} ${x} ${y + 6}Q${x} ${y} ${x - 6} ${y}Q${x} ${y} ${x} ${y - 6}Z`} fill="#f2cf72" />
          ))}
        </svg>
        <span className="mt-2 inline-flex flex-col items-center gap-0.5 rounded-full px-6 py-2.5" style={{ background: "rgba(251,246,234,.96)", boxShadow: "0 10px 24px rgba(26,20,16,.3)" }}>
          <span className="text-umber uppercase" style={{ fontFamily: "var(--font-body)", fontWeight: 500, fontSize: 10, letterSpacing: "0.24em" }}>Season's Greetings</span>
          <span className="text-ink italic" style={{ fontFamily: "var(--font-display)", fontWeight: 500, fontSize: 18, lineHeight: 1.2 }}>Tap to open your Christmas card</span>
        </span>
      </button>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close the Christmas greeting"
        className="absolute -top-1 right-0 w-9 h-9 rounded-full flex items-center justify-center text-umber hover:text-ink transition-colors focus-visible:outline-2 focus-visible:outline-gold"
        style={{ background: "rgba(251,246,234,.96)", boxShadow: "0 4px 12px rgba(26,20,16,.3)" }}
      >
        <X size={16} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </motion.div>
  );
}

/** The open card: a little sheet of handmade paper with a rough edge, in the middle of the screen (the same on a phone and a desktop). */
function CardView({ muted, playing, onToggleSound, onOrnaments, onClose, holdProps }: { muted: boolean; playing: boolean; onToggleSound: () => void; onOrnaments: () => void; onClose: () => void; holdProps: Record<string, () => void> }) {
  const body = { fontFamily: "var(--font-body)", fontWeight: 300 } as const;
  const iconBtn = "absolute top-3 w-9 h-9 rounded-full flex items-center justify-center text-umber hover:bg-ink/10 hover:text-ink transition-colors focus-visible:outline-2 focus-visible:outline-gold";
  return (
    <motion.aside
      role="complementary"
      aria-label="Season's greetings from INS Overseas"
      initial={{ opacity: 0, y: 30, scale: 0.7 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 14, scale: 0.98 }}
      transition={{ duration: 0.7, ease: EASE }}
      className="relative pointer-events-auto w-full max-w-[400px]"
      {...holdProps}
    >
      <div className="xmas-paper" aria-hidden="true" />
      <div className="xmas-frame" aria-hidden="true" />
      <div className="relative flex flex-col items-stretch text-center px-7 pt-9 pb-7 sm:px-9 sm:pb-8">
        <Tree className="w-[96px] sm:w-[104px] mx-auto" />
        <div className="mt-3">
          <p className="text-umber uppercase" style={{ fontFamily: "var(--font-body)", fontWeight: 500, fontSize: 10.5, letterSpacing: "0.26em" }}>Season's Greetings</p>
          <h2 className="xmas-foil mt-2.5">Merry Christmas</h2>
          <p className="mt-3.5 text-umber-dark" style={{ ...body, fontSize: 15.5, lineHeight: 1.65 }}>
            Wishing you a Christmas full of warmth, wonder and handmade joy. From our workshop in Sanganer, Jaipur, to you and yours.
          </p>
          <p className="mt-3 text-umber italic" style={{ fontFamily: "var(--font-display)", fontSize: 15 }}>The INS Overseas family, four generations of handmade craft</p>
          <button
            type="button"
            onClick={onOrnaments}
            className="mt-5 inline-flex items-center gap-2 h-11 px-5 sm:px-6 rounded-full bg-ink text-cream uppercase transition-colors duration-200 hover:bg-umber-dark active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            style={{ fontFamily: "var(--font-body)", fontWeight: 500, fontSize: 11, letterSpacing: "0.12em" }}
          >
            See our Christmas ornaments
            <ArrowRight size={14} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
        <button type="button" onClick={onClose} aria-label="Close the Christmas greeting" className={`${iconBtn} right-3`}>
          <X size={16} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <button type="button" onClick={onToggleSound} aria-pressed={!muted} aria-label={muted ? "Turn the sleigh bells on" : "Turn the sleigh bells off"} className={`${iconBtn} left-3`}>
          {muted ? <BellOff size={16} strokeWidth={1.8} aria-hidden="true" /> : <Bell size={16} strokeWidth={1.8} aria-hidden="true" className={playing ? "xmas-ring" : ""} />}
        </button>
      </div>
    </motion.aside>
  );
}

/**
 * The greeting arrives as a closed gift. Browsers allow sound only after a tap, so the bells ring in the very tap that opens the gift:
 * the card and the bells then appear together, every time. The greeting first tries to play the bells at once: where the browser allows
 * that (a visitor who has already used the site) the gift is skipped and the card appears with the bells; where it refuses, which takes a
 * few milliseconds, the gift is shown. A visitor who switched the bells off gets the card at once, silently. An ignored gift folds away by itself after 20 s; the open card after 14 s
 * (both wait while the pointer or keyboard is on them). Every way out silences the bells immediately.
 */
function Greeting({ onOpened, onDone }: { onOpened: () => void; onDone: () => void }) {
  const navigate = useNavigate();
  const [muted, setMuted] = useState(bellsMuted);
  const [stage, setStage] = useState<"probe" | "gift" | "card">(() => (bellsMuted() ? "card" : "probe")); // probe: trying to play, nothing shown yet
  const [shown, setShown] = useState(true);
  const [playing, setPlaying] = useState(false);
  const hold = useRef(false);
  const bells = useRef<ReturnType<typeof createBells> | null>(null);
  const player = () => (bells.current ??= createBells(() => setPlaying(false)));
  const dismiss = useCallback(() => { bells.current?.stop(); setShown(false); }, []);
  const ring = () => { void player().start().then((ok) => { if (ok) setPlaying(true); }); }; // call it straight from a tap

  // try the bells at once: allowed -> the card appears with them; refused (the usual case, answered in milliseconds) -> show the gift
  useEffect(() => {
    if (muted) return;
    let cancelled = false;
    const slow = window.setTimeout(() => { if (!cancelled) setStage((s) => (s === "probe" ? "gift" : s)); }, 600); // a slow connection: do not keep the visitor waiting
    void player().start().then((ok) => {
      if (cancelled) return;
      if (ok) { window.clearTimeout(slow); setPlaying(true); setStage("card"); } else setStage((s) => (s === "probe" ? "gift" : s));
    });
    return () => { cancelled = true; window.clearTimeout(slow); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    let left = stage === "gift" ? GIFT_MS : CARD_MS;
    let last = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      if (!hold.current) left -= now - last;
      last = now;
      if (left <= 0) dismiss();
    }, 250);
    return () => window.clearInterval(id);
  }, [stage, dismiss]);
  useEffect(() => () => { bells.current?.stop(); bells.current = null; }, []);

  const openGift = () => { if (!muted) ring(); setStage("card"); onOpened(); };
  const toggleSound = () => {
    if (muted) { bells.current = null; setBellsMuted(false); setMuted(false); ring(); } // turning on: this tap is the permission
    else { bells.current?.stop(); bells.current = null; setBellsMuted(true); setMuted(true); setPlaying(false); }
  };
  const openOrnaments = () => {
    requestCategory("christmas-ornaments");
    void navigate({ to: "/products" });
    dismiss();
  };
  const holdProps = {
    onPointerEnter: () => { hold.current = true; },
    onPointerLeave: () => { hold.current = false; },
    onFocusCapture: () => { hold.current = true; },
    onBlurCapture: () => { hold.current = false; },
  };
  return (
    <div className="fixed inset-0 z-[42] pointer-events-none flex items-center justify-center p-4">
      <AnimatePresence mode="wait" onExitComplete={() => { if (!shown) onDone(); }}>
        {shown && stage === "gift" && <Gift key="gift" onOpen={openGift} onClose={dismiss} holdProps={holdProps} />}
        {shown && stage === "card" && <CardView key="card" muted={muted} playing={playing} onToggleSound={toggleSound} onOrnaments={openOrnaments} onClose={dismiss} holdProps={holdProps} />}
      </AnimatePresence>
    </div>
  );
}

export default function Christmas() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const reduce = useReducedMotion();
  const [card, setCard] = useState(true);
  const [snow, setSnow] = useState<"on" | "out" | "off">("on");
  const [run, setRun] = useState(0); // opening the gift gives the snow a fresh seven seconds
  const done = useCallback(() => setCard(false), []);
  const opened = useCallback(() => setRun((n) => n + 1), []);
  useEffect(() => {
    setSnow("on");
    const out = window.setTimeout(() => setSnow("out"), SNOW_MS - SNOW_FADE_MS);
    const off = window.setTimeout(() => setSnow("off"), SNOW_MS);
    return () => { window.clearTimeout(out); window.clearTimeout(off); };
  }, [run]);
  if (pathname.startsWith("/admin")) return null;
  return (
    <>
      <style>{CSS}</style>
      <Defs />
      {!reduce && snow !== "off" && <Snow out={snow === "out"} />}
      {card && <Greeting onOpened={opened} onDone={done} />}
    </>
  );
}
