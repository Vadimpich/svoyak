import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
await mkdir("output", { recursive: true });
const browser = await chromium.launch();
const errors = [];
const page = async (url, tv = false) => {
  const p = await browser.newPage({
    viewport: tv ? { width: 1280, height: 720 } : { width: 390, height: 844 },
    hasTouch: !tv,
  });
  p.setDefaultTimeout(5800);
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.on("console", (m) => {
    if (m.text().includes("Анимации ТВ недоступны")) errors.push(m.text());
  });
  await p.goto(url);
  return p;
};
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
const shot = async (p, id) => {
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    );
  });
  await p.screenshot({ path: "output/party-" + id + ".png", fullPage: true });
};
try {
  const tv = await page(process.env.TV || "http://localhost:8787", true);
  const join = await tv.locator(".details a").getAttribute("href");
  await tv.locator(".host-button").click();
  const host = await page(
    await tv.getByText("Открыть пульт здесь").getAttribute("href"),
  );
  const h = (name) => click(host, name);
  const start = async (name) => {
    await h("Запустить событие");
    const modal = host.getByRole("dialog");
    await modal.getByRole("button", { name, exact: true }).click();
    const panel = tv.locator(".event-panel");
    await panel.waitFor();
    const mode = await panel.getAttribute("data-event");
    await tv
      .locator('[data-motion="' + mode + '"] .tv-motion canvas:visible')
      .first()
      .waitFor();
  };
  const respond = async () => {
    await h("Разрешить отвечать");
    await host
      .getByRole("button", { name: /Ответить за/ })
      .first()
      .click();
    await host.locator(".good").click();
    await host.locator(".event-result").waitFor();
  };
  await start("Проклятие");
  await h("Выйти из демо");
  await host.getByText("Подготовка").waitFor();
  await h("Начать игру");
  await shot(host, "board");
  await h("Запустить событие");
  await shot(host, "launcher");
  await host
    .getByRole("dialog")
    .getByRole("button", { name: "Закрыть" })
    .click();
  const titles = [
    "Проклятие",
    "Бомба",
    "Царь горы",
    "Горячий стул",
    "Налоговая",
    "Обмен судьбами",
    "Кот в мешке",
    "Казино",
    "Подложить свинью",
  ];
  for (const name of titles) {
    await start(name);
    await tv.getByText("ДЕМО").waitFor();
    if (name === "Проклятие") await shot(tv, "curse");
    if (name === "Налоговая") await h("Разделить баллы");
    else if (name === "Обмен судьбами" || name === "Подложить свинью") {
      await host.getByLabel("Соперник").selectOption({ index: 1 });
      if (name === "Обмен судьбами") await h("Бросить монету");
      else {
        await host.getByLabel("Тема").selectOption({ index: 1 });
        await h("Вызвать на дуэль");
        await respond();
      }
    } else if (name === "Кот в мешке") await h("Открыть мешок");
    else if (name === "Казино") await host.getByText(/и крутить/).click();
    else {
      await h("Открыть вопрос");
      await respond();
      if (name === "Горячий стул") {
        await h("Дальше");
        await host.getByText("Рискнуть").waitFor();
        await shot(host, "chair");
        await h("Рискнуть");
        await respond();
        await h("Дальше");
        await h("Забрать 300");
      }
      if (name === "Бомба") {
        await h("Дальше");
        await h("Разрешить отвечать");
        await h("Взорвать бомбу");
      }
    }
    await tv.locator(".event-result").waitFor();
    await tv
      .locator("[data-motion] .tv-motion canvas:visible")
      .first()
      .waitFor();
    if (name === "Налоговая") await shot(tv, "tax");
    await h("Дальше");
    await host.locator("section.board").waitFor();
    await tv.locator("section.board").waitFor();
    assert.equal(await host.locator(".topic .used").count(), 0);
    assert.equal(await tv.locator(".person").count(), 0);
    console.log("demo", name, "PASS");
  }
  const a = await page(join),
    b = await page(join);
  for (const [p, n] of [
    [a, "Аня"],
    [b, "Олег"],
  ]) {
    await p.getByPlaceholder("Введите имя").fill(n);
    await click(p, "Присоединиться");
    await p.locator(".buzzer").waitFor();
  }
  await host.getByText("2 · Счёт").waitFor();
  await start("Царь горы");
  await h("Открыть вопрос");
  await h("Разрешить отвечать");
  await a.locator(".buzzer.ready").tap();
  await host.locator(".good").click();
  await h("Дальше");
  await host.locator(".topic .used").waitFor();
  await start("Налоговая");
  await h("Разделить баллы");
  await tv.locator('[data-outcome="taxed"]').waitFor();
  const before = await tv.locator(".person b").allTextContents();
  await h("Дальше");
  await h("Запустить событие");
  await h("Демо");
  await h("Налоговая");
  await h("Разделить баллы");
  await h("Дальше");
  await tv.locator("section.board").waitFor();
  await host.locator("section.board").waitFor();
  assert.deepEqual(await tv.locator(".person b").allTextContents(), before);
  assert.equal(await host.locator(".topic .used").count(), 1);
  assert.deepEqual(errors, []);
  console.log("Live launch and demo isolation PASS");
} finally {
  await browser.close();
}
