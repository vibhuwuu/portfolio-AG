(() => {
  "use strict";

  const shell = document.querySelector(".page-shell");
  const dot = document.querySelector(".cursor-dot");
  const ring = document.querySelector(".cursor-ring");
  if (!shell || !dot || !ring || typeof window.matchMedia !== "function") return;

  const fineQuery = window.matchMedia("(pointer: fine)");
  const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  const INTERACTIVE_SELECTOR = "a[href], button:not(:disabled), summary";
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

(() => {
  "use strict";

  const svg = document.querySelector(".orbital-wake");
  if (!svg) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const duration = 1050;
  const turn = 2 * Math.PI;
  const rings = Array.from(svg.querySelectorAll("path"), path => {
    const bounds = path.getBBox();
    return { path, rest: path.getAttribute("d"), rx: bounds.width / 2, ry: bounds.height / 2 };
  });
  const samples = Array.from({ length: 144 }, (_, i) => {
    const angle = turn * i / 144;
    return { angle, x: Math.cos(angle), y: Math.sin(angle) };
  });
  let frame = 0;
  let previous = null;

  function paint(now) {
    frame = 0;
    for (const ring of rings) {
      if (!ring.wave) continue;
      const progress = (now - ring.wave.start) / duration;
      if (progress >= 1 || reduced.matches) {
        ring.path.setAttribute("d", ring.rest);
        ring.wave = null;
        continue;
      }
      const crest = ring.wave.angle + turn * progress;
      const points = samples.map(({ angle, x, y }) => {
        // Wrap the distance so the wave crosses the end of the path smoothly.
        const distance = Math.atan2(Math.sin(angle - crest), Math.cos(angle - crest));
        const offset = 6 * (1 - progress) ** 2 * Math.exp(-10 * distance ** 2) * Math.cos(9 * distance);
        return ((ring.rx + offset) * x).toFixed(2) + "," + ((ring.ry + offset) * y).toFixed(2);
      });
      ring.path.setAttribute("d", "M" + points.join(" L") + " Z");
    }
    if (rings.some(ring => ring.wave)) frame = requestAnimationFrame(paint);
  }

  function disturb(event, tap) {
    if (reduced.matches) return;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const distances = rings.map(({ rx, ry }) => Math.hypot(point.x / rx, point.y / ry) - 1);
    const nearest = Math.min(...distances.map(Math.abs));
    rings.forEach((ring, i) => {
      const d = distances[i];
      const crossed = previous && (previous[i] < 0) !== (d < 0);
      const entered = Math.abs(d) < 0.018 && (!previous || Math.abs(previous[i]) >= 0.018);
      if (tap ? Math.abs(d) === nearest : crossed || entered) {
        ring.wave = { start: performance.now(), angle: Math.atan2(point.y / ring.ry, point.x / ring.rx) };
      }
    });
    previous = tap ? null : distances;
    if (!frame && rings.some(ring => ring.wave)) frame = requestAnimationFrame(paint);
  }

  document.addEventListener("pointermove", event => {
    if (event.pointerType !== "touch") disturb(event, false);
  }, { passive: true });
  document.addEventListener("pointerleave", () => { previous = null; });
  document.addEventListener("click", event => {
    if (event.detail && (event.pointerType === "touch" || window.matchMedia("(pointer: coarse)").matches)) {
      disturb(event, true);
    }
  });
  reduced.addEventListener("change", () => {
    previous = null;
    if (reduced.matches && frame) {
      cancelAnimationFrame(frame);
      paint(performance.now());
    }
  });
})();

const briefForm = document.querySelector("#project-brief");
briefForm.addEventListener("submit", event => {
  event.preventDefault();
  const data = new FormData(briefForm);
  const project = data.get("project").trim();
  const idea = data.get("idea").trim();
  if (!project || !idea) {
    const missing = briefForm.elements.namedItem(project ? "idea" : "project");
    missing.setCustomValidity("Please enter some text.");
    missing.reportValidity();
    missing.addEventListener("input", () => missing.setCustomValidity(""), { once: true });
    return;
  }
  const timeline = data.get("timeline").trim();
  const content = [project, "", "Project idea", idea, "", "Timeline", timeline || "Open"].join("\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
  const download = document.createElement("a");
  download.href = url;
  download.download = "project-brief.txt";
  download.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  briefForm.querySelector("output").textContent = "Your project brief is ready to download.";
});
