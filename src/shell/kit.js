// What the shell lends every game: sound, vibration and confetti.
//
// All three keep quiet on the home screen. Sound also follows the
// arcade-wide Sound switch. A phone may put the page's sound to sleep while
// the page is in the background, and only a tap or a key can wake it, so
// every tap and key wakes it while a game has the screen.
import { soundOn } from './store.js';

let sound = null; // the page's AudioContext, made on the first tap in a game
let inGame = false; // a game has the screen

/** Makes the sound, or wakes it. Must run inside a tap or a key press to work on a phone. */
const wake = () => {
  if (!sound) {
    try {
      sound = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      // No sound on this browser. Everything else still works.
    }
  }
  if (sound && sound.state === 'suspended') sound.resume().catch(() => {});
};

for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => inGame && wake(), { capture: true, passive: true });

/** Tells the kit that a game has the screen, or that it has left. Called inside the player's tap. */
export function gameHasScreen(yes) {
  inGame = yes;
  if (yes) wake();
}

/**
 * Plays one note: `pitch` in hertz for `seconds`, with an oscillator of
 * `type` at `volume`, sliding to `slide` hertz if given, `delay` seconds from now.
 */
function tone(pitch, seconds, type, volume, slide, delay = 0) {
  if (!soundOn() || !sound || !inGame) return;
  try {
    const t = sound.currentTime + delay;
    const oscillator = sound.createOscillator();
    const gain = sound.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(pitch, t);
    if (slide) oscillator.frequency.exponentialRampToValueAtTime(slide, t + seconds);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    oscillator.connect(gain);
    gain.connect(sound.destination);
    oscillator.start(t);
    oscillator.stop(t + seconds + 0.03);
  } catch {
    // A note that cannot play is not worth stopping a game for.
  }
}

/** Vibrates for `pattern` (milliseconds, or a list of them), where the phone can. */
function haptic(pattern) {
  if (!inGame || !navigator.vibrate) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Some browsers refuse it outright.
  }
}

// Confetti falls in a layer of its own, over everything, and takes no taps.
const layer = document.createElement('div');
layer.id = 'conf';
document.body.prepend(layer);
const between = (low, high) => low + Math.random() * (high - low);
const COLOURS = ['#ffd23f', '#1f6fff', '#ff2d55', '#22c55e', '#ff7a1a'];

/** A burst of confetti, unless the player has asked for less motion. */
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 70; i++) {
    const bit = document.createElement('i');
    bit.style.left = Math.random() * 100 + '%';
    bit.style.background = COLOURS[i % 5];
    bit.style.setProperty('--dx', between(-140, 140) + 'px');
    bit.style.setProperty('--r', between(-720, 720) + 'deg');
    bit.style.animationDelay = between(0, 0.3) + 's';
    bit.style.animationDuration = between(1.1, 1.9) + 's';
    layer.appendChild(bit);
    setTimeout(() => bit.remove(), 2400);
  }
}

/** The kit as a game sees it, in ctx. */
export const kit = { audio: { tone }, haptic, fx: { confetti } };
