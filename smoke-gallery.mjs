import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { items } from "./src/motion/gallery/catalog.js";
import { reelTurn, stops, startingReels } from "./src/motion/blitz/slots.js";

for (const [i, from] of startingReels.entries()) {
  // No outcome can affect the path before the server publishes the result.
  for (let t = 0; t <= 3; t += 0.01)
    assert.equal(reelTurn(i, from, 0, t), reelTurn(i, from, i, t));
  for (const to of [0, i]) {
    const turn = (t) => reelTurn(i, from, to, t);
    assert.ok(
      Math.abs(turn(3.0001) - turn(3) - (turn(3) - turn(2.9999))) < 1e-5,
    );
    assert.ok(
      Math.abs(Math.cos(2 * (turn(stops[i] + 2) - (to * Math.PI) / 4)) - 1) <
        1e-7,
    );
  }
}
await mkdir("output", { recursive: true });
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [],
  sockets = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error" || m.text().includes("Не удалось показать сцену"))
    errors.push(m.text());
});
p.on("websocket", (s) => {
  if (new URL(s.url()).pathname === "/ws") sockets.push(s.url());
});
const button = (name) => p.getByRole("button", { name, exact: true });
const scrub = p.getByLabel("Позиция в анимации");
const seek = (t) =>
  scrub.evaluate((el, n) => {
    el.value = n;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, t);
p.setDefaultTimeout(7500);
try {
  await p.goto(
    new URL("/#motion/casino/win", process.env.TV || "http://localhost:8787")
      .href,
  );
  await p.waitForFunction(
    () => +document.querySelector(".scrub input")?.value > 0.1,
  );
  assert.equal(
    await p.locator(".gallery").evaluate((el) => getComputedStyle(el).display),
    "grid",
    "The production gallery must load its own stylesheet",
  );
  await button("Пауза").click();
  const paused = await scrub.inputValue();
  await p.waitForTimeout(100);
  assert.equal(await scrub.inputValue(), paused);
  await seek(0.7);
  await p.screenshot({ path: "output/gallery.png" });
  await p.getByLabel("Скорость").selectOption("0.5");
  await button("Повторить сначала").click();
  await p.waitForFunction(
    () => +document.querySelector(".scrub input").value < 0.5,
  );
  await button("Пауза").click();
  let clips = 0;
  for (const item of items) {
    await p.locator('[data-scene="' + item.id + '"]').click();
    await button("Пауза").click();
    for (const v of item.variants) {
      if (v !== item.variants[0]) {
        if (item.variants.length === 2) await button(v.label).click();
        else await p.getByLabel("Этап анимации").selectOption(v.id);
        await button("Пауза").click();
      }
      assert.equal(new URL(p.url()).hash, "#motion/" + item.id + "/" + v.id);
      for (const amount of [0.2, 0.67, 0.91]) {
        await seek(v.duration * amount);
        assert.equal(await p.locator('[role="alert"]').count(), 0);
      }
      assert.ok((await p.locator(".scene-screen canvas:visible").count()) > 0);
      clips++;
    }
  }
  await button("Следующая сцена").click();
  assert.equal(await p.locator(".scene-heading h2").innerText(), "Казино");
  await p.setViewportSize({ width: 390, height: 844 });
  await button("Пауза").click();
  await seek(0.82);
  await p.screenshot({ path: "output/gallery-phone.png" });
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(sockets, []);
  console.log(
    items.length,
    "scenes,",
    clips,
    "variants, no room connection PASS",
  );
} finally {
  if (errors.length) console.error(errors);
  await browser.close();
}
