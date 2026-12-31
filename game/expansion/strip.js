// Keep the nodes intact across menu updates so swipes, focus and the current
// viewport survive changes to sound, weather, the aircraft and other settings.
export function parkStrip(row, parks, icons) {
  const prev = document.getElementById("prevParks");
  const next = document.getElementById("nextParks");
  const library = document.getElementById("openMaps");
  prev.innerHTML = icons.back;
  next.innerHTML = icons.forward;
  library.innerHTML = icons.grid + "All " + parks.length;
  const cards = parks.map((park, i) => {
    const card = document.createElement("button");
    card.className = park.base ? "card" : "card expansion";
    card.title = park.name;
    card.dataset.act = "loc:" + i;
    card.setAttribute("aria-label", park.name);
    card.setAttribute("aria-pressed", "false");
    card.tabIndex = -1;
    if (park.base) card.style.setProperty("--row", i);
    else {
      const photo = document.createElement("img");
      photo.loading = "lazy";
      photo.decoding = "async";
      photo.draggable = false;
      photo.alt = "";
      photo.src = "/art/compact/" + park.n + ".jpg";
      card.append(photo);
    }
    card.insertAdjacentHTML(
      "beforeend",
      '<span class="num" aria-hidden="true">' +
        String(i + 1).padStart(2, "0") +
        '</span><b aria-hidden="true">' +
        icons.check +
        "</b><strong></strong>",
    );
    card.lastElementChild.textContent = park.name;
    row.append(card);
    return card;
  });

  let active, pending, tabStop;
  function edges() {
    prev.disabled = row.scrollLeft < 1;
    next.disabled = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
  }
  function scroll(left, animate = true) {
    const smooth =
      animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollTo({ left, behavior: smooth ? "smooth" : "instant" });
  }
  function reveal(card, animate = true) {
    if (!row.clientWidth) return;
    const left = card.offsetLeft;
    const right = left + card.offsetWidth;
    if (
      left >= row.scrollLeft - 1 &&
      right <= row.scrollLeft + row.clientWidth + 1
    )
      return;
    scroll(left - (row.clientWidth - card.offsetWidth) / 2, animate);
  }
  function page(direction) {
    const stride = cards[1].offsetLeft - cards[0].offsetLeft;
    if (!stride) return;
    const step = Math.max(1, Math.floor(row.clientWidth / stride));
    const first = Math.round(row.scrollLeft / stride);
    const target = Math.max(
      0,
      Math.min(cards.length - 1, first + direction * step),
    );
    scroll(cards[target].offsetLeft);
  }
  prev.onclick = () => page(-1);
  next.onclick = () => page(1);
  row.addEventListener("scroll", edges, { passive: true });
  row.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY))
        return;
      e.preventDefault();
      const unit =
        e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? row.clientWidth : 1;
      row.scrollLeft += e.deltaY * unit;
    },
    { passive: false },
  );

  function rove(card) {
    if (tabStop) tabStop.tabIndex = -1;
    tabStop = card;
    tabStop.tabIndex = 0;
  }
  function focus(card) {
    rove(card);
    card.focus({ preventScroll: true });
    reveal(card);
  }
  row.addEventListener("focusin", (e) => rove(e.target));
  row.addEventListener("focusout", (e) => {
    if (!row.contains(e.relatedTarget) && active) rove(active);
  });
  row.addEventListener("keydown", (e) => {
    if (e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    focus(e.key === "Home" ? cards[0] : cards.at(-1));
  });
  if (typeof ResizeObserver !== "undefined")
    new ResizeObserver(() => {
      // Orientation changes should preserve the park, even after a pointer
      // tap left focus on a different button before the download finished.
      if (active) reveal(active, false);
      edges();
    }).observe(row);

  return {
    focusBy(step) {
      const current = row.contains(document.activeElement) ? tabStop : active;
      focus(
        cards[(cards.indexOf(current) + step + cards.length) % cards.length],
      );
    },
    select(index) {
      const card = cards[index];
      if (card === active) return;
      active?.classList.remove("chosen");
      active?.setAttribute("aria-pressed", "false");
      card.classList.add("chosen");
      card.setAttribute("aria-pressed", "true");
      if (row.contains(document.activeElement))
        card.focus({ preventScroll: true });
      rove(card);
      reveal(card, !!active);
      active = card;
      edges();
    },
    loading(index) {
      pending?.removeAttribute("aria-busy");
      pending = cards[index];
      pending?.setAttribute("aria-busy", "true");
    },
  };
}
