// Air Hockey on the app contract: what the shell needs to run it. The table
// itself (paddles, pucks, power-ups, the computer player) is in engine.js.
// This file draws it on one canvas the size of the screen, and turns
// fingers into paddle moves.
import css from './style.css';
import { COLORS, GOAL, ORB, POWERS, RIM, W, createTable, recordLine, tableLength, tally, verdict } from './engine.js';

const DARK = { 1: '#0b3fae', 2: '#b3123a' };
const TARGETS = [5, 7, 11];
const INK = '#2a1a10';

export default {
  css,
  layout: 'full',
  tagline: 'Air hockey at 35,000 feet.',
  noun: 'match',
  sides: [
    { name: 'Blue', color: COLORS[1] },
    { name: 'Red', color: COLORS[2] },
  ],
  options: [
    { key: 'level', label: 'CPU level', values: ['Rookie', 'Pro', 'Ace', 'Legend'], def: 1 },
    { key: 'target', label: 'First to', values: TARGETS, def: 1 },
    { key: 'powers', label: 'Power-ups', values: ['On', 'Off'], def: 0, rule: true },
  ],
  key: Object.values(POWERS),
  tips: [
    'Drag to move your paddle. Smack a glowing orb with the puck to grab its power. For 2 players, lay the phone flat between you; each player owns one half.',
    (read) => `<b style="color:${INK}">${recordLine(read('record'))}</b>`,
  ],

  mount(ctx) {
    const { root, opts } = ctx;
    const { demo } = opts;
    const solo = opts.humans === 1;
    const names = { 1: opts.seats[0].name, 2: opts.seats[1].name };
    const target = TARGETS[opts.target];

    root.innerHTML = '<canvas></canvas><button class="pause" aria-label="Pause"></button>';
    const canvas = root.firstChild;
    const pen = canvas.getContext('2d');
    const button = root.lastChild;
    button.hidden = demo;

    // How the table sits on the screen. On a wide screen it lies on its side.
    let land = false;
    let dpr = 1;
    let scale = 1;
    let left = 0;
    let top = 0;
    let felt = null; // the table without anything on it, drawn once for each size
    let seconds = 0; // play time, for the things that pulse
    const size = { width: root.clientWidth, height: root.clientHeight };

    const table = createTable({
      height: tableLength(size.width, size.height),
      solo,
      demo,
      level: opts.level,
      target,
      powers: opts.powers === 0,
      names,
      tone: ctx.audio.tone,
      buzz: ctx.haptic,
      over(winner) {
        button.hidden = true;
        const won = winner === 1;
        if (solo) ctx.store.set('record', tally(ctx.store.get('record'), won));
        ctx.end(verdict(winner, table.score, solo, names));
        if (won || !solo) [523, 659, 784, 1046, 1318].forEach((f, i) => ctx.audio.tone(f, 0.2, 'square', 0.08, 0, i * 0.1));
        else [392, 330, 262, 196].forEach((f, i) => ctx.audio.tone(f, 0.25, 'triangle', 0.1, 0, i * 0.14));
      },
    });

    /* ---------- layout ---------- */
    const fieldMatrix = () => (land ? [0, -scale, scale, 0, left, top + W * scale] : [scale, 0, 0, scale, left, top]);
    const toField = (x, y) => (land ? { x: W - (y - top) / scale, y: (x - left) / scale } : { x: (x - left) / scale, y: (y - top) / scale });
    const roundRect = (g, x, y, w, h, r) => {
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.closePath();
    };
    function buildFelt() {
      const H = table.height;
      const k = scale * dpr;
      const c = document.createElement('canvas');
      c.width = Math.ceil((W + 2 * RIM) * k);
      c.height = Math.ceil((H + 2 * RIM) * k);
      const g = c.getContext('2d');
      g.scale(k, k);
      g.translate(RIM, RIM);
      // The orange rim.
      roundRect(g, -RIM + 2, -RIM + 2, W + 2 * RIM - 4, H + 2 * RIM - 4, 34);
      const rim = g.createLinearGradient(-RIM, 0, W + RIM, 0);
      rim.addColorStop(0, '#ff8c2e');
      rim.addColorStop(0.5, '#ff7a1a');
      rim.addColorStop(1, '#e86300');
      g.fillStyle = rim;
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = INK;
      g.stroke();
      roundRect(g, -RIM + 7, -RIM + 7, W + 2 * RIM - 14, H + 2 * RIM - 14, 28);
      g.strokeStyle = 'rgba(255,255,255,.4)';
      g.lineWidth = 2.5;
      g.stroke();
      // The ice, with its air holes.
      roundRect(g, 0, 0, W, H, 16);
      const ice = g.createLinearGradient(0, 0, W, H);
      ice.addColorStop(0, '#f8fcff');
      ice.addColorStop(1, '#d9e6f1');
      g.fillStyle = ice;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#c24e00';
      g.stroke();
      g.save();
      roundRect(g, 0, 0, W, H, 16);
      g.clip();
      g.fillStyle = 'rgba(40,70,110,.15)';
      for (let y = 13, r = 0; y < H; y += 26, r++)
        for (let x = 13 + (r % 2) * 13; x < W; x += 26) {
          g.beginPath();
          g.arc(x, y, 2.2, 0, 6.29);
          g.fill();
        }
      // Each player's goal area, the centre line and the centre circle.
      for (const [y, p, from] of [
        [H, 1, Math.PI],
        [0, 2, 0],
      ]) {
        g.beginPath();
        g.arc(W / 2, y, GOAL * 0.78, from, from + Math.PI);
        g.fillStyle = COLORS[p];
        g.globalAlpha = 0.08;
        g.fill();
        g.globalAlpha = 0.6;
        g.lineWidth = 5;
        g.strokeStyle = COLORS[p];
        g.stroke();
        g.globalAlpha = 1;
      }
      g.strokeStyle = '#e8344a';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(0, H / 2);
      g.lineTo(W, H / 2);
      g.stroke();
      g.lineWidth = 4;
      g.beginPath();
      g.arc(W / 2, H / 2, 92, 0, 6.29);
      g.stroke();
      g.fillStyle = '#e8344a';
      g.beginPath();
      g.arc(W / 2, H / 2, 10, 0, 6.29);
      g.fill();
      g.restore();
      // The two goal mouths.
      g.fillStyle = '#1a1020';
      roundRect(g, W / 2 - GOAL / 2, -RIM + 3, GOAL, RIM, 7);
      g.fill();
      roundRect(g, W / 2 - GOAL / 2, H - 3, GOAL, RIM, 7);
      g.fill();
      felt = c;
    }
    function layout({ width, height }) {
      dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      land = width > height;
      const short = Math.min(width, height);
      const long = Math.max(width, height);
      table.setHeight(tableLength(width, height));
      const H = table.height;
      scale = Math.min(short / (W + 2 * RIM), long / (H + 2 * RIM));
      left = land ? (width - H * scale) / 2 : (width - W * scale) / 2;
      top = land ? (height - W * scale) / 2 : (height - H * scale) / 2;
      buildFelt();
      // The pause button sits on the rim, at the centre line.
      if (land) {
        button.style.left = `${left + (H * scale) / 2 - 22}px`;
        button.style.top = `${Math.max(4, top - (RIM * scale) / 2 - 22)}px`;
      } else {
        button.style.top = `${top + (H * scale) / 2 - 22}px`;
        button.style.left = `${Math.max(4, left - (RIM * scale) / 2 - 22)}px`;
      }
      // A canvas is wiped when it changes size, and the game may be standing still behind its menu.
      draw();
    }

    /* ---------- drawing ---------- */
    const disc = (x, y, r) => {
      pen.beginPath();
      pen.arc(x, y, r, 0, 6.2832);
      pen.fill();
    };
    // Which way up a player reads. Two people sit at opposite ends. One person holds the phone as the table lies.
    const facing = (p) => (!solo && !demo ? (p === 2 ? Math.PI : 0) : land ? Math.PI / 2 : 0);
    function write(text, x, y, px, col, angle, outline) {
      pen.save();
      pen.translate(x, y);
      pen.rotate(angle);
      pen.font = `${px}px Bungee, Impact, sans-serif`;
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      if (outline) {
        pen.lineJoin = 'round';
        pen.lineWidth = px * 0.18;
        pen.strokeStyle = INK;
        pen.strokeText(text, 0, 0);
      }
      pen.fillStyle = col;
      pen.fillText(text, 0, 0);
      pen.restore();
    }
    function drawPad(d) {
      const { R, x, y } = d;
      const ms = seconds * 1000;
      pen.fillStyle = 'rgba(20,30,60,.2)';
      disc(x + 5, y + 7, R);
      if (d.giant) {
        pen.strokeStyle = '#ffd23f';
        pen.lineWidth = 5;
        pen.globalAlpha = 0.5 + 0.4 * Math.sin(ms / 90);
        pen.beginPath();
        pen.arc(x, y, R + 8, 0, 6.29);
        pen.stroke();
        pen.globalAlpha = 1;
      }
      pen.fillStyle = DARK[d.p];
      disc(x, y, R);
      pen.fillStyle = COLORS[d.p];
      disc(x, y, R * 0.86);
      pen.fillStyle = DARK[d.p];
      disc(x, y, R * 0.52);
      pen.fillStyle = COLORS[d.p];
      disc(x, y, R * 0.42);
      pen.fillStyle = 'rgba(255,255,255,.55)';
      disc(x - R * 0.14, y - R * 0.16, R * 0.15);
      pen.lineWidth = 3;
      pen.strokeStyle = INK;
      pen.beginPath();
      pen.arc(x, y, R, 0, 6.29);
      pen.stroke();
      if (d.frozen) {
        pen.fillStyle = 'rgba(190,235,255,.62)';
        disc(x, y, R);
        pen.strokeStyle = '#fff';
        pen.lineWidth = 3;
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI) / 3 + ms / 900;
          pen.beginPath();
          pen.moveTo(x + Math.cos(a) * R * 0.7, y + Math.sin(a) * R * 0.7);
          pen.lineTo(x - Math.cos(a) * R * 0.7, y - Math.sin(a) * R * 0.7);
          pen.stroke();
        }
      }
    }
    function drawOrb(o) {
      const { color } = POWERS[o.type];
      const pulse = 1 + 0.08 * Math.sin(o.t * 8);
      const r = ORB * pulse * Math.min(1, o.t * 4);
      const { x, y } = o;
      // An orb blinks before it goes.
      pen.globalAlpha = o.t > 8.5 ? 0.4 + 0.6 * (Math.sin(o.t * 20) > 0) : 1;
      pen.fillStyle = color;
      pen.globalAlpha *= 0.25;
      disc(x, y, r * 1.7);
      pen.globalAlpha = o.t > 8.5 ? pen.globalAlpha * 4 : 1;
      pen.fillStyle = color;
      disc(x, y, r);
      pen.lineWidth = 3;
      pen.strokeStyle = INK;
      pen.beginPath();
      pen.arc(x, y, r, 0, 6.29);
      pen.stroke();
      pen.strokeStyle = INK;
      pen.fillStyle = INK;
      pen.lineWidth = 3.5;
      pen.lineCap = 'round';
      const s = r * 0.5;
      if (o.type === 'giant') {
        pen.beginPath();
        pen.arc(x, y, s, 0, 6.29);
        pen.stroke();
        disc(x, y, s * 0.35);
      } else if (o.type === 'multi') {
        disc(x - s * 0.7, y + s * 0.4, s * 0.32);
        disc(x + s * 0.7, y + s * 0.4, s * 0.32);
        disc(x, y - s * 0.55, s * 0.32);
      } else if (o.type === 'shield') {
        pen.beginPath();
        pen.moveTo(x - s, y - s * 0.7);
        pen.lineTo(x + s, y - s * 0.7);
        pen.lineTo(x + s * 0.7, y + s * 0.4);
        pen.lineTo(x, y + s);
        pen.lineTo(x - s * 0.7, y + s * 0.4);
        pen.closePath();
        pen.stroke();
      } else {
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI) / 3;
          pen.beginPath();
          pen.moveTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
          pen.lineTo(x - Math.cos(a) * s, y - Math.sin(a) * s);
          pen.stroke();
        }
      }
      pen.globalAlpha = 1;
    }
    function draw() {
      const { height: H, pads, pucks, score, flash, shake } = table;
      const ms = seconds * 1000;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.fillStyle = '#241631';
      pen.fillRect(0, 0, canvas.width, canvas.height);
      const m = fieldMatrix();
      const sx = (Math.random() - 0.5) * shake;
      const sy = (Math.random() - 0.5) * shake;
      pen.setTransform(m[0] * dpr, m[1] * dpr, m[2] * dpr, m[3] * dpr, (m[4] + sx) * dpr, (m[5] + sy) * dpr);
      if (felt) pen.drawImage(felt, -RIM, -RIM, W + 2 * RIM, H + 2 * RIM);
      if (flash.t > 0) {
        pen.fillStyle = COLORS[flash.p];
        pen.globalAlpha = flash.t * 0.5;
        pen.fillRect(0, 0, W, H);
        pen.globalAlpha = 1;
      }
      // The score, large and faint on each player's half.
      if (!demo) {
        pen.globalAlpha = 0.16;
        write(String(score[1]), W / 2, H * 0.72, 170, COLORS[1], facing(1));
        write(String(score[2]), W / 2, H * 0.28, 170, COLORS[2], facing(2));
        pen.globalAlpha = 1;
      }
      // A goal shield.
      for (const [p, y] of [
        [1, H],
        [2, 0],
      ])
        if (pads[p].shield) {
          const a = Math.min(1, pads[p].shield) * (0.75 + 0.25 * Math.sin(ms / 80));
          pen.globalAlpha = a;
          pen.fillStyle = '#22c55e';
          pen.fillRect(W / 2 - GOAL / 2 - 6, y - (p === 1 ? 10 : 0), GOAL + 12, 10);
          pen.globalAlpha = a * 0.25;
          pen.fillRect(W / 2 - GOAL / 2, y - (p === 1 ? 40 : -30) - (p === 1 ? 0 : 30), GOAL, 40);
          pen.globalAlpha = 1;
        }
      for (const o of table.pows) drawOrb(o);
      // A fast puck leaves a trail in the colour of whoever hit it last.
      for (const k of pucks) {
        const sp = Math.hypot(k.vx, k.vy);
        if (sp > 350) {
          const n = k.trail.length / 2;
          for (let i = 0; i < n - 1; i++) {
            pen.globalAlpha = (i / n) * 0.45 * Math.min(1, (sp - 350) / 900);
            pen.fillStyle = k.last ? COLORS[k.last] : '#ffd23f';
            disc(k.trail[i * 2], k.trail[i * 2 + 1], k.r * (0.4 + (0.6 * i) / n));
          }
          pen.globalAlpha = 1;
        }
      }
      for (const k of pucks) {
        pen.fillStyle = 'rgba(20,30,60,.22)';
        disc(k.x + 4, k.y + 5, k.r);
        pen.fillStyle = '#26202b';
        disc(k.x, k.y, k.r);
        pen.lineWidth = 6;
        pen.strokeStyle = '#ffd23f';
        pen.beginPath();
        pen.arc(k.x, k.y, k.r - 4, 0, 6.29);
        pen.stroke();
        pen.fillStyle = 'rgba(255,255,255,.35)';
        disc(k.x - 6, k.y - 7, 4.5);
      }
      for (const p of [1, 2]) drawPad(pads[p]);
      for (const q of table.parts) {
        pen.globalAlpha = 1 - q.t / q.life;
        pen.fillStyle = q.col;
        pen.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
      }
      pen.globalAlpha = 1;
      // What the table shouts: once for one person, once each way up for two.
      for (const b of table.banners) {
        const { t } = b;
        const pop = t < 0.25 ? 1 + 0.5 * Math.sin((t / 0.25) * Math.PI) * (1 - t / 0.25) + (t / 0.25 - 1) * 0.6 : 1;
        const s = Math.max(0.2, pop);
        const fade = t > b.dur - 0.3 ? (b.dur - t) / 0.3 : 1;
        pen.globalAlpha = fade;
        const spots = solo
          ? [[1, H / 2]]
          : [
              [1, H * 0.68],
              [2, H * 0.32],
            ];
        for (const [p, y] of spots) {
          const big = land && solo ? 78 : 60;
          pen.save();
          pen.translate(W / 2, y);
          pen.rotate(facing(p));
          pen.scale(s, s);
          write(b.text, 0, -12, big, b.col, 0, true);
          if (b.sub) write(b.sub, 0, big * 0.62, 24, INK, 0, false);
          pen.restore();
        }
        pen.globalAlpha = 1;
      }
    }

    /* ---------- fingers ---------- */
    // Each finger moves one paddle. With two players a finger belongs to the half it came down in.
    const fingers = new Map();
    const aim = (p, event) => {
      const { x, y } = toField(event.clientX, event.clientY);
      table.aim(p, x, y);
    };
    if (!demo) {
      ctx.on(canvas, 'pointerdown', (event) => {
        const p = solo || toField(event.clientX, event.clientY).y > table.height / 2 ? 1 : 2;
        fingers.set(event.pointerId, p);
        aim(p, event);
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // The paddle still follows the finger while it stays on the table.
        }
      });
      ctx.on(canvas, 'pointermove', (event) => {
        // A mouse moves the paddle without a button held down.
        const p = fingers.get(event.pointerId) ?? (event.pointerType === 'mouse' && solo ? 1 : 0);
        if (p) aim(p, event);
      });
      for (const type of ['pointerup', 'pointercancel']) ctx.on(canvas, type, (event) => fingers.delete(event.pointerId));
      ctx.on(button, 'click', () => ctx.pause());
    }

    layout(size);
    ctx.onResize(layout);
    ctx.time.frame((dt) => {
      // Never more than a thirtieth of a second at once, so a stall cannot throw the puck through a wall.
      const step = Math.min(0.033, dt);
      seconds += step;
      table.step(step);
      draw();
    });

    return {
      /** How the match stands, for the Paused card. */
      status: () => `${names[1]} ${table.score[1]} – ${table.score[2]} ${names[2]} · first to ${target}`,
      // The button belongs to a table in play: not behind a card or the menu, and not once the match is over.
      pause: () => (button.hidden = true),
      resume: () => (button.hidden = demo || table.state === 'over'),
    };
  },
};
