import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
await mkdir("output", { recursive: true });
const browser = await chromium.launch();
const errors = [];
async function open(url, w = 390, h = 844) {
  const page = await browser.newPage({
    viewport: { width: w, height: h },
    hasTouch: w <= 430,
  });
  page.setDefaultTimeout(5000);
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await page.goto(url);
  return page;
}
const click = (p, t) => p.getByText(t, { exact: true }).first().click();
async function checkHover(page, screen) {
  const controls = page.locator(
    "button:enabled:visible, a:visible, .file:visible",
  );
  const appearance = (control) =>
    control.evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      const { transform, filter, boxShadow } = getComputedStyle(el);
      return { x, y, width, height, transform, filter, boxShadow };
    });
  for (const control of await controls.all()) {
    await control.scrollIntoViewIfNeeded();
    const before = await appearance(control);
    await control.hover();
    await control.evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished)),
    );
    assert.deepEqual(
      await appearance(control),
      before,
      screen + " — наведение",
    );
  }
  await page.mouse.move(0, 0);
}
const shot = async (p, n) => {
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      document
        .getAnimations()
        .filter(
          (a) =>
            a.effect.getComputedTiming().endTime !== Infinity &&
            !a.effect.target.closest(".answer-frame"),
        )
        .map((a) => a.finished.catch(() => {})),
    );
  });
  assert.equal(await p.locator(".sky, .spark, .orbit, .bolt").count(), 0);
  assert.equal(
    await p
      .locator(".shell")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(28, 19, 72)",
  );
  const outlined = await p.evaluate(() =>
    [
      ...document.querySelectorAll(
        ".shell, button, .soft, .badge, .card, .result, .dialog, footer, .price, .signal, input, textarea",
      ),
    ]
      .filter((el) => {
        const style = getComputedStyle(el);
        return style.borderWidth !== "0px" || style.backgroundImage !== "none";
      })
      .map((el) => el.className || el.tagName),
  );
  assert.deepEqual(outlined, [], n + " — рамка или градиент");
  const radii = await p.evaluate(() => {
    const radius = (selector) =>
      [...document.querySelectorAll(selector)].map(
        (el) => getComputedStyle(el).borderRadius,
      );
    return {
      controls: radius("button:not(.buzzer), .soft, .badge"),
      panels: radius("footer, .card, .dialog, .result, .photo-picker"),
    };
  });
  assert.ok(
    radii.controls.every((r) => r === "24px"),
    n + " — радиус кнопок",
  );
  assert.ok(
    radii.panels.every((r) => r === "12px"),
    n + " — радиус панелей",
  );
  await p.screenshot({ path: "output/" + n + ".png", fullPage: true });
  await checkHover(p, n);
  console.log(
    n,
    await p.evaluate(() => [
      document.body.scrollWidth,
      document.body.scrollHeight,
    ]),
  );
};
const ready = async (p) => p.locator("button.buzzer.ready").waitFor();
try {
  const tv = await open(process.env.TV || "http://localhost:8787", 1440, 900);
  await tv.getByText("Подключайтесь!").waitFor();
  assert.equal(await tv.locator(".roster-head svg").count(), 0);
  assert.equal(await tv.locator(".roster-head span").innerText(), "0 / 12");
  const dots = tv.locator(".waiting i");
  assert.equal(await dots.count(), 3);
  await tv.waitForFunction(() => {
    const opacity = [...document.querySelectorAll(".waiting i")].map((dot) =>
      Number(getComputedStyle(dot).opacity),
    );
    return opacity[2] > 0.9 && opacity[0] < 0.6;
  });
  await tv.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await dots.first().evaluate((el) => el.getAnimations().length),
    0,
  );
  await tv.emulateMedia({ reducedMotion: "no-preference" });
  const join = await tv.locator(".details a").getAttribute("href");
  assert.equal(new URL(join).port, new URL(tv.url()).port);
  await shot(tv, "tv");
  await tv.setViewportSize({ width: 1280, height: 720 });
  await shot(tv, "tv-wide");
  const hostButton = tv.locator(".host-button");
  const idle = await hostButton.boundingBox();
  await hostButton.hover();
  await tv.mouse.down();
  assert.deepEqual(await hostButton.boundingBox(), idle);
  await tv.mouse.up();
  assert.deepEqual(await hostButton.boundingBox(), idle);
  const host = await open(
    await tv.getByText("Открыть пульт здесь").getAttribute("href"),
  );
  await host.getByText("Подготовка").waitFor();
  const a = await open(join, 360, 760),
    b = await open(join);
  for (const [p, n] of [
    [a, "Маша"],
    [b, "Коля"],
  ]) {
    await p.getByPlaceholder("Введите имя").fill(n);
    if (p === a) {
      await shot(a, "join");
      await a.getByLabel("Фото из галереи").setInputFiles("public/yak.png");
      await a.getByAltText("Фото игрока").waitFor();
    }
    await click(p, "Присоединиться");
    await p.locator(".buzzer").waitFor();
    await tv.locator(".waiting").waitFor({ state: "detached" });
  }
  const avatar = tv.locator(".roster .avatar img");
  await avatar.waitFor();
  const initialURL = await avatar.getAttribute("src");
  await a.reload();
  await a.locator(".profile img").waitFor();
  await a.getByLabel("Изменить фото").click();
  await a.getByLabel("Фото из галереи").setInputFiles("public/win.png");
  await tv.waitForFunction(
    (url) =>
      document.querySelector(".roster .avatar img")?.getAttribute("src") !==
      url,
    initialURL,
  );
  await shot(host, "host");
  for (const [selector, background] of [
    [".host-role", "rgba(0, 0, 0, 0)"],
    [".score-button", "rgb(53, 39, 96)"],
  ]) {
    const element = host.locator(selector);
    assert.equal(await element.locator("svg, .dot").count(), 0);
    assert.equal(
      await element.evaluate((el) => getComputedStyle(el).backgroundColor),
      background,
    );
  }
  await host.getByRole("button", { name: "2 · Счёт" }).tap();
  await host.getByText("Изменить счёт").waitFor();
  await click(host, "Готово");
  await shot(tv, "players");
  await click(host, "Начать игру");
  await tv.locator(".topic").first().waitFor();
  for (const page of [tv, host]) {
    const board = page.locator("section.board");
    const round = board.getByRole("heading", { name: "Раунд 1", exact: true });
    await round.waitFor();
    assert.doesNotMatch(await board.innerText(), /сыграно/i);
    const offset = await board.evaluate(async (el) => {
      await document.fonts.ready;
      await Promise.all(
        el.getAnimations({ subtree: true }).map((a) => a.finished),
      );
      const title = document.createRange();
      title.selectNodeContents(el.querySelector("h2"));
      const { left, right } = title.getBoundingClientRect();
      if (el.closest(".tv")) return (left + right - innerWidth) / 2;
      const cards = [...el.querySelectorAll(".topic button")].map((card) =>
        card.getBoundingClientRect(),
      );
      const first = Math.min(...cards.map((card) => card.left));
      const last = Math.max(...cards.map((card) => card.right));
      return (left + right - first - last) / 2;
    });
    assert.ok(
      Math.abs(offset) < 1,
      page === tv
        ? "Раунд должен быть по центру ТВ"
        : "Раунд должен быть по центру карточек ведущего",
    );
  }
  await shot(tv, "board");
  await tv.getByText("Выбирает Маша", { exact: true }).waitFor();
  await host.getByRole("button", { name: "Пауза", exact: true }).click();
  await tv.locator(".pause-screen").waitFor();
  await a.locator(".pause-screen").waitFor();
  await host.getByRole("button", { name: "Продолжить", exact: true }).click();
  await tv.locator(".pause-screen").waitFor({ state: "detached" });
  await host.getByLabel("Настройки игры").click();
  await host.getByLabel("Эффекты", { exact: false }).fill("45");
  await host.getByLabel("Медиа пакета", { exact: false }).fill("65");
  await tv.waitForFunction(
    () => document.querySelector("audio").volume === 0.65,
  );
  await host.keyboard.press("Escape");
  assert.deepEqual(await tv.locator(".person .nickname").allTextContents(), [
    "Маша",
    "Коля",
  ]);
  assert.equal(await tv.locator(".person:has(.avatar):has(b)").count(), 2);
  await tv.getByRole("button", { name: "Пригласить" }).press("Enter");
  await tv.locator(".bigqr").waitFor();
  assert.equal(
    await tv.getByText("Войти как игрок").getAttribute("href"),
    join,
  );
  await tv.keyboard.press("Escape");
  await tv.locator(".bigqr").waitFor({ state: "hidden" });
  for (const [name, heading] of [
    ["Пульт", "Пульт ведущего"],
    ["Как играть", "Как играть"],
  ]) {
    const button = tv.getByRole("button", { name, exact: true });
    assert.equal((await button.innerText()).trim(), "");
    assert.equal(await button.locator("svg").count(), 1);
    await button.click();
    await tv.getByRole("heading", { name: heading, exact: true }).waitFor();
    await tv.getByRole("button", { name: "Закрыть" }).click();
  }
  await shot(host, "remote");
  await click(host, "100");
  await click(host, "Разрешить отвечать");
  await Promise.all([ready(a), ready(b)]);
  await shot(a, "player");
  await shot(tv, "question");
  await a.getByLabel("Огонь", { exact: true }).tap();
  const bubble = tv
    .locator(".person")
    .filter({ hasText: "Маша" })
    .locator(".reaction");
  await bubble.waitFor();
  assert.equal(await bubble.textContent(), "🔥");
  await tv.waitForFunction(
    () =>
      Number(getComputedStyle(document.querySelector(".reaction")).opacity) ===
      1,
  );
  await tv.screenshot({ path: "output/reaction.png" });
  await ready(a);
  await ready(b);
  await Promise.all(
    [a, b].map((p) => p.locator(".buzzer").dispatchEvent("pointerdown")),
  );
  await host.getByText(/Отвечает/).waitFor();
  await tv.locator(".person.chosen").waitFor();
  await shot(host, "judge");
  const [first, second] = (await a.locator(".buzzer.active").count())
    ? [a, b]
    : [b, a];
  await second.getByRole("button", { name: "Занято" }).waitFor();
  assert.equal(await second.locator(".buzzer").isEnabled(), false);
  await host.locator(".bad").click();
  await ready(second);
  assert.equal(await first.locator(".score strong").innerText(), "-100");
  await host.getByLabel("Отменить вердикт").click();
  await first.locator(".buzzer.active").waitFor();
  assert.equal(await first.locator(".score strong").innerText(), "0");
  await host.locator(".bad").click();
  await ready(second);
  await second.locator(".buzzer").tap();
  await host.locator(".good").click();
  await tv.getByText("Оскар").waitFor();
  await second.reload();
  await second.getByText("Верно!").waitFor();
  assert.equal(await second.locator(".score strong").innerText(), "100");
  await click(host, "Дальше");
  await bubble.waitFor({ state: "detached" });
  await host.locator(".used").waitFor();
  await click(host, "Завершить игру");
  await click(host, "Завершить");
  await tv.getByText("Итоги игры").waitFor();
  await shot(tv, "final");
  const surface = (selector) =>
    tv
      .locator(selector)
      .first()
      .evaluate((el) => {
        const { backgroundColor, boxShadow } = getComputedStyle(el);
        return { backgroundColor, boxShadow };
      });
  assert.deepEqual(await surface(".result"), await surface("nav .icon"));
  await shot(host, "host-final");
  await shot(a, "player-final");
  await click(host, "Играть ещё раз");
  await click(host, "Изменить или загрузить");
  await click(host, "Из текста");
  await host
    .locator("textarea")
    .fill(
      "Тема: Наука\n100 Один плюс один? — Два\nРаунд: Финал\n200 Четыре плюс один? Пять",
    );
  await click(host, "Разобрать текст");
  await shot(host, "editor");
  assert.equal(
    await host.getByLabel("Ответ", { exact: true }).inputValue(),
    "Два",
  );
  await click(host, "Сохранить для игры");
  await click(host, "Начать игру");
  await click(host, "100");
  await click(host, "Показать ответ без баллов");
  await click(host, "Дальше");
  await tv.getByRole("heading", { name: "Финал", exact: true }).waitFor();
  await tv
    .locator(".round-curtain")
    .getByText("Финал", { exact: true })
    .waitFor();
  await click(host, "200");
  await click(host, "Показать ответ без баллов");
  await tv.getByText("Пять").waitFor();
  await click(host, "К итогам");
  await tv.getByText("Итоги игры").waitFor();
  await click(host, "Играть ещё раз");
  await click(host, "Изменить или загрузить");
  await click(host, "Новый банк");
  await host.getByLabel("Вопрос", { exact: true }).fill("Что звучит?");
  await host.getByLabel("Ответ", { exact: true }).fill("Тишина");
  const wav = Buffer.concat([
    Buffer.from(
      "UklGRigAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQQAAAA=",
      "base64",
    ),
    Buffer.alloc(80000, 128),
  ]);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.writeUInt32LE(80000, 40);
  await host
    .locator('input[accept*="audio"]')
    .setInputFiles({ name: "silence.wav", mimeType: "audio/wav", buffer: wav });
  await host.locator("audio").waitFor();
  await click(host, "Сохранить для игры");
  const more = [
    "Соня",
    "Петя",
    "Тимур",
    "Ира",
    "Александр",
    "Денис",
    "Алиса",
    "Паша",
    "Лена",
    "Женя",
  ];
  await tv.evaluate(
    async ({ join, more }) => {
      const code = join.split("/").pop();
      window.extra = more.map((name) => {
        const ws = new WebSocket("ws://" + location.host + "/ws");
        ws.onopen = () =>
          ws.send(JSON.stringify({ name, code, role: "player" }));
        return ws;
      });
    },
    { join, more },
  );
  await tv.getByText("12 / 12").waitFor();
  await shot(tv, "full");
  await click(host, "Начать игру");
  await click(host, "100");
  await tv.waitForFunction(
    () =>
      document.querySelector("audio").currentTime > 0 &&
      document.querySelector("audio").src.includes("/media/"),
  );
  await tv.locator('[data-motion="music"] .tv-motion canvas:visible').waitFor();
  await shot(tv, "music");
  await click(host, "Разрешить отвечать");
  await a.locator(".buzzer").tap();
  await host.locator(".good").waitFor();
  assert.equal(await tv.locator("audio").evaluate((x) => x.paused), true);
  await host.locator(".good").click();
  await click(host, "К итогам");
  await tv.getByText("Итоги игры").waitFor();
  await shot(tv, "ranking");
  await a.getByLabel("Изменить фото").click();
  await a.getByLabel("Удалить фото").click();
  await tv.locator(".result .avatar img").waitFor({ state: "detached" });
  await click(host, "Играть ещё раз");
  await click(host, "Изменить или загрузить");
  await click(host, "Новый банк");
  // Produce a short, silent browser-native WebM test fixture in memory.
  const movie = await tv.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 270;
    const ctx = canvas.getContext("2d");
    const stream = canvas.captureStream(12);
    const rec = new MediaRecorder(stream, {
      mimeType: "video/webm;codecs=vp8",
    });
    const chunks = [];
    rec.ondataavailable = (event) => chunks.push(event.data);
    const done = new Promise((resolve) => (rec.onstop = resolve));
    rec.start();
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = "#147897";
      ctx.fillRect(0, 0, 480, 270);
      ctx.fillStyle = "#ffda46";
      ctx.beginPath();
      ctx.arc(190 + Math.sin(i / 5) * 65, 135, 62, 0, Math.PI * 2);
      ctx.fill();
      await new Promise((resolve) => setTimeout(resolve, 85));
    }
    rec.stop();
    await done;
    stream.getTracks().forEach((t) => t.stop());
    return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
  });
  await host
    .getByLabel("Вопрос", { exact: true })
    .fill("Какая фигура движется?");
  await host.getByLabel("Ответ", { exact: true }).fill("Круг");
  await host.locator('input[accept*="video"]').setInputFiles({
    name: "circle.webm",
    mimeType: "video/webm",
    buffer: Buffer.from(movie),
  });
  await host.locator("video").waitFor();
  await click(host, "Добавить вопрос");
  await host.getByLabel("Вопрос", { exact: true }).fill("Кто на картинке?");
  await host.getByLabel("Ответ", { exact: true }).fill("Як");
  await host.locator('input[accept*="video"]').setInputFiles("public/yak.png");
  await host.locator(".preview").waitFor();
  await click(host, "Сохранить для игры");
  await click(host, "Начать игру");
  await click(host, "100");
  const playing = () =>
    tv.waitForFunction(() => {
      const v = document.querySelector("video");
      return v?.currentTime > 0 && !v.paused;
    });
  await playing();
  await shot(tv, "video");
  await click(host, "Разрешить отвечать");
  await a.locator(".buzzer").tap();
  await host.locator(".bad").waitFor();
  await tv.waitForFunction(() => document.querySelector("video").paused);
  await host.locator(".bad").click();
  await playing();
  await click(host, "Повторить на ТВ");
  await tv.waitForFunction(
    () => document.querySelector("video").currentTime < 0.5,
  );
  await playing();
  await click(host, "Показать ответ без баллов");
  await click(host, "Дальше");
  await click(host, "200");
  await tv.waitForFunction(
    () => document.querySelector(".question img")?.naturalWidth > 0,
  );
  await shot(tv, "image");
  assert.deepEqual(errors, []);
  console.log("PASS");
} finally {
  await browser.close();
}
