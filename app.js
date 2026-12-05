(() => {
  "use strict";

  const shell = document.querySelector(".page-shell");
  const dot = document.querySelector(".cursor-dot");
  const ring = document.querySelector(".cursor-ring");
  if (!shell || !dot || !ring || typeof window.matchMedia !== "function") return;

  const fineQuery = window.matchMedia("(pointer: fine)");
  const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  const INTERACTIVE_SELECTOR = "a[href], button:not(:disabled)";
  const LERP = 0.16;
  const SETTLE_EPSILON = 0.1;

  let active = false;
  let hasMoved = false;
  let needsReveal = false;
  let rafId = 0;
  let targetX = -40;
  let targetY = -40;
  let ringX = -40;
  let ringY = -40;

  const stopLoop = () => {
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const hideCursor = () => {
    dot.classList.remove("is-visible");
    ring.classList.remove("is-visible", "is-active");
    hasMoved = false;
    needsReveal = false;
    stopLoop();
  };

  const applyFrame = () => {
    const rect = shell.getBoundingClientRect();
    dot.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
    ring.style.transform = `translate3d(${ringX}px, ${ringY}px, 0)`;
    shell.style.setProperty("--pointer-x", `${targetX - rect.left}px`);
    shell.style.setProperty("--pointer-y", `${targetY - rect.top}px`);

    if (needsReveal) {
      dot.classList.add("is-visible");
      ring.classList.add("is-visible");
      needsReveal = false;
    }
  };

  const scheduleFrame = () => {
    if (rafId === 0) {
      rafId = requestAnimationFrame(render);
    }
  };

  const render = () => {
    const dx = targetX - ringX;
    const dy = targetY - ringY;

    if (Math.abs(dx) < SETTLE_EPSILON && Math.abs(dy) < SETTLE_EPSILON) {
      ringX = targetX;
      ringY = targetY;
      applyFrame();
      rafId = 0;
      return;
    }

    ringX += dx * LERP;
    ringY += dy * LERP;
    applyFrame();
    rafId = requestAnimationFrame(render);
  };

  const onPointerMove = (event) => {
    targetX = event.clientX;
    targetY = event.clientY;

    if (!hasMoved) {
      ringX = targetX;
      ringY = targetY;
      hasMoved = true;
      needsReveal = true;
    }

    scheduleFrame();
  };

  const onScroll = () => {
    if (hasMoved) {
      scheduleFrame();
    }
  };

  const onPointerOver = (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    ring.classList.toggle("is-active", Boolean(target.closest(INTERACTIVE_SELECTOR)));
  };

  const enable = () => {
    if (active) return;
    active = true;
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("pointerover", onPointerOver, { passive: true });
    document.addEventListener("pointerleave", hideCursor);
    window.addEventListener("blur", hideCursor);
  };

  const disable = () => {
    if (!active) return;
    active = false;
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("scroll", onScroll);
    document.removeEventListener("pointerover", onPointerOver);
    document.removeEventListener("pointerleave", hideCursor);
    window.removeEventListener("blur", hideCursor);
    hideCursor();
    shell.style.removeProperty("--pointer-x");
    shell.style.removeProperty("--pointer-y");
  };

  const sync = () => {
    if (fineQuery.matches && !reduceQuery.matches) {
      enable();
    } else {
      disable();
    }
  };

  sync();

  if (typeof fineQuery.addEventListener === "function") {
    fineQuery.addEventListener("change", sync);
    reduceQuery.addEventListener("change", sync);
  }
})();
