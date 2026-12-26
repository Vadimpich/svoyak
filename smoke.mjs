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
const shot = async (p, n) => {
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      document.getAnimations().map((a) => a.finished.catch(() => {})),
    );
  });
  const outlined = await p.evaluate(() =>
    [
      ...document.querySelectorAll(
        "button, .soft, .badge, .card, .result, .dialog, footer, .price, .signal, input, textarea",
      ),
    ]
      .filter((el) => {
        const style = getComputedStyle(el);
        return style.borderWidth !== "0px" || style.backgroundImage !== "none";
      })
      .map((el) => el.className || el.tagName),
  );
  assert.deepEqual(outlined, [], n + " — рамка или градиент");
  await p.screenshot({ path: "output/" + n + ".png", fullPage: true });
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
  const join = await tv.locator(".details a").getAttribute("href");
  await shot(tv, "tv");
  await tv.setViewportSize({ width: 1280, height: 720 });
  await shot(tv, "tv-wide");
  await click(tv, "Я ведущий");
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
    await click(p, "Присоединиться");
    await p.locator(".buzzer").waitFor();
  }
  await shot(host, "host");
  await shot(tv, "players");
  await click(host, "Начать игру");
  await tv.locator(".topic").first().waitFor();
  await shot(tv, "board");
  await shot(host, "remote");
  await click(host, "100");
  await click(host, "Разрешить отвечать");
  await Promise.all([ready(a), ready(b)]);
  await shot(a, "player");
  await shot(tv, "question");
  await Promise.all(
    [a, b].map((p) => p.locator(".buzzer").dispatchEvent("pointerdown")),
  );
  await host.getByText(/Отвечает/).waitFor();
  await shot(host, "judge");
  const [first, second] = (await a.locator(".buzzer.active").count())
    ? [a, b]
    : [b, a];
  await host.locator(".bad").click();
  await ready(second);
  assert.equal(await first.locator(".score strong").innerText(), "-100");
  await second.locator(".buzzer").tap();
  await host.locator(".good").click();
  await tv.getByText("Оскар").waitFor();
  await second.reload();
  await second.getByText("Верно!").waitFor();
  assert.equal(await second.locator(".score strong").innerText(), "100");
  await click(host, "Дальше");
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
        const { backgroundColor, borderRadius, boxShadow } =
          getComputedStyle(el);
        return { backgroundColor, borderRadius, boxShadow };
      });
  assert.deepEqual(await surface(".result"), await surface("nav .soft"));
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
  await tv.getByText("Финал").waitFor();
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
  await click(host, "Разрешить отвечать");
  await a.locator(".buzzer").tap();
  await host.locator(".good").waitFor();
  assert.equal(await tv.locator("audio").evaluate((x) => x.paused), true);
  await host.locator(".good").click();
  await click(host, "К итогам");
  await tv.getByText("Итоги игры").waitFor();
  await shot(tv, "ranking");
  assert.deepEqual(errors, []);
  console.log("PASS");
} finally {
  await browser.close();
}
