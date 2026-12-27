import * as T from "three";
import { fire } from "./fire.js";
import { group, destroyTree } from "./graphics.js";

// A single transparent strip follows the real Vue roster, including wrapped rows.
// Only players on a streak need a shader. It sleeps once the last flame goes out.
export function createRoster(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true });
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(0, 1, 1, 0, 0.1, 1000);
  camera.position.z = 510;
  const entries = new Map();
  let raf, footer, players, cap;
  const resize = new ResizeObserver(layout);
  function layout() {
    if (!footer?.isConnected) return;
    const rect = footer.getBoundingClientRect();
    const height = rect.height + 84;
    canvas.style.left = footer.offsetLeft + "px";
    canvas.style.top = footer.offsetTop - 84 + "px";
    renderer.setSize(rect.width, height);
    camera.right = rect.width;
    camera.top = height;
    camera.updateProjectionMatrix();
    footer.querySelectorAll(".person .avatar").forEach((el, i) => {
      const entry = entries.get(players[i]?.ID);
      if (!entry) return;
      const box = el.getBoundingClientRect();
      entry.anchor.position.set(
        box.left - rect.left + box.width / 2,
        rect.bottom - box.bottom + box.height / 2,
        0,
      );
      entry.anchor.scale.setScalar(box.width / 94);
    });
  }
  function frame(now) {
    raf = 0;
    for (const [id, entry] of entries) {
      const elapsed = (now - entry.start) / 1000;
      if (entry.n < 2 && elapsed > 1.17) {
        destroyTree(entry.anchor);
        entries.delete(id);
      } else entry.draw(elapsed, now / 1000, entry.prev, entry.n, 1, cap);
    }
    renderer.render(scene, camera);
    if (entries.size) raf = requestAnimationFrame(frame);
    else canvas.hidden = true;
  }
  function update(el, room) {
    footer = el;
    players = room.players;
    cap = players.length > 6 ? 0.24 : room.phase === "board" ? 1 : 0.58;
    resize.disconnect();
    if (footer) resize.observe(footer);
    const ids = new Set(footer ? players.map((p) => p.ID) : []);
    for (const [id, item] of entries) {
      if (!ids.has(id)) {
        destroyTree(item.anchor);
        entries.delete(id);
      }
    }
    if (footer)
      players.forEach(({ ID, Streak: n }, i) => {
        let entry = entries.get(ID);
        if (!entry && n >= 2) {
          const anchor = group(scene);
          entry = { anchor, draw: fire(group(anchor), 94, i), n: 0 };
          entries.set(ID, entry);
        }
        if (entry && entry.n !== n) {
          entry.prev = entry.n;
          entry.n = n || 0;
          entry.start = performance.now();
        }
      });
    canvas.hidden = !entries.size;
    if (entries.size) {
      layout();
      if (!raf) raf = requestAnimationFrame(frame);
    }
  }
  return {
    update,
    dispose() {
      cancelAnimationFrame(raf);
      resize.disconnect();
      destroyTree(scene);
      renderer.dispose();
      canvas.hidden = true;
    },
  };
}
