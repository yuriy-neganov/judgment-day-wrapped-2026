// Decorative pseudo-code only. Never reads messages or influences the report.
const pick = (items) => items[Math.floor(Math.random() * items.length)];
const hex = (length = 8) =>
  Array.from({ length }, () => pick("0123456789ABCDEF")).join("");
const decimal = () => (Math.random() * 2 - 1).toFixed(6);
const register = () =>
  `r${Math.floor(Math.random() * 32)
    .toString()
    .padStart(2, "0")}`;
const op = () => pick(["XOR", "LOAD", "CMP", "SHIFT", "PUSH", "READ", "MOV"]);
const makeLine = () =>
  pick([
    () => `0x${hex()}  ${op().padEnd(5)} ${register()}, 0x${hex(4)}`,
    () => `  buffer[0x${hex(3)}] ^= 0x${hex(8)};`,
    () => `  vec3(${decimal()}, ${decimal()}, ${decimal()});`,
    () => `  if (${register()} & 0x${hex(2)}) { return ${register()}; }`,
    () => `  bus.write(0x${hex()}, ${register()});`,
    () => `  frame.ptr += ${Math.floor(Math.random() * 64) * 16};`,
    () =>
      `${hex(4)}  ${hex(2)} ${hex(2)} ${hex(2)} ${hex(2)}  ${hex(2)} ${hex(2)} ${hex(2)} ${hex(2)}`,
    () => `  matrix[${Math.floor(Math.random() * 16)}] = ${decimal()};`,
    () => `  ${register()} = rotate(${register()}, 0x${hex(2)});`,
    () =>
      `// ${pick(["FRAME", "BUS", "BUFFER", "VECTOR", "SECTOR"])} ${hex(8)} : ${hex(4)}`,
    () => "  }",
    () => `  for (int i = 0; i < 0x${hex(2)}; ++i) {`,
  ])();

export function initTerminal() {
  const root = document.querySelector("#background-terminal");
  const button = document.querySelector("#terminal-toggle");
  if (!root || !button) return;
  const feeds = [...root.querySelectorAll(".terminal-feed")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const desktop = matchMedia("(min-width: 761px)");
  const animations = new Map();
  let paused = false;
  let timer;
  const lineHeight = 18;
  const row = () => {
    const node = document.createElement("span");
    node.textContent = makeLine();
    return node;
  };
  function fill() {
    const count = Math.min(160, Math.ceil(innerHeight / lineHeight) + 3);
    for (const feed of feeds) {
      while (feed.children.length < count) feed.append(row());
      while (feed.children.length > count + 2) feed.firstElementChild.remove();
    }
  }
  const running = () => !paused && !reduced.matches && !document.hidden;
  function schedule() {
    clearTimeout(timer);
    if (running()) timer = setTimeout(tick, 650 + Math.random() * 650);
  }
  function tick() {
    if (!running()) return;
    for (const [i, feed] of feeds.entries()) {
      if (i && !desktop.matches) continue;
      if (animations.has(feed)) continue;
      const count = Math.random() > 0.85 ? 2 : 1;
      for (let n = 0; n < count; n++) feed.append(row());
      if (!feed.animate) {
        for (let n = 0; n < count; n++) feed.firstElementChild.remove();
        continue;
      }
      const animation = feed.animate(
        [
          { transform: "translateY(0)" },
          { transform: `translateY(-${count * lineHeight}px)` },
        ],
        {
          duration: 360,
          easing: "cubic-bezier(0.23, 1, 0.32, 1)",
          fill: "forwards",
        },
      );
      animations.set(feed, animation);
      animation.onfinish = () => {
        for (let n = 0; n < count; n++) feed.firstElementChild.remove();
        animation.cancel();
        animations.delete(feed);
      };
    }
    schedule();
  }
  function sync() {
    clearTimeout(timer);
    const label = paused
      ? "Запустить фоновый терминал"
      : "Остановить фоновый терминал";
    button.setAttribute("aria-label", label);
    button.title = label;
    button.hidden = reduced.matches;
    button.querySelector(".terminal-pause").toggleAttribute("hidden", paused);
    button.querySelector(".terminal-play").toggleAttribute("hidden", !paused);
    root.dataset.paused = String(paused || reduced.matches || document.hidden);
    for (const animation of animations.values()) {
      if (running()) animation.play();
      else animation.pause();
    }
    schedule();
  }
  button.addEventListener("click", () => {
    paused = !paused;
    sync();
  });
  reduced.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  desktop.addEventListener("change", sync);
  window.addEventListener("resize", fill);
  fill();
  sync();
}
