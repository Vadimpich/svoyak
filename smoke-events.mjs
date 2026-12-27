import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
await mkdir("output", { recursive: true });
const browser = await chromium.launch();
const errors = [];
const click = (p, text) => p.getByText(text, { exact: true }).first().click();
const shot = async (p, name) => {
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    );
  });
  await p.screenshot({ path: "output/" + name + ".png", fullPage: true });
};
async function open(url, screen = false) {
  const p = await browser.newPage({
    viewport: screen
      ? { width: 1280, height: 720 }
      : { width: 390, height: 844 },
    hasTouch: !screen,
  });
  p.setDefaultTimeout(6500);
  p.on("pageerror", (err) => errors.push(err.message));
  await p.goto(url);
  return p;
}
async function run(kind, label) {
  const tv = await open(process.env.TV || "http://localhost:8787", true);
  const join = await tv.locator(".details a").getAttribute("href");
  await tv.locator(".host-button").click();
  const host = await open(
    await tv.getByText("Открыть пульт здесь").getAttribute("href"),
  );
  await click(host, "Случайные события");
  const button = host.getByRole("button", { name: label, exact: true });
  await button.click();
  await host.locator('[aria-pressed="true"]').waitFor();
  assert.equal(await button.getAttribute("aria-pressed"), "true");
  const a = await open(join),
    b = await open(join);
  for (const [p, n] of [
    [a, "Маша"],
    [b, "Коля"],
  ]) {
    await p.getByPlaceholder("Введите имя").fill(n);
    await click(p, "Присоединиться");
    await p.locator(".buzzer").waitFor();
  }
  if (kind === "cat") await shot(host, "event-settings");
  await click(host, "Начать игру");
  let ordinary = 0;
  for (let i = 0; i < 5; i++) {
    await host.locator(".topic button:enabled").first().click();
    if (i === 0) {
      await click(host, "Разрешить отвечать");
      await a.locator(".buzzer.ready").tap();
      await host.locator(".good").click();
    } else await click(host, "Показать ответ без баллов");
    await click(host, "Дальше");
    ordinary++;
    await host.locator("section.board, .event-panel").waitFor();
    if (await host.locator(".event-panel").count()) break;
  }
  assert.ok(ordinary >= 2 && ordinary <= 5);
  await tv.locator('[data-event="' + kind + '"]').waitFor();
  await Promise.all([a, b].map((p) => p.locator(".event-panel").waitFor()));
  const [actor, other] = (await a.getByText(/Ваш ход/).count())
    ? [a, b]
    : [b, a];
  assert.equal(await other.getByText("Пропустить").count(), 0);
  await shot(actor, kind + "-offer");
  await shot(tv, kind + "-tv");
  if (kind === "pig") {
    await actor.getByLabel("Соперник").selectOption({ index: 1 });
    await actor.getByLabel("Тема").selectOption({ index: 1 });
    await click(actor, "Вызвать на дуэль");
    await tv.locator('[data-stage="challenge"]').waitFor();
    await shot(tv, "pig-challenge");
    await click(host, "Разрешить отвечать");
    await other.locator(".buzzer.ready").waitFor();
    assert.ok(await actor.locator(".buzzer").isDisabled());
    await other.locator(".buzzer").tap();
    await host.locator(".good").click();
    await tv.locator('[data-outcome="right"]').waitFor();
    const totals = await tv.locator(".person b").allTextContents();
    assert.equal(
      totals.map(Number).reduce((a, b) => a + b),
      100,
    );
  } else if (kind === "casino") {
    const input = actor.getByRole("spinbutton");
    await input.fill("101");
    assert.ok(await actor.getByText(/и крутить/).isDisabled());
    await input.fill("50");
    await actor.getByText(/и крутить/).click();
    await tv.locator('[data-stage="spinning"]').waitFor();
    await actor.reload();
    await actor.locator('[data-stage="spinning"]').waitFor();
    await tv.locator(".event-result").waitFor();
    assert.ok(
      ["50", "550"].includes(await tv.locator(".person b").first().innerText()),
    );
  } else await click(actor, "Открыть мешок");
  await tv.locator(".event-result").waitFor();
  await actor.locator(".event-result").waitFor();
  await shot(tv, kind + "-result");
  await shot(actor, kind + "-phone");
  await click(host, "Дальше");
  await tv.locator("section.board").waitFor();
  await host.locator("section.board").waitFor();
  assert.equal(
    await tv.locator(".topic .used").count(),
    ordinary + (kind === "pig" ? 1 : 0),
  );
  assert.equal(
    await tv.locator(".topic .used").count(),
    await host.locator(".topic .used").count(),
  );
  await Promise.all([a, b, tv, host].map((p) => p.close()));
  console.log(kind, "PASS");
}
try {
  await run("cat", "Кот в мешке");
  await run("casino", "Казино");
  await run("pig", "Подложить свинью");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
