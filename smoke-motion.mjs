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
  await a.locator(".buzzer").waitFor();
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
  await scene("intro");
  for (let i = 0; i < 3; i++) {
    await host.locator(".topic button:enabled").first().click();
    await scene("question", i === 0 ? 460 : 0);
    await click(host, "Разрешить отвечать");
    await a.locator(".buzzer.ready").click();
    await scene("buzz", i === 0 ? 650 : 0);
    if (i < 2) {
      await host.locator(".good").click();
      await scene("correct", i === 1 ? 1150 : 620, String(i + 1));
      if (i === 1) {
        await tv.locator(".roster-fire:visible").waitFor();
        assert.equal(await tv.locator(".person .streak").innerText(), "×2");
      }
    } else {
      await host.locator(".bad").click();
      await scene("wrong", 370);
      await tv.locator(".roster-fire").waitFor({ state: "hidden" });
      assert.equal(await tv.locator(".streak").count(), 0);
      await click(host, "Показать ответ без баллов");
    }
    await click(host, "Дальше");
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
