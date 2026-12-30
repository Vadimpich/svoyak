import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { pockets } from "./src/motion/blitz/wheel.js";
assert.equal(new Set(pockets).size, 37);
await mkdir("output", { recursive: true });
const browser = await chromium.launch();
const errors = [];
async function open(url, width = 390, height = 844) {
  const p = await browser.newPage({ viewport: { width, height } });
  p.on("pageerror", (err) => errors.push(err.message));
  p.on("console", (m) => {
    if (m.type() === "error" || m.text().includes("Рулетка без WebGL"))
      errors.push(m.text());
  });
  p.setDefaultTimeout(7500);
  await p.goto(url);
  return p;
}
const click = (p, t) => p.getByRole("button", { name: t, exact: true }).click();
const shot = async (p, n) => {
  await p.waitForTimeout(300);
  await p.screenshot({ path: "output/roulette-" + n + ".png" });
};
const url = process.env.TV || "http://127.0.0.1:8787";
try {
  const tv = await open(url, 1280, 720);
  const join = await tv.locator(".details a").getAttribute("href");
  await tv.locator(".host-button").click();
  const h = await open(
    await tv.getByText("Открыть пульт здесь").getAttribute("href"),
    1280,
    720,
  );
  const launch = async () => {
    await click(h, "Запустить событие");
    await click(h, "Рулетка");
  };
  const bet = async (p, color, n) => {
    await p.locator(".choices ." + color).click();
    await p.locator(".roulette input").fill(String(n));
    await p.locator(".roulette form .primary").click();
    await p.getByText("Ставка принята").waitFor();
  };
  await launch();
  await bet(h, "zero", 70);
  await h.locator(".roulette select").selectOption({ index: 1 });
  await bet(h, "red", 125);
  await click(h, "Крутить рулетку");
  await tv.locator('[data-stage="spinning"]').waitFor();
  await click(h, "Выйти из демо");
  await tv.locator(".hero").waitFor();
  const ps = [];
  for (const name of ["Маша", "Вадим", "Антон"]) {
    const p = await open(join, 360, 760);
    ps.push(p);
    await p.getByPlaceholder("Введите имя").fill(name);
    await click(p, "Присоединиться");
    await p.locator(".buzzer").waitFor();
  }
  await h.locator(".score-button").click();
  for (let i = 0; i < 3; i++) {
    await h.getByLabel("Прибавить").nth(i).click();
    await h.locator(".dialog .row strong").nth(i).filter({hasText:"100"}).waitFor();
  }
  await click(h, "Готово");
  await click(h, "Начать игру");
  await h.locator(".topic").first().waitFor();
  await launch();
  await Promise.all(ps.map((p, i) => bet(p, ["red", "black", "zero"][i], 50)));
  await ps[0].getByText(/Снять ставку/).click();
  await bet(ps[0], "red", 50);
  await shot(ps[0], "phone");
  await shot(h, "host");
  await tv.locator(".wheel-view canvas:visible").waitFor();
  await shot(tv, "open");
  await click(h, "Крутить рулетку");
  await tv.locator('[data-stage="spinning"]').waitFor();
  await ps[0].reload();
  await ps[0].getByText("Ставки закрыты").waitFor();
  await shot(tv, "spin");
  await tv.locator('[data-stage="result"]').waitFor({ timeout: 9700 });
  await shot(tv, "result");
  const num = Number(await tv.locator(".landing b").innerText());
  const win = num === 0 ? 2 : pockets.indexOf(num) % 2 ? 0 : 1;
  for (let i = 0; i < 3; i++) {
    const value = i === win ? (i === 2 ? 1850 : 150) : 50;
    assert.equal(await ps[i].locator(".landing b").innerText(), String(num));
    await ps[i].getByText("Ваш счёт · " + value).waitFor();
  }
  await click(h, "Дальше");
  await tv.locator("section.board").waitFor();
  console.log("Live and demo roulette PASS", num);
  const g = await open(url + "/#motion/roulette/red", 1366, 768);
  await g.locator(".wheel-view canvas:visible").waitFor();
  await click(g, "Пауза");
  const seek = async (t) =>
    g.getByLabel("Позиция в анимации").evaluate((el, n) => {
      el.value = n;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, t);
  await seek(7.5);
  await shot(g, "gallery");
  await g.getByLabel("Этап анимации").selectOption("zero");
  await click(g, "Пауза");
  await seek(7.4);
  await shot(g, "zero");
  await g.locator('[data-scene="casino"]').click();
  await click(g, "Пауза");
  await seek(0.8);
  await shot(g, "casino");
  assert.deepEqual(errors, []);
  console.log("Gallery PASS");
} finally {
  console.log(errors);
  await browser.close();
}
