// The TV cannot be scrolled from the host console. Fit the content between
// the real header and roster, including images that finish loading later.
const observers = new WeakMap();
export const vFitQuestion = {
  mounted(el) {
    function fit() {
      if (!el.isConnected || !el.clientHeight || el.closest("[data-media]"))
        return;
      el.style.removeProperty("--fit");
      const children = Array.from(el.children);
      const gap = parseFloat(getComputedStyle(el).rowGap) || 0;
      function fits() {
        const css = getComputedStyle(el);
        const visible = children.filter((x) => x.offsetHeight);
        const height =
          visible.reduce((sum, c) => sum + c.offsetHeight, 0) +
          Math.max(0, visible.length - 1) * (parseFloat(css.rowGap) || 0) +
          parseFloat(css.paddingTop) +
          parseFloat(css.paddingBottom);
        return (
          height <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1
        );
      }
      if (!gap || fits()) return;
      let lo = 0.42,
        hi = 1;
      for (let i = 0; i < 6; i++) {
        const factor = (lo + hi) / 2;
        el.style.setProperty("--fit", factor);
        if (fits()) lo = factor;
        else hi = factor;
      }
      el.style.setProperty("--fit", lo);
    }
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    const mutations = new MutationObserver(fit);
    mutations.observe(el, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    el.addEventListener("load", fit, true);
    el.addEventListener("loadedmetadata", fit, true);
    document.fonts.ready.then(fit);
    observers.set(el, () => {
      observer.disconnect();
      mutations.disconnect();
      el.removeEventListener("load", fit, true);
      el.removeEventListener("loadedmetadata", fit, true);
    });
  },
  unmounted(el) {
    observers.get(el)?.();
    observers.delete(el);
  },
};
