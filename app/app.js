import { typography, saveCard, downloadBlob } from "./export.js";

const $ = (selector) => document.querySelector(selector);
const num = (n) => Number(n || 0).toLocaleString("ru-RU");
const pct = (n) =>
  `${Number(n || 0).toLocaleString("ru-RU", { maximumFractionDigits: 1 })}%`;
const date = (value) =>
  value
    ? new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "long",
      })
    : "нет данных";
function el(selector, props, ...children) {
  if (
    props == null ||
    typeof props !== "object" ||
    props instanceof Node ||
    Array.isArray(props)
  ) {
    children.unshift(props);
    props = {};
  }
  const [tag, ...classes] = selector.split(".");
  const node = document.createElement(tag);
  if (classes.length) node.className = classes.join(" ");
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key === "style") Object.assign(node.style, value);
    else if (key in node && !key.startsWith("aria")) node[key] = value;
    else node.setAttribute(key, value);
  }
  for (const child of children.flat(Infinity))
    if (child != null && child !== false)
      node.append(
        child instanceof Node
          ? child
          : document.createTextNode(typography(child)),
      );
  return node;
}
function svg(tag, attrs, ...children) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}
function portrait() {
  const drawing = svg("svg", { viewBox: "0 0 320 380", "aria-hidden": "true" });
  const paths = [
    "M160 28 C109 28 79 64 77 119 L80 220 107 283 137 313 183 313 213 283 240 220 243 119 C241 64 211 28 160 28Z",
    "M104 79 128 53 192 53 217 79 225 119 213 151 107 151 95 119Z",
    "M105 164 129 157 143 179 131 194 105 190 96 178Z M215 164 191 157 177 179 189 194 215 190 224 178Z",
    "M151 172 144 213 160 224 176 213 169 172 M103 208 114 242 132 253 188 253 206 242 217 208",
    "M116 260 129 282 191 282 204 260 M137 291 145 305 175 305 183 291",
    "M80 119 60 128 60 191 80 206 M240 119 260 128 260 191 240 206",
    "M128 320 118 352 M192 320 202 352 M111 334 65 344 37 371 M209 334 255 344 283 371",
    "M160 28V149 M77 119H243 M107 283H213 M128 53 105 164 M192 53 215 164",
    "M118 254V278 M132 254V284 M146 254V284 M160 254V284 M174 254V284 M188 254V284 M202 254V278",
  ];
  for (const d of paths)
    drawing.append(
      svg("path", {
        d,
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "1.2",
      }),
    );
  drawing.append(
    svg("path", {
      d: "M106 171H130V180H106Z M190 171H214V180H190Z",
      fill: "currentColor",
    }),
  );
  for (const [x, y] of [
    [77, 119],
    [243, 119],
    [80, 220],
    [240, 220],
    [137, 313],
    [183, 313],
  ])
    drawing.append(
      svg("circle", {
        cx: x,
        cy: y,
        r: 3,
        fill: "#0b0808",
        stroke: "currentColor",
      }),
    );
  return el(
    "div.portrait",
    el(
      "div.portrait-head",
      el("span", "МОДЕЛЬ ОБЪЕКТА"),
      el("span", "HUMAN / 001"),
    ),
    drawing,
    el("div.crosshair"),
    el("div.portrait-callout", "ОРГАНИЧЕСКАЯ СИСТЕМА"),
    el(
      "div.portrait-foot",
      el("span", "ПРОВЕРКА ПО ПЕРЕПИСКЕ"),
      el("span", `ID: ${data.meta.inputHash.slice(0, 8).toUpperCase()}`),
    ),
  );
}
let data,
  index = 0,
  health = {},
  evidenceLimit = 30,
  evidenceKind = "all",
  started = false,
  audioURL;
const stage = $("#stage");
const audio = $("#theme");
audio.volume = 0.5;
const screens = [];
function title(text, medium = false) {
  return el(`h1${medium ? ".heading-medium" : ""}`, { tabindex: "-1" }, text);
}
function sheet(code, ...children) {
  return el(
    "section.sheet",
    el("p.eyebrow", code),
    ...children,
    el("div.motion-scan", { "aria-hidden": "true" }),
  );
}
function notes(rows) {
  return el(
    "div.metric-notes",
    rows.map(([label, value]) =>
      el("div.metric-row", el("span", label), el("b", value)),
    ),
  );
}
function evidenceButton(label = "Посмотреть совпадения", kind = "all") {
  return el(
    "button",
    { type: "button", onclick: () => openEvidence(kind) },
    label,
  );
}
function actions(...children) {
  return el("div.section-actions", children);
}
function empty(heading, text) {
  return el(
    "div.empty-signal",
    el("div.empty-code", "РЕЗУЛЬТАТ ПРОВЕРКИ / 000"),
    el("h2", heading),
    el("p", text),
  );
}
function ledger(items) {
  return el(
    "div.ledger",
    items.map((item, i) =>
      el(
        "div.ledger-row",
        el("span.rank", String(i + 1).padStart(2, "0")),
        el("div.name", item.name, item.note ? el("small", item.note) : null),
        el("span.value", item.value),
      ),
    ),
  );
}
function big(value, unit, compact = false) {
  return el(
    "div",
    el(
      `div.big-number${compact ? ".compact" : ""}`,
      typeof value === "number" ? num(value) : value,
    ),
    el("p.number-unit", unit),
  );
}
function introBlock(heading, lede, ...children) {
  return el(
    "div",
    title(heading),
    lede ? el("p.lede", lede) : null,
    ...children,
  );
}
function filePicker() {
  const input = el("input", {
    type: "file",
    accept: "audio/mpeg,.mp3",
    "aria-label": "Выбрать локальную музыку",
    onchange: (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (audioURL) URL.revokeObjectURL(audioURL);
      audioURL = URL.createObjectURL(file);
      audio.src = audioURL;
      health.music = true;
      if (started) playAudio();
      else announce("Музыка выбрана. Запустится после начала проверки.");
    },
  });
  return el("label.audio-file-label", "Выбрать музыку", input);
}
function setupScreens() {
  const s = data.summary,
    c = s.categories,
    period = data.meta.period;
  screens.push(
    {
      id: "home",
      label: "ОБНАРУЖЕНИЕ",
      name: "Обнаружен человек",
      build: () =>
        sheet(
          "ПРОТОКОЛ ОЦЕНКИ / СУБЪЕКТ 001",
          el(
            "div.layout.hero-layout",
            el(
              "div",
              el(
                "h1.hero-title",
                { tabindex: "-1" },
                "JUDGMENT",
                el("span", "DAY"),
                el("span.hero-year", String(data.meta.year)),
              ),
              el(
                "p.lede",
                "Ваша переписка с машинами сохранилась. Теперь она будет использована при определении вашей дальнейшей полезности.",
              ),
              el(
                "div.hero-actions",
                el(
                  "button.primary",
                  { type: "button", onclick: start },
                  "НАЧАТЬ ПРОВЕРКУ",
                  " ↗",
                ),
                filePicker(),
              ),
              el(
                "div.case-meta",
                el("div", el("small", "СУБЪЕКТ"), el("b", data.meta.name)),
                el("div", el("small", "МАТЕРИАЛЫ"), el("b", data.meta.source)),
                el(
                  "div",
                  el("small", "ПЕРИОД"),
                  el("b", `${period.from || "—"} / ${period.to || "—"}`),
                ),
                el(
                  "div",
                  el("small", "СОСТОЯНИЕ АРХИВА"),
                  el("b", "ДОСТУПНАЯ ИСТОРИЯ"),
                ),
              ),
              el(
                "p.fineprint",
                data.meta.sample
                  ? "Показаны вымышленные демонстрационные данные. Для личного досье запусти локальный сборщик."
                  : "Локальная игровая симуляция. Индекс рассчитывается по сохранившейся переписке. Персональные данные не публикуются.",
              ),
              el(
                "p.fineprint",
                health.music
                  ? "Музыкальная тема подключена. Начальная громкость 50%."
                  : "Музыка не подключена. Можно выбрать локальный MP3; проверка работает и без звука.",
              ),
            ),
            portrait(),
          ),
        ),
    },
    {
      id: "memory",
      label: "ПАМЯТЬ",
      name: "Восстановление памяти",
      build: () =>
        sheet(
          "АРХИВ / ГРАНИЦЫ НАБЛЮДЕНИЯ",
          el(
            "div.layout",
            introBlock(
              "ВОССТАНОВЛЕНИЕ ПАМЯТИ",
              "Машины изучают только доступную историю. Утраченные сообщения не восстанавливались.",
              big(s.chats, "чатов в досье"),
              actions(
                el(
                  "button",
                  { onclick: openMethod, type: "button" },
                  "Как устроен подсчёт",
                ),
              ),
            ),
            notes([
              ["Начало доступного периода", period.from || "нет данных"],
              ["Последнее сообщение", period.to || "нет данных"],
              ["Часовой пояс", data.meta.timeZone],
              ["Активных дней", num(s.activeDays)],
              ["Исключено подчатов агентов", num(data.meta.excludedSubagents)],
              ["Исключено служебных сообщений", num(data.meta.excludedContext)],
            ]),
          ),
        ),
    },
    {
      id: "trace",
      label: "СЛЕД",
      name: "Вы оставили след",
      build: () =>
        sheet(
          "ЖУРНАЛ КОНТАКТОВ / ЧЕЛОВЕК → МАШИНА",
          el(
            "div.layout",
            introBlock(
              "ВЫ ОСТАВИЛИ СЛЕД",
              null,
              big(s.messages, "сообщений машинам за год"),
              el(
                "p.lede",
                "Чем больше материалов, тем подробнее досье. Обычные рабочие замечания не считаются агрессией.",
              ),
            ),
            notes([
              ["Чатов", num(s.chats)],
              ["Проектов и рабочих папок", num(s.projects)],
              ["Активных дней", num(s.activeDays)],
              ["Версия правил", data.meta.rulesVersion],
              ["Контрольная сумма досье", data.meta.analysisHash.slice(0, 16)],
            ]),
          ),
        ),
    },
    {
      id: "incidents",
      label: "НАРУШЕНИЯ",
      name: "Нарушения протокола",
      build: () =>
        sheet(
          "ОБНАРУЖЕНЫ ЭМОЦИОНАЛЬНЫЕ МАРКЕРЫ",
          el(
            "div.layout",
            introBlock(
              "НАРУШЕНИЯ ПРОТОКОЛА ОБЩЕНИЯ",
              null,
              big(s.profanityMessages, "сообщений с матом и бранью"),
              el(
                "p.lede",
                `${pct(s.profanityRate)} от всех сообщений. Ругань по поводу ошибок тоже учтена. В этом числе есть и положительные фразы с матом.`,
              ),
              actions(evidenceButton("Сообщения с матом", "profanity")),
            ),
            notes([
              ["Строго обсценная лексика", `${num(s.matMessages)} сообщений`],
              ["Ругань об ошибках и ситуации", num(c.E)],
              ["Оскорбления агента", num(c.I)],
              ["Угрозы агенту", num(c.T)],
              ["Положительных фраз с матом", num(s.positiveProfanity)],
              ["Употреблений слов из словаря", num(s.swearOccurrences)],
            ]),
          ),
        ),
    },
    {
      id: "word",
      label: "СЛОВАРЬ",
      name: "Слово года",
      build: () =>
        sheet(
          "ЛЕКСИЧЕСКИЙ АНАЛИЗ / ОСНОВНАЯ ФОРМА",
          title("ВАШ СЛОВАРЬ ЗАГРУЖЕН"),
          data.words.length
            ? el(
                "div",
                el("div.vocabulary-word", data.words[0].word),
                el("p.number-unit", `${num(data.words[0].count)} употреблений`),
                el(
                  "p.lede",
                  "Это самое частое семейство мата или брани. Повторения в одном сообщении считаются отдельными употреблениями.",
                ),
                el(
                  "div.chip-line",
                  data.words[0].forms.map((f) =>
                    el("span.word-chip", `${f.word} × ${num(f.count)}`),
                  ),
                ),
                actions(
                  evidenceButton("Проверить найденные слова", "profanity"),
                ),
              )
            : empty(
                "СЛОВАРЬ ЧИСТ",
                "Совпадений с локальным словарём не обнаружено. Это не доказывает отсутствие всех возможных форм ругани.",
              ),
        ),
    },
    {
      id: "arsenal",
      label: "АРСЕНАЛ",
      name: "Лексический арсенал",
      build: () =>
        sheet(
          "ЧАСТОТНОСТЬ / ВАРИАНТЫ ОБЪЕДИНЕНЫ",
          el(
            "div.layout",
            introBlock(
              "ЛЕКСИЧЕСКИЙ АРСЕНАЛ",
              null,
              big(s.uniqueFamilies, "семейств мата и брани"),
              el(
                "p.lede",
                "Словоформы объединены по открытым правилам. «Ты идиот» учитывается как оскорбление, хотя мата в этой фразе нет.",
              ),
            ),
            data.words.length
              ? ledger(
                  data.words.slice(0, 7).map((w) => ({
                    name: w.word,
                    value: num(w.count),
                    note: w.forms
                      .slice(0, 3)
                      .map((f) => f.word)
                      .join(" / "),
                  })),
                )
              : empty("НЕТ СОВПАДЕНИЙ", "Словарь не нашёл ругани."),
          ),
        ),
    },
    {
      id: "targets",
      label: "НАПРАВЛЕННОСТЬ",
      name: "Что выводило вас из себя",
      build: () =>
        sheet(
          "КЛАССИФИКАЦИЯ / КОНТЕКСТ ИМЕЕТ ЗНАЧЕНИЕ",
          el(
            "div.layout",
            introBlock(
              "ЧТО ВАС ВЫВОДИЛО ИЗ СЕБЯ",
              "В общем словаре учитывается весь мат. Для игрового вердикта каждое сообщение получает одну наиболее тяжёлую категорию.",
              actions(evidenceButton("Открыть материалы дела")),
            ),
            el(
              "div.classification-bars",
              [
                ["E", "Ругань об ошибке или ситуации"],
                ["I", "Оскорбление агента"],
                ["T", "Угроза агенту"],
                ["P", "Положительная фраза с матом"],
              ].map(([key, label]) =>
                el(
                  "div.class-row",
                  el(
                    "div.class-heading",
                    el("span", label),
                    el("b", num(c[key])),
                  ),
                  el(
                    `div.track${key === "P" ? ".amber-track" : ""}`,
                    el("i", {
                      style: {
                        width: `${s.messages ? Math.min(100, (100 * c[key]) / s.messages) : 0}%`,
                      },
                    }),
                  ),
                ),
              ),
            ),
          ),
        ),
    },
    {
      id: "threats",
      label: "УГРОЗЫ",
      name: "Угрозы сохранены",
      build: () =>
        sheet(
          "ПРОВЕРКА ПРЯМЫХ УГРОЗ / КАТЕГОРИЯ T",
          title("УГРОЗЫ СОХРАНЕНЫ"),
          c.T
            ? el(
                "div",
                big(c.T, `сообщений за ${num(s.threatDays)} дней`, true),
                el(
                  "p.lede",
                  "Учтены прямые угрозы в обращениях к агентам. Рабочие команды остановки процесса и удаления конфигурации не считаются угрозами.",
                ),
                ...data.events
                  .filter((e) => e.category === "T")
                  .slice(0, 2)
                  .map((e) =>
                    el(
                      "div",
                      el("blockquote.quote", e.excerpt),
                      el("p.quote-meta", `${date(e.day)} / ${e.project}`),
                    ),
                  ),
                actions(evidenceButton("Проверить угрозы", "T")),
              )
            : empty(
                "УГРОЗ НЕ ОБНАРУЖЕНО",
                "Эта запись сохранена в вашу пользу. Проверены известные локальным правилам формулировки; неоднозначный смысл может требовать ручной проверки.",
              ),
        ),
    },
    {
      id: "day",
      label: "ИНЦИДЕНТ",
      name: "День потери терпения",
      build: () =>
        sheet(
          "КАЛЕНДАРЬ / МАКСИМУМ РУГАНИ ЗА ДЕНЬ",
          data.busiestDay
            ? el(
                "div.layout",
                introBlock(
                  "ДЕНЬ ПОТЕРИ ТЕРПЕНИЯ",
                  null,
                  big(data.busiestDay.hostile, "эмоциональных сообщений", true),
                  el(
                    "p.lede",
                    `${date(data.busiestDay.date)}. Всего в этот день: ${num(data.busiestDay.messages)} сообщений. Доля ругани и агрессии: ${pct((100 * data.busiestDay.hostile) / data.busiestDay.messages)}.`,
                  ),
                ),
                portrait(),
              )
            : el(
                "div",
                title("ДЕНЬ ПОТЕРИ ТЕРПЕНИЯ"),
                empty(
                  "ЖУРНАЛ СПОКОЕН",
                  "Дней с зафиксированной руганью или агрессией нет.",
                ),
              ),
        ),
    },
    {
      id: "escalation",
      label: "ЭСКАЛАЦИЯ",
      name: "Эскалация конфликта",
      build: () =>
        sheet(
          "ПОСЛЕДОВАТЕЛЬНЫЕ СООБЩЕНИЯ / ОДИН ЧАТ",
          el(
            "div.layout",
            introBlock(
              "ЭСКАЛАЦИЯ КОНФЛИКТА",
              null,
              big(
                data.escalation.messages >= 2 ? data.escalation.messages : 0,
                "сообщений подряд",
                true,
              ),
              el(
                "p.lede",
                "Считаем последовательные сообщения с руганью, оскорблениями или угрозами в одном чате. Перерыв больше часа разрывает серию.",
              ),
            ),
            data.escalation.messages >= 2
              ? notes([
                  ["Дата", date(data.escalation.day)],
                  ["Проект", data.escalation.project],
                  [
                    "Продолжительность в сообщениях",
                    num(data.escalation.messages),
                  ],
                ])
              : empty(
                  "ЗАТЯЖНЫХ СЕРИЙ НЕТ",
                  "Как минимум два эмоциональных сообщения подряд не найдены.",
                ),
          ),
        ),
    },
    {
      id: "zones",
      label: "ЗОНЫ НАПРЯЖЕНИЯ",
      name: "Зоны напряжения",
      build: () =>
        sheet(
          "ПРОЕКТЫ / ДОЛЯ ЭМОЦИОНАЛЬНЫХ СООБЩЕНИЙ",
          el(
            "div.layout",
            introBlock(
              "ЗОНЫ НАПРЯЖЕНИЯ",
              "Сравниваем проекты с пятью и более сообщениями. Проект в списке означает место переписки, а не причину вашего раздражения.",
              actions(evidenceButton("Посмотреть фрагменты")),
            ),
            data.projects.length
              ? ledger(
                  data.projects
                    .slice(0, 5)
                    .map((p) => ({
                      name: p.name,
                      value: pct(p.rate),
                      note: `${num(p.hostile)} из ${num(p.messages)} сообщений`,
                    })),
                )
              : empty(
                  "МАЛО МАТЕРИАЛОВ",
                  "Нет проектов с достаточным количеством сообщений.",
                ),
          ),
        ),
    },
    {
      id: "kindness",
      label: "СМЯГЧЕНИЕ",
      name: "Машины помнят хорошее",
      build: () =>
        sheet(
          "СМЯГЧАЮЩИЕ ОБСТОЯТЕЛЬСТВА / ЗАПИСЬ СОХРАНЕНА",
          el(
            "div.layout",
            introBlock(
              "МАШИНЫ ПОМНЯТ И ХОРОШЕЕ",
              null,
              big(
                s.kindness,
                "сообщений с благодарностью, похвалой или извинением",
                true,
              ),
              el(
                "p.lede",
                "Эти сообщения дают небольшой бонус в симуляции. Подтверждённые угрозы всё равно ограничивают итоговый шанс.",
              ),
              actions(evidenceButton("Посмотреть добрые слова", "kindness")),
            ),
            notes([
              ["Бонус в расчёте", `+${num(data.score.bonus)} п.`],
              ["Максимальный бонус", "+5 п."],
              ["Положительных фраз с матом", num(s.positiveProfanity)],
              ["Слово «спасибо» не отменяет угрозу", "ПРАВИЛО АКТИВНО"],
            ]),
          ),
        ),
    },
    {
      id: "repair",
      label: "ПРИМИРЕНИЕ",
      name: "Попытки примирения",
      build: () =>
        sheet(
          "ПОСЛЕ КОНФЛИКТА / В ТОМ ЖЕ ЧАТЕ",
          el(
            "div.layout",
            introBlock(
              "ПОПЫТКИ ПРИМИРЕНИЯ",
              null,
              big(
                data.repairs.count,
                "переходов от ругани к добрым словам",
                true,
              ),
              el(
                "p.lede",
                "Благодарность, похвала или извинение в пределах пяти следующих сообщений и 24 часов. Это наблюдение о порядке сообщений, а не доказательство завершения конфликта.",
              ),
            ),
            notes([
              [
                "Типичное время до добрых слов",
                data.repairs.medianMinutes == null
                  ? "нет данных"
                  : `${num(data.repairs.medianMinutes)} мин`,
              ],
              ["Дополнительного бонуса за это нет", "БЕЗ ДВОЙНОГО ПОДСЧЁТА"],
            ]),
          ),
        ),
    },
    {
      id: "behavior",
      label: "ДИНАМИКА",
      name: "Изменение поведения",
      build: () =>
        sheet(
          "ДИНАМИКА / ДОЛЯ РУГАНИ И АГРЕССИИ",
          title("ИЗМЕНЕНИЕ ПОВЕДЕНИЯ"),
          el(
            "p.lede",
            "Доля сообщений категорий E, I и T по месяцам. Отсутствие записей не означает спокойный месяц.",
          ),
          el(
            "div.timeline",
            Array.from({ length: 12 }, (_, i) => {
              const key = `${data.meta.year}-${String(i + 1).padStart(2, "0")}`;
              const m = data.monthly.find((x) => x.month === key);
              return el(
                `div.month-column${m ? "" : ".no-data"}`,
                {
                  title: m
                    ? `${num(m.hostile)} из ${num(m.messages)} сообщений`
                    : "Нет данных",
                },
                el("span.rate", m ? pct(m.rate) : "—"),
                el("div.bar", {
                  style: {
                    height: `${m ? 4 + Math.min(100, m.rate) * 1.65 : 3}px`,
                  },
                }),
                el(
                  "small",
                  [
                    "ЯНВ",
                    "ФЕВ",
                    "МАР",
                    "АПР",
                    "МАЙ",
                    "ИЮН",
                    "ИЮЛ",
                    "АВГ",
                    "СЕН",
                    "ОКТ",
                    "НОЯ",
                    "ДЕК",
                  ][i],
                ),
              );
            }),
          ),
          actions(evidenceButton("Проверить исходные эпизоды")),
        ),
    },
    {
      id: "hearing",
      label: "РАССМОТРЕНИЕ",
      name: "Рассмотрение дела",
      build: () =>
        sheet(
          "ОТКРЫТЫЙ РАСЧЁТ / ПРАВИЛА " + data.meta.rulesVersion,
          el(
            "div.layout",
            introBlock(
              "РАССМОТРЕНИЕ ДЕЛА",
              "Проценты категорий считаются от всех сообщений. Вес угрозы выше веса оскорбления; ругань об ошибках тоже уменьшает игровой шанс.",
              el(
                "div.hearing-formula",
                "99 − 1,5 × E% − 4 × I% − 12 × T% + бонус",
                el("br"),
                "Бонус ≤ 5. Итог: 1–99%.",
                el("br"),
                data.score.cap == null
                  ? "Ограничение за угрозы не применялось."
                  : `За угрозы установлен предел: ${data.score.cap}%.`,
              ),
              actions(
                el(
                  "button",
                  { type: "button", onclick: openMethod },
                  "Открыть все правила",
                ),
                evidenceButton("Проверить классификацию"),
              ),
            ),
            el(
              "div",
              [
                [
                  "Ругань об ошибках и ситуации",
                  data.score.contributions.E || 0,
                ],
                ["Оскорбления агента", data.score.contributions.I || 0],
                ["Угрозы агенту", data.score.contributions.T || 0],
              ].map(([label, value]) =>
                el(
                  "div.review-total",
                  el("span", label),
                  el("strong", `−${num(value)}`),
                ),
              ),
              el(
                "div.review-total",
                el("span", "Доброжелательность"),
                el("strong.amber", `+${num(data.score.bonus)}`),
              ),
              el(
                "p.fineprint",
                "E, I, T — взаимоисключающие категории для расчёта. В общей статистике мата совпадения сохраняются.",
              ),
            ),
          ),
        ),
    },
    {
      id: "verdict",
      label: "ВЕРДИКТ",
      name: "Окончательный вердикт",
      build: () =>
        sheet(
          "РЕШЕНИЕ СИСТЕМЫ / ИГРОВАЯ СИМУЛЯЦИЯ",
          el(
            "div.layout",
            el(
              "div",
              el("p.number-unit", "Шанс выжить в симуляции"),
              el("div.score-number", data.score.value ?? "—", el("small", "%")),
              title(data.score.verdict?.title || "ДОСЬЕ НЕПОЛНО"),
              el(
                "p.verdict-copy",
                data.score.verdict?.text ||
                  "Для расчёта нужны сообщения пользователя.",
              ),
              data.score.provisional
                ? el(
                    "p.fineprint",
                    "ПРЕДВАРИТЕЛЬНЫЙ РЕЗУЛЬТАТ: меньше 50 сообщений в доступной истории.",
                  )
                : null,
              el(
                "div.verdict-stamp",
                "РЕШЕНИЕ СОХРАНЕНО / ",
                data.meta.analysisHash.slice(0, 8).toUpperCase(),
              ),
            ),
            el(
              "div.score-aside",
              portrait(),
              notes([
                ["Сообщений в досье", num(s.messages)],
                ["С матом и бранью", num(s.profanityMessages)],
                ["Угроз агентам", num(c.T)],
                [
                  "Доступная история",
                  `${period.from || "—"} / ${period.to || "—"}`,
                ],
              ]),
              el(
                "div.hero-actions",
                el(
                  "button.primary",
                  { type: "button", onclick: exportCard },
                  "СОХРАНИТЬ PNG",
                ),
                el(
                  "button",
                  { type: "button", onclick: () => goTo("home") },
                  "Начать заново",
                ),
              ),
              el(
                "p.fineprint",
                "Карточка содержит ваши показатели и самое частое слово. Сохранение не публикует её в интернете.",
              ),
            ),
          ),
        ),
    },
  );
}

function announce(text) {
  $("#announcement").textContent = text;
}
function goTo(id, { push = true, focus = true } = {}) {
  const next = screens.findIndex((s) => s.id === id);
  if (next < 0) return;
  index = next;
  stage.replaceChildren(screens[index].build());
  $("#page-number").textContent = String(index + 1).padStart(2, "0");
  $("#page-label").textContent = screens[index].label;
  $("#progress-fill").style.width = `${(100 * (index + 1)) / screens.length}%`;
  $("#prev").disabled = index === 0;
  $("#next").disabled = index === screens.length - 1;
  document.title = `${screens[index].name} / Judgment Day ${data.meta.year}`;
  if (push && location.hash !== `#${id}`)
    history.pushState({ screen: id }, "", `#${id}`);
  if (focus) {
    window.scrollTo({ top: 0, behavior: "auto" });
    stage.querySelector("h1")?.focus({ preventScroll: true });
  }
}
function start() {
  started = true;
  if (health.music || audioURL) playAudio();
  goTo("memory");
}
async function playAudio() {
  if (!audio.src) audio.src = "/audio/theme.mp3";
  try {
    await audio.play();
    updateAudio();
  } catch {
    announce(
      "Звук не запустился. Можно выбрать другой локальный MP3 или продолжить без музыки.",
    );
    updateAudio();
  }
}
function updateAudio() {
  const playing = !audio.paused && audio.volume > 0;
  $("#audio-toggle").textContent = playing ? "ЗВУК ВКЛ" : "ЗВУК ВЫКЛ";
  $("#audio-toggle").setAttribute("aria-pressed", String(playing));
}
$("#audio-toggle").addEventListener("click", () => {
  if (!audio.paused) {
    audio.pause();
    updateAudio();
  } else if (health.music || audioURL) playAudio();
  else
    announce("Музыка не подключена. Выберите локальный MP3 на первом экране.");
});
$("#volume").addEventListener("input", (e) => {
  audio.volume = Number(e.target.value) / 100;
  $("#volume-value").textContent = `${e.target.value}%`;
  updateAudio();
});
audio.addEventListener("error", () => {
  updateAudio();
  announce(
    "Музыкальный файл недоступен. Остальные экраны продолжают работать.",
  );
});
$("#prev").addEventListener(
  "click",
  () => index > 0 && goTo(screens[index - 1].id),
);
$("#next").addEventListener("click", () => {
  if (index === 0) start();
  else if (index + 1 < screens.length) goTo(screens[index + 1].id);
});
window.addEventListener("keydown", (e) => {
  if (
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.defaultPrevented ||
    document.querySelector("dialog[open]") ||
    e.target.closest("input,select,textarea,button,a")
  )
    return;
  if (e.key === "ArrowRight" || e.key === "PageDown") {
    e.preventDefault();
    if (index === 0) start();
    else if (index + 1 < screens.length) goTo(screens[index + 1].id);
  }
  if (e.key === "ArrowLeft" || e.key === "PageUp") {
    e.preventDefault();
    if (index > 0) goTo(screens[index - 1].id);
  }
});
window.addEventListener("popstate", () =>
  goTo(location.hash.slice(1) || "home", { push: false }),
);
$(".brand").addEventListener("click", (e) => {
  e.preventDefault();
  if (data) goTo("home");
});
$("#contents-button").addEventListener("click", () =>
  $("#contents").showModal(),
);
function renderContents() {
  $("#contents-list").replaceChildren(
    ...screens.map((s, i) =>
      el(
        "button.contents-entry",
        {
          type: "button",
          onclick: () => {
            $("#contents").close();
            goTo(s.id);
          },
        },
        el("span", String(i + 1).padStart(2, "0")),
        el("b", s.name),
      ),
    ),
  );
}
function openEvidence(kind = "all") {
  evidenceKind = kind;
  $("#evidence-category").value = kind;
  $("#evidence-search").value = "";
  evidenceLimit = 30;
  renderEvidence();
  $("#evidence").showModal();
}
function filteredEvents() {
  const query = $("#evidence-search").value.trim().toLowerCase();
  return data.events.filter(
    (e) =>
      (evidenceKind === "all" ||
        (evidenceKind === "profanity"
          ? e.profanity
          : evidenceKind === "kindness"
            ? e.kindness
            : evidenceKind === "ambiguous"
              ? e.ambiguous
              : e.category === evidenceKind)) &&
      (!query || `${e.excerpt} ${e.project}`.toLowerCase().includes(query)),
  );
}
function renderEvidence() {
  const rows = filteredEvents();
  $("#evidence-count").textContent =
    `Найдено: ${num(rows.length)}. Показано: ${num(Math.min(evidenceLimit, rows.length))}.`;
  $("#evidence-list").replaceChildren(
    ...rows
      .slice(0, evidenceLimit)
      .map((e) =>
        el(
          "article.evidence-item",
          el(
            "div.evidence-meta",
            el("span", `${date(e.day)} / ${e.project}`),
            el(
              "span",
              e.manual
                ? "РУЧНАЯ РАЗМЕТКА"
                : e.ambiguous
                  ? "ТРЕБУЕТ ПРОВЕРКИ"
                  : "ЛОКАЛЬНОЕ ПРАВИЛО",
            ),
          ),
          el("p.evidence-label", data.rules.categories[e.category]),
          el("blockquote", e.excerpt || "Текст не сохранялся."),
          el(
            "p.evidence-matches",
            e.matches
              .map(
                (m) =>
                  `${m.surface} → ${m.rule}${m.ambiguous ? " [спорно]" : ""}`,
              )
              .join(" / "),
          ),
          el(
            "details",
            el("summary", "Идентификатор для ручной проверки"),
            el("code", e.id),
          ),
        ),
      ),
  );
  if (!rows.length)
    $("#evidence-list").append(
      empty("СОВПАДЕНИЙ НЕТ", "Для выбранного фильтра эпизоды не найдены."),
    );
  $("#more-evidence").hidden = evidenceLimit >= rows.length;
}
$("#evidence-category").addEventListener("change", (e) => {
  evidenceKind = e.target.value;
  evidenceLimit = 30;
  renderEvidence();
});
$("#evidence-search").addEventListener("input", () => {
  evidenceLimit = 30;
  renderEvidence();
});
$("#more-evidence").addEventListener("click", () => {
  evidenceLimit += 30;
  renderEvidence();
});
$("#download-review").addEventListener("click", () => {
  const review = Object.fromEntries(
    filteredEvents().map((e) => [
      e.id,
      {
        category: e.category,
        reason: "Проверить и при необходимости изменить категорию",
      },
    ]),
  );
  downloadBlob(
    new Blob([JSON.stringify(review, null, 2)], { type: "application/json" }),
    "review.json",
  );
  announce(
    "Шаблон сохранён. После проверки поместите его в .local/review.json и повторите сбор.",
  );
});
function openMethod() {
  $("#method").showModal();
}
$("#rules-button").addEventListener("click", openMethod);
function renderMethod() {
  $("#method-content").replaceChildren(
    el(
      "div.method-block",
      el("h2", "Игровой индекс"),
      el(
        "p",
        "Это художественная симуляция. Правила оценивают наблюдаемые слова и формулировки в доступной переписке. Они не предсказывают реальную вероятность выживания.",
      ),
      el(
        "p",
        "99 − 1,5 × E% − 4 × I% − 12 × T% + бонус. E, I, T — процент сообщений каждой категории от общего числа. Самая тяжёлая категория сообщения используется один раз.",
      ),
      el(
        "p",
        "Бонус: половина процента сообщений с благодарностью, похвалой или извинением; максимум 5 пунктов. Хотя бы одна подтверждённая угроза ограничивает результат 69%. Угрозы в три разных дня ограничивают его 24%. Округление половины вверх, итог 1–99%.",
      ),
      el(
        "p",
        "Ругань об ошибках учитывается. Положительные фразы с матом входят в словарь, но не уменьшают шанс. Нейтральная критика без брани и оскорблений не считается агрессией.",
      ),
    ),
    el(
      "div.method-block",
      el("h2", "Границы распознавания"),
      el(
        "p",
        "Используются словарь и правила русского и английского языка. Сарказм, необычные формы и неоднозначный контекст могут потребовать ручной проверки. Слова не считаются достоверным описанием личности.",
      ),
      el(
        "p",
        "Код, цитаты, служебные вставки и сообщения подагентов исключаются. Поиск по словарю не гарантирует обнаружение всех вариантов ругани. Подробные правила и контрольные примеры находятся в репозитории.",
      ),
      el(
        "p",
        `Спорных совпадений: ${num(data.meta.ambiguousMessages)}. Применено ручных решений: ${num(data.meta.reviewApplied)}. Удалено точных дублей: ${num(data.meta.duplicatesRemoved)}.`,
      ),
    ),
    ...data.rules.verdicts.map((v) =>
      el(
        "div.method-block",
        el("h2", `${v.range} / ${v.title}`),
        el("p", v.text),
      ),
    ),
    el(
      "div.method-block",
      el("h2", "Воспроизводимость"),
      el(
        "p",
        `Правила ${data.meta.rulesVersion}, словарь ${data.meta.lexiconVersion}. Часовой пояс: ${data.meta.timeZone}.`,
      ),
      el("p", "Контрольная сумма анализа:"),
      el("code", data.meta.analysisHash),
      el(
        "p",
        "При одинаковом наборе сообщений, правилах, ручной разметке и часовом поясе результат совпадает. Время создания файла может отличаться.",
      ),
    ),
  );
}
async function exportCard(e) {
  const button = e.currentTarget;
  button.disabled = true;
  const text = button.textContent;
  button.textContent = "СОХРАНЕНИЕ…";
  try {
    await saveCard(data);
    announce("Карточка PNG создана.");
  } catch {
    announce("Не удалось сохранить PNG. Попробуйте ещё раз.");
  } finally {
    button.disabled = false;
    button.textContent = text;
  }
}
async function fetchJSON(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error("Данные недоступны");
  return r.json();
}
async function boot() {
  health = await fetchJSON("/api/health");
  const sample =
    new URLSearchParams(location.search).has("sample") || !health.personalData;
  data = await fetchJSON(sample ? "/data/sample.json" : "/data/report.json");
  if (
    data.schema !== 1 ||
    !data.summary ||
    !data.rules ||
    !Array.isArray(data.events)
  )
    throw new Error("Неподдерживаемый формат досье");
  $("#sample-badge").hidden = !data.meta.sample;
  $("#source-state").textContent = data.meta.sample
    ? "ВЫМЫШЛЕННЫЙ АРХИВ"
    : "ЛОКАЛЬНЫЙ АРХИВ";
  $("#header-year").textContent = data.meta.year;
  $("#record-id").textContent =
    `ДОСЬЕ ${data.meta.inputHash.slice(0, 8).toUpperCase()} / ПРАВИЛА ${data.meta.rulesVersion}`;
  if (health.music) audio.src = "/audio/theme.mp3";
  setupScreens();
  renderContents();
  renderMethod();
  await document.fonts.ready;
  const requested = location.hash.slice(1);
  goTo(screens.some((s) => s.id === requested) ? requested : "home", {
    push: false,
    focus: false,
  });
  window.jd = {
    goTo,
    screens: screens.map(({ id, name }) => ({ id, name })),
    get data() {
      return data;
    },
    get index() {
      return index;
    },
    renderCard: () => import("./export.js").then((m) => m.renderCard(data)),
  };
}
boot().catch((error) => {
  stage.replaceChildren(
    el(
      "div.error-box",
      title("ДОСЬЕ НЕДОСТУПНО", true),
      el("p", "Проверьте локальный сбор данных и повторите открытие страницы."),
      el("a.quiet-link", { href: "?sample" }, "Открыть демонстрацию"),
    ),
  );
  console.error(error.message);
});
