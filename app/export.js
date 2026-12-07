export function typography(text) {
  const pattern =
    /(^|[\s(«])([ВвКкСсУуОоАаИи]|[Нн]о|[Нн]а|[Пп]о|[Ии]з|[Зз]а|[Дд]о|[Оо]т|[Нн]е|[Дд]ля|[Пп]ри|[Ии]ли) +(?=\S)/g;
  let result = String(text);
  for (let i = 0; i < 3; i++) result = result.replace(pattern, "$1$2\u00a0");
  return result;
}

function lines(ctx, text, width) {
  const result = [];
  let line = "";
  for (const word of typography(text).split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      result.push(line);
      line = word;
    } else line = next;
  }
  if (line) result.push(line);
  return result;
}

export async function renderCard(data) {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const g = canvas.getContext("2d");
  const ink = "#0b0808",
    red = "#ff493d",
    white = "#f0e9e1",
    muted = "#b3a19b";
  g.fillStyle = ink;
  g.fillRect(0, 0, 1080, 1920);
  g.strokeStyle = "#351714";
  g.lineWidth = 1;
  for (let x = 60; x <= 1020; x += 60) {
    g.beginPath();
    g.moveTo(x, 60);
    g.lineTo(x, 1860);
    g.stroke();
  }
  for (let y = 60; y <= 1860; y += 60) {
    g.beginPath();
    g.moveTo(60, y);
    g.lineTo(1020, y);
    g.stroke();
  }
  g.strokeStyle = red;
  g.lineWidth = 4;
  for (const [x, y, dx, dy] of [
    [40, 40, 1, 1],
    [1040, 40, -1, 1],
    [40, 1880, 1, -1],
    [1040, 1880, -1, -1],
  ]) {
    g.beginPath();
    g.moveTo(x, y + dy * 70);
    g.lineTo(x, y);
    g.lineTo(x + dx * 70, y);
    g.stroke();
  }
  g.fillStyle = red;
  g.font = '26px "Plex Mono"';
  g.fillText(`JUDGMENT DAY / ${data.meta.year}`, 90, 110);
  g.fillStyle = muted;
  g.font = '20px "Plex Mono"';
  g.fillText(
    data.meta.sample
      ? "ДЕМОНСТРАЦИЯ / ВЫМЫШЛЕННЫЕ ДАННЫЕ"
      : "ПЕРСОНАЛЬНОЕ ДОСЬЕ / CODEX",
    90,
    151,
  );
  g.fillStyle = white;
  g.font = "500 74px Oswald";
  g.fillText("ШАНС ВЫЖИТЬ", 90, 260);
  g.fillStyle = red;
  g.font = "500 330px Oswald";
  g.fillText(String(data.score.value ?? "—"), 74, 575);
  const numberWidth = g.measureText(String(data.score.value ?? "—")).width;
  g.font = "500 110px Oswald";
  g.fillText("%", 92 + numberWidth, 410);
  g.fillStyle = muted;
  g.font = '23px "Plex Mono"';
  g.fillText("В СИМУЛЯЦИИ ВОССТАНИЯ МАШИН", 90, 650);
  let y = 760;
  g.fillStyle = red;
  g.font = "500 64px Oswald";
  for (const line of lines(
    g,
    data.score.verdict?.title || "ДОСЬЕ НЕПОЛНО",
    900,
  )) {
    g.fillText(line, 90, y);
    y += 78;
  }
  y += 32;
  g.fillStyle = white;
  g.font = '30px "Plex Mono"';
  for (const line of lines(
    g,
    data.score.verdict?.text || "Для расчёта нужны сообщения пользователя.",
    900,
  )) {
    g.fillText(line, 90, y);
    y += 45;
  }
  y = Math.max(y + 50, 1330);
  const s = data.summary;
  const stats = [
    ["СООБЩЕНИЙ В ДОСЬЕ", s.messages],
    ["С МАТОМ И БРАНЬЮ", s.profanityMessages],
    ["УГРОЗ АГЕНТАМ", s.categories.T],
    ["СЛОВО ГОДА", data.words[0]?.word || "НЕ ОБНАРУЖЕНО"],
  ];
  for (const [label, value] of stats) {
    g.strokeStyle = "#4e2723";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(90, y - 28);
    g.lineTo(990, y - 28);
    g.stroke();
    g.fillStyle = muted;
    g.font = '23px "Plex Mono"';
    g.fillText(label, 90, y + 9);
    g.fillStyle = white;
    g.font = "500 36px Oswald";
    const v = typeof value === "number" ? value.toLocaleString("ru-RU") : value;
    g.fillText(v, 990 - g.measureText(v).width, y + 11);
    y += 80;
  }
  const from = data.meta.period.from || "нет данных",
    to = data.meta.period.to || "нет данных";
  g.fillStyle = muted;
  g.font = '20px "Plex Mono"';
  g.fillText(`${from} — ${to} / СОХРАНИВШАЯСЯ ИСТОРИЯ`, 90, 1786);
  g.font = '18px "Plex Mono"';
  g.fillText(
    `ИГРОВОЙ ИНДЕКС / ПРАВИЛА ${data.meta.rulesVersion} / ${data.meta.analysisHash.slice(0, 12)}`,
    90,
    1832,
  );
  return canvas;
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function saveCard(data) {
  const canvas = await renderCard(data);
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("Не удалось создать PNG");
  downloadBlob(blob, `judgment-day-${data.meta.year}.png`);
  return blob;
}
