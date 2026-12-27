import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
await mkdir("output", { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1540, height: 890 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(10000);
const screen = (name) => page.frameLocator('iframe[title="' + name + '"]');
const tv = screen("Телевизор"),
  host = screen("Ведущий"),
  player = screen("Игрок");
const button = (where, name) =>
  where.getByRole("button", { name, exact: true });
try {
  await page.goto(
    new URL("/#demo", process.env.TV || "http://localhost:8787").href,
  );
  await page.locator(".participant .device-label img").waitFor();
  await button(page, "Пауза").click();
  assert.equal(await page.locator("iframe").count(), 3);
  const photo = await player.locator(".profile img").getAttribute("src");
  assert.match(photo, /^\/avatar\//);
  assert.equal(await tv.locator(".person img").getAttribute("src"), photo);
  const code = await tv.locator(".digits").innerText();
  await host.getByText("Комната " + code.trim()).waitFor();
  await button(page, "Увеличить · Игрок").click();
  await page.locator(".participant.enlarged").waitFor();
  await button(page, "Свернуть · Игрок").click();
  await button(host, "Начать игру").click();
  await host
    .locator(".topic")
    .filter({ hasText: "Космос" })
    .getByText("200")
    .click();
  await host.getByText("Меркурий").waitFor();
  assert.equal(await tv.getByText("Меркурий").count(), 0);
  assert.equal(await player.getByText("Меркурий").count(), 0);
  await button(host, "Разрешить отвечать").click();
  await player.locator(".buzzer.ready").waitFor();
  await button(page, "Автопоказ").click();
  await tv.locator(".tv:not([data-motion]) .live").waitFor();
  await page.screenshot({
    path: "output/three-screens.png",
    animations: "disabled",
  });
  await player.locator(".buzzer").click();
  await button(page, "Автопоказ").waitFor();
  await tv.getByText("Отвечает Маша").waitFor();
  await host.locator(".good").click();
  await player.locator(".score strong").getByText("200").waitFor();
  await tv.getByText("Меркурий").waitFor();
  await button(player, "Огонь").click();
  await tv.locator(".reaction").waitFor();
  await button(page, "Автопоказ").click();
  await player
    .locator('[data-event="casino"][data-stage="offer"]')
    .waitFor({ timeout: 15000 });
  await tv.locator('[data-stage="spinning"]').waitFor();
  await tv.locator('[data-stage="result"]').waitFor();
  await button(page, "Ещё раз").waitFor({ timeout: 15000 });
  for (const display of [tv, host, player])
    await display.getByText("Итоги игры").waitFor();
  await button(page, "Ещё раз").click();
  await page.locator(".participant .device-label img").waitFor();
  assert.notEqual(await tv.locator(".digits").innerText(), code);
  await button(page, "Пауза").click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll(".viewport")].every(
          (el) => el.getBoundingClientRect().bottom <= innerHeight,
        ),
    ),
  );
  assert.equal(
    await page.evaluate(
      () =>
        Object.keys(localStorage).filter((k) => k.startsWith("svoyak-")).length,
    ),
    0,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Three screens, avatar, controls, score, reaction, casino, final, restart and mobile PASS",
  );
} finally {
  await browser.close();
}
