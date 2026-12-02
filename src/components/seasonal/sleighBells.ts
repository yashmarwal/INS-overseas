// The sleigh bells: the first three seconds of the "Jingle Bells" sound effect the client chose, cut to exactly 3.0 s, levelled
// (peak about -4 dBFS) and faded out over its last 0.6 s: public/sounds/sleigh-bells.mp3 (43 KB). The client should confirm they
// have the right to use the recording.
//
// Browsers do not let a page make sound until the visitor has clicked, tapped or pressed a key on it. start() therefore tries at once
// (it works wherever the browser allows sound, for example for a visitor who has already used the site) and reports false when the
// browser said no; the card then retries on the visitor's first tap, click or key press.
export const BELLS_URL = "/sounds/sleigh-bells.mp3";
const VOLUME = 0.8;

export function createBells(onEnd?: () => void) {
  let audio: HTMLAudioElement | null = null;
  let started = false;
  let stopped = false;
  let pending: Promise<boolean> | null = null;

  const element = () => {
    if (!audio) {
      audio = new Audio(BELLS_URL);
      audio.preload = "auto";
      audio.volume = VOLUME;
      audio.addEventListener("ended", () => { if (!stopped) onEnd?.(); });
    }
    return audio;
  };

  /** Resolves true when the bells are sounding, false when the browser is not (yet) allowing sound. */
  const start = (): Promise<boolean> => {
    if (stopped) return Promise.resolve(false);
    if (started) return Promise.resolve(true);
    if (pending) return pending;
    const a = element();
    pending = a.play().then(
      () => { pending = null; if (stopped) { a.pause(); return false; } started = true; return true; },
      () => { pending = null; return false; }, // NotAllowedError: no tap yet
    );
    return pending;
  };

  /** Fades the bells out quickly and frees the sound. */
  const stop = () => {
    stopped = true;
    const a = audio;
    audio = null;
    if (!a) return;
    let v = a.volume;
    const id = window.setInterval(() => {
      v = Math.max(0, v - VOLUME / 5);
      try { a.volume = v; } catch { /* ignore */ }
      if (v <= 0) { window.clearInterval(id); a.pause(); a.removeAttribute("src"); a.load(); }
    }, 30);
  };

  return { start, stop };
}
