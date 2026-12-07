// Finite film-like sequences. Content and controls never wait for the timeline.
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const active = new Set();
const seen = new Set();
const out = "cubic-bezier(0.23, 1, 0.32, 1)";
const mechanical = "cubic-bezier(0.77, 0, 0.175, 1)";
let keyboard = false;

window.addEventListener(
  "keydown",
  () => {
    keyboard = true;
    document.documentElement.dataset.input = "keyboard";
    stop();
  },
  true,
);
window.addEventListener(
  "pointerdown",
  () => {
    keyboard = false;
    document.documentElement.dataset.input = "pointer";
  },
  true,
);

function stop() {
  for (const animation of active) animation.cancel();
  active.clear();
}
reduced.addEventListener("change", stop);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
function play(node, frames, duration, delay = 0, easing = out) {
  if (!node?.animate) return;
  const animation = node.animate(frames, {
    duration,
    delay,
    easing,
    fill: "backwards",
  });
  active.add(animation);
  animation.onfinish = animation.oncancel = () => active.delete(animation);
}
function registerDigits(node, delay) {
  // Reveal the actual digits; no invented intermediate numbers or count-up.
  for (const text of [...node.childNodes]) {
    if (text.nodeType !== Node.TEXT_NODE) continue;
    const group = document.createElement("span");
    group.className = "digit-register";
    for (const [i, char] of [...text.textContent].entries()) {
      const slot = document.createElement("span");
      slot.className = "digit-slot";
      const glyph = document.createElement("span");
      glyph.textContent = char;
      slot.append(glyph);
      group.append(slot);
      play(
        glyph,
        [
          { transform: "translateY(112%)" },
          { transform: "translateY(-3%)", offset: 0.78 },
          { transform: "translateY(0)" },
        ],
        650,
        delay + i * 48,
      );
    }
    text.replaceWith(group);
  }
}
function lockTarget(portrait, delay) {
  play(
    portrait.querySelector("svg"),
    [
      { clipPath: "inset(0 0 100% 0)", opacity: 0.25 },
      { clipPath: "inset(0 0 46% 0)", opacity: 0.75, offset: 0.45 },
      { clipPath: "inset(0)", opacity: 1 },
    ],
    1100,
    delay,
    mechanical,
  );
  const beam = document.createElement("span");
  beam.className = "target-beam";
  beam.setAttribute("aria-hidden", "true");
  portrait.append(beam);
  play(
    beam,
    [
      { transform: "translateY(0)", opacity: 0 },
      { transform: "translateY(20px)", opacity: 0.7, offset: 0.12 },
      {
        transform: `translateY(${portrait.clientHeight - 80}px)`,
        opacity: 0.7,
        offset: 0.88,
      },
      { transform: `translateY(${portrait.clientHeight - 60}px)`, opacity: 0 },
    ],
    1250,
    delay,
    mechanical,
  );
  for (let i = 0; i < 4; i++) {
    const bracket = document.createElement("span");
    bracket.className = `target-lock corner-${i}`;
    bracket.setAttribute("aria-hidden", "true");
    portrait.append(bracket);
    const x = i % 2 ? 22 : -22;
    const y = i < 2 ? -18 : 18;
    play(
      bracket,
      [
        { transform: `translate(${x}px, ${y}px)`, opacity: 0 },
        {
          transform: `translate(${x / 4}px, ${y / 4}px)`,
          opacity: 0.9,
          offset: 0.5,
        },
        { transform: "translate(0, 0)", opacity: 0.9, offset: 0.82 },
        { transform: "translate(0, 0)", opacity: 0 },
      ],
      1200,
      delay + 120,
      out,
    );
  }
  play(
    portrait.querySelector(".crosshair"),
    [
      { transform: "translateY(-45px) scaleX(0.7)", opacity: 0 },
      { transform: "translateY(12px) scaleX(1)", opacity: 0.8, offset: 0.45 },
      { transform: "translateY(0) scaleX(1)", opacity: 1 },
    ],
    900,
    delay + 100,
    mechanical,
  );
}

export function animateScene(stage, id, direction = 1) {
  stop();
  if (reduced.matches || keyboard || !stage.animate) return;
  const first = !seen.has(id);
  seen.add(id);
  const sheet = stage.querySelector(".sheet");
  if (!first) {
    play(
      sheet,
      [
        { transform: `translateX(${direction * 12}px)`, opacity: 0.65 },
        { transform: "translateX(0)", opacity: 1 },
      ],
      220,
    );
    return;
  }
  const verdict = id === "verdict";
  const heading = stage.querySelector("h1");
  // Optical registration: fast acquisition, small correction, precise landing.
  play(
    heading,
    [
      {
        transform: `translateX(${direction * 24}px) skewX(-1.5deg)`,
        opacity: 0.15,
      },
      { transform: "translateX(-1px) skewX(0)", opacity: 1, offset: 0.72 },
      { transform: "translateX(0)", opacity: 1 },
    ],
    verdict ? 760 : 580,
    verdict ? 120 : 0,
  );
  play(
    stage.querySelector(".eyebrow"),
    [
      { transform: "translateX(-12px)", opacity: 0 },
      { transform: "translateX(0)", opacity: 1 },
    ],
    280,
  );
  for (const [i, node] of [
    ...stage.querySelectorAll(".big-number, .score-number"),
  ].entries()) {
    registerDigits(node, (verdict ? 300 : 100) + i * 60);
  }
  play(
    stage.querySelector(".vocabulary-word"),
    [
      {
        transform: "translateX(24px) skewX(-4deg)",
        clipPath: "inset(0 100% 0 0)",
      },
      {
        transform: "translateX(-2px) skewX(0)",
        clipPath: "inset(0)",
        offset: 0.7,
      },
      { transform: "translateX(0)", clipPath: "inset(0)" },
    ],
    900,
    80,
    mechanical,
  );
  const rows = stage.querySelectorAll(
    ".metric-row, .ledger-row, .class-row, .review-total, .word-chip",
  );
  for (const [i, row] of [...rows].entries()) {
    play(
      row,
      [
        { transform: `translateX(${direction * 18}px)`, opacity: 0 },
        { transform: "translateX(0)", opacity: 1 },
      ],
      420,
      160 + Math.min(i, 8) * 55,
    );
  }
  for (const [i, bar] of [
    ...stage.querySelectorAll(".track i, .month-column .bar"),
  ].entries()) {
    const vertical = bar.classList.contains("bar");
    bar.style.transformOrigin = vertical ? "center bottom" : "left center";
    play(
      bar,
      [
        { transform: vertical ? "scaleY(0.01)" : "scaleX(0.01)" },
        { transform: "scale(1)" },
      ],
      720,
      180 + i * 35,
      out,
    );
  }
  for (const portrait of stage.querySelectorAll(".portrait"))
    lockTarget(portrait, verdict ? 220 : 50);
  play(
    stage.querySelector(".verdict-stamp"),
    [
      { transform: "translateY(-8px) rotate(-1.5deg) scale(1.03)", opacity: 0 },
      { transform: "translateY(0) rotate(0) scale(1)", opacity: 1 },
    ],
    240,
    860,
  );
  const beam = stage.querySelector(".motion-scan");
  play(
    beam,
    [
      { transform: "scaleX(0.01)", opacity: 0 },
      { transform: "scaleX(0.2)", opacity: 0.7, offset: 0.14 },
      { transform: "scaleX(1)", opacity: 0.25, offset: 0.75 },
      { transform: "scaleX(1)", opacity: 0 },
    ],
    700,
    0,
    mechanical,
  );
}

export function animateDialog(dialog) {
  if (reduced.matches || keyboard) return;
  for (const animation of dialog.getAnimations()) animation.cancel();
  play(
    dialog,
    [
      { transform: "translateY(12px) scale(0.99)", opacity: 0.5 },
      { transform: "translateY(0) scale(1)", opacity: 1 },
    ],
    200,
  );
}
