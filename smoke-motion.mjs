import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
await mkdir("output", { recursive: true });
const browser = await chromium.launch();
const errors = [];
async function open(url, tv = false) {
  const page = await browser.newPage({
    viewport: tv ? { width: 1280, height: 720 } : { width: 390, height: 844 },
  });
  page.setDefaultTimeout(7500);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" || m.text().includes("Анимации ТВ недоступны"))
      errors.push(m.text());
  });
  await page.goto(url);
  return page;
}
const click = (p, text) =>
  p.getByRole("button", { name: text, exact: true }).click();
try {
  const tv = await open(process.env.TV || "http://localhost:8787", true);
  const join = await tv.locator(".details a").getAttribute("href");
  await tv.locator(".host-button").click();
  const host = await open(
    await tv.getByText("Открыть пульт здесь").getAttribute("href"),
  );
  const a = await open(join);
  await a.getByPlaceholder("Введите имя").fill("Лена");
  await click(a, "Присоединиться");
  const buzzer = a.locator(".buzzer");
  const expectBuzzer = async (label, enabled = false) => {
    await buzzer
      .and(a.getByRole("button", { name: label, exact: true }))
      .waitFor();
    assert.equal(await buzzer.isEnabled(), enabled);
  };
  await expectBuzzer("Ждём старта");
  await tv.locator(".tv-motion").waitFor({ state: "attached" });
  const scene = async (mode, delay = 0, suffix = "") => {
    const canvas = tv.locator(
      '[data-motion="' + mode + '"] .tv-motion canvas:visible',
    );
    await canvas.waitFor();
    assert.deepEqual(errors, []);
    if (delay) {
      await tv.waitForTimeout(delay);
      await tv.screenshot({ path: "output/motion-" + mode + suffix + ".png" });
    }
    console.log(mode, "PASS");
  };
  await click(host, "Начать игру");
  await tv.locator(".grid").waitFor();
  assert.equal(await tv.locator("[data-motion=intro]").count(), 0);
  await tv.waitForFunction(
    () => document.querySelector(".topic button").getAnimations().length === 0,
  );
  await tv.screenshot({ path: "output/motion-board.png" });
  for (let i = 0; i < 3; i++) {
    const landscape = i === 1;
    await a.setViewportSize(
      landscape ? { width: 844, height: 390 } : { width: 390, height: 844 },
    );
    await host.locator(".topic button:enabled").first().click();
    await tv.locator(".question").waitFor();
    if (i === 0) {
      await tv.waitForFunction(() =>
        getComputedStyle(
          document.querySelector(".question"),
        ).clipPath.startsWith("inset"),
      );
      await tv.waitForTimeout(360);
      await tv.screenshot({ path: "output/motion-question-enter.png" });
      await tv.locator(".board").waitFor({ state: "detached" });
      await tv.waitForTimeout(480);
      await tv.screenshot({ path: "output/motion-question.png" });
    }
    await expectBuzzer("Готовьтесь");
    const position = await buzzer.boundingBox();
    assert.ok(position.width >= (landscape ? 200 : 320));
    assert.equal(position.width, position.height);
    await click(host, "Разрешить отвечать");
    await expectBuzzer("ЖМИ!", true);
    assert.deepEqual(await buzzer.boundingBox(), position);
    await tv.locator(".answer-frame rect").waitFor();
    if (i === 0) {
      await tv.waitForTimeout(1300);
      await tv.screenshot({ path: "output/motion-open.png" });
      await click(host, "Пауза");
      await tv.locator(".pause-screen").waitFor();
      const frozen = await tv.locator(".buzz-time").textContent();
      await tv.waitForTimeout(1150);
      assert.equal(await tv.locator(".buzz-time").textContent(), frozen);
      await click(host, "Продолжить");
      await tv.getByText("Время вышло").waitFor({ timeout: 11500 });
      assert.equal(await tv.locator(".answer-frame").count(), 0);
      await expectBuzzer("Время вышло");
      await click(host, "Дать ещё 10 секунд");
      await tv.locator(".answer-frame rect").waitFor();
      console.log("timeout, pause and reopen PASS");
    }
    await a.locator(".buzzer.ready").click();
    await expectBuzzer("Отвечайте!");
    await scene("buzz", i === 0 ? 1400 : 0);
    assert.equal(await tv.locator(".answer-frame").count(), 0);
    if (i === 0) {
      await tv.locator(".tv-motion").waitFor({ state: "hidden" });
      await tv.getByText("Отвечает Лена").waitFor();
    }
    if (i < 2) {
      await host.locator(".good").click();
      await scene("correct", i === 1 ? 1450 : 1200, String(i + 1));
      if (i === 1) {
        await tv.locator(".roster-fire:visible").waitFor();
        assert.equal(await tv.locator(".person .streak").innerText(), "×2");
      }
    } else {
      await host.locator(".bad").click();
      await expectBuzzer("Неверно");
      await scene("wrong", 1100);
      assert.equal(await tv.locator(".answer-frame").count(), 0);
      await tv.locator(".answer-frame rect").waitFor();
      assert.equal(await tv.locator(".buzz-time").textContent(), "10 с");
      await expectBuzzer("Вы уже отвечали");
      await tv.locator(".roster-fire").waitFor({ state: "hidden" });
      assert.equal(await tv.locator(".streak").count(), 0);
      await click(host, "Показать ответ без баллов");
    }
    await click(host, "Дальше");
    await tv.locator(".topic .used").first().waitFor();
    assert.equal(
      (await tv.locator(".topic .used").allTextContents()).join("").trim(),
      "",
    );
    if (i === 2) {
      await tv.waitForTimeout(1300);
      await tv.screenshot({ path: "output/motion-used.png" });
    }
  }
  await click(host, "Завершить игру");
  await click(host, "Завершить");
  await scene("final", 1800);
  await tv.emulateMedia({ reducedMotion: "reduce" });
  await tv.locator(".tv-motion").waitFor({ state: "hidden" });
  await tv.getByText("Итоги игры").waitFor();
  for (const phone of [a, host]) {
    assert.equal(await phone.locator(".tv-motion").count(), 0);
    assert.equal(
      await phone.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .some((r) => r.name.includes("TvMotion")),
      ),
      false,
    );
  }
  assert.deepEqual(errors, []);
  console.log("TV motion, streaks and reduced motion PASS");
} finally {
  if (errors.length) console.error(errors);
  await browser.close();
}
