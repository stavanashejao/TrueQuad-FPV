import { catalog, compile, models } from "./plan.js";
import { worlds } from "../world.js";
import { parks } from "../parks/catalog.js";
import { activities, allFlights } from "../parks/activities.js";
import { spots } from "../parks/flow.js";
import "./library.css";
const key = "truequad.maps.v1";
// A private window can block the database. Keep this visit's parks in memory.
const session = new Map();
const store = (op, id, value) =>
  database(op, id, value).catch((error) => {
    if (op === "put") session.set(id, value);
    else if (op === "getAllKeys") return [...session.keys()];
    else if (op === "get") return session.get(id);
    else if (op === "delete") session.delete(id);
    else throw error;
  });
const database = (op, id, value) =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(key, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("packs");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction(
          "packs",
          op.startsWith("get") ? "readonly" : "readwrite",
        ),
        table = tx.objectStore("packs");
      const r =
        op === "put"
          ? table.put(value, id)
          : op === "getAllKeys"
            ? table.getAllKeys()
            : table[op](id);
      tx.oncomplete = () => resolve(r.result);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
async function verify(m, raw) {
  if (typeof raw !== "string" || raw.length > 8192)
    throw Error("Missing map data");
  const bytes = new TextEncoder().encode(raw);
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  if (bytes.length !== m.bytes || hash !== m.hash)
    throw Error("Wrong revision or damaged pack");
  return compile(m, JSON.parse(raw));
}
export function mount(model) {
  const { spec: s, tasks, tricks } = model,
    i = s.n + 2;
  worlds[i] = {
    name: s.name,
    region: s.region,
    alt: s.alt,
    speed: s.room ? 0 : s.biome === 1 ? 3.5 : 2,
    az: s.seed % 6,
    roughness: 0.04,
    indoor: s.room,
    places: s.districts.slice(0, 4).map((d) => d.name),
  };
  parks[i] = s;
  activities[i] = tasks;
  spots[i] = tricks;
  allFlights[i] = tasks.concat(tricks);
  models.set(i, model);
  return i;
}
export function unload() {
  for (const i of models.keys()) {
    models.delete(i);
    for (const arr of [worlds, parks, activities, spots, allFlights])
      delete arr[i];
  }
}
export async function installed(m) {
  return verify(m, await store("get", m.id));
}
export async function install(m, file) {
  const estimate = await navigator.storage?.estimate?.();
  if (estimate && estimate.quota - estimate.usage < m.bytes)
    throw Error("Free some device storage first");
  if (file && file.size !== m.bytes) throw Error("Choose " + m.id + ".json");
  let text;
  if (file) text = await file.text();
  else if (location.hostname === "appassets.androidplatform.net") {
    // The Android origin is restricted to signed assets. Resolve layouts locally.
    const packs = import.meta.glob("../map-packs/*.json", {query:"?raw",import:"default",eager:true});
    text = packs["../map-packs/"+m.id+".json"];
  }
  else {
    const response = await fetch("/map-packs/" + m.id + ".json", {
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw Error("Pack source unavailable");
    const reader = response.body.getReader(),
      decoder = new TextDecoder();
    text = "";
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((bytes += value.length) > m.bytes) {
        await reader.cancel();
        throw Error("Unexpected data. Choose the local pack file.");
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  }
  const model = await verify(m, text);
  await store("put", m.id, text);
  return model;
}
function list(k) {
  try {
    const l = JSON.parse(localStorage.getItem(key + k));
    return Array.isArray(l) ? l : [];
  } catch {
    return [];
  }
}
function save(k, value) {
  try {
    localStorage.setItem(key + k, JSON.stringify(value));
  } catch {}
}
const originals = worlds
  .slice(0, 3)
  .map((w, i) => ({
    ...w,
    n: i - 2,
    id: parks[i].id,
    side: parks[i].half * 2,
    base: true,
    water: true,
    challenge: activities[i][0].name,
    landmark: w.places[0],
    actor: ["Train", "Rally", "Ferry"][i],
  }));
export const parkList = originals
  .concat(catalog)
  .map((m) => ({
    ...m,
    environment: m.base
      ? "Original"
      : m.profile === "I"
        ? "Indoor"
        : m.profile === "O"
          ? "Outdoor"
          : "Compact",
    style: m.base
      ? "Classic"
      : [
          "City",
          "Freestyle",
          "Chase",
          "Nature",
          "Recreation",
          "Industry",
          "Whoop",
          "Academy",
        ][[5, 12, 18, 24, 29, 32, 35, 36].findIndex((k) => m.n <= k)],
    craft:
      m.profile === "I"
        ? "Midge 1.6″"
        : m.side < 700
          ? "Halo 3.5″"
          : "Vortex 5″",
    difficulty:
      m.n === 36 || m.n === 25
        ? "Beginner"
        : m.side < 200 || [10, 20, 23, 31].includes(m.n)
          ? "Advanced"
          : "Mixed",
    size:
      m.side < 300 ? "Under 300 m" : m.side <= 900 ? "300–900 m" : "Over 900 m",
  }));
export function rememberPark(i) {
  const { id } = parkList[i];
  save("recent", [id, ...list("recent").filter((old) => old !== id)].slice(0, 12));
}

// Browsing the strip only needs metadata. Resolve one layout on selection,
// through the same digest checks and offline store as the library.
export async function openPark(m) {
  const raw = await store("get", m.id);
  if (raw != null) {
    try {
      return await verify(m, raw);
    } catch {
      // Replace an obsolete or damaged revision only after verification.
    }
  }
  return install(m);
}

export async function library(panel, select, active) {
  panel(
    "Flight parks",
    `<section id="mapShelf"><div class="tagStrip">${["Discover", "Installed", "Favourites", "Recent"].map((t) => '<button data-tab="' + t + '">' + t + "</button>").join("")}</div><input type="search" aria-label="Search maps" placeholder="Search 39 parks, regions, subjects"><details><summary>Filter parks</summary><div class="mapFilters">${Object.entries(
      {
        region: "Region",
        environment: "Environment",
        style: "Style",
        difficulty: "Difficulty",
        size: "Size",
        actor: "Subject",
        craft: "Quad",
      },
    )
      .map(
        ([k, title]) =>
          '<select aria-label="' +
          title +
          '" data-keyname="' +
          k +
          '"><option value="">' +
          title +
          "</option>" +
          [...new Set(parkList.map((m) => m[k]))]
            .sort()
            .map((v) => "<option>" + v + "</option>")
            .join("") +
          "</select>",
      )
      .join(
        "",
      )}</div></details><p role="status"></p><div class="mapTiles"></div><footer></footer></section>`,
    undefined,
    true,
  );
  const root = document.getElementById("mapShelf"),
    status = root.querySelector("p"),
    tiles = root.querySelector(".mapTiles"),
    search = root.querySelector("input"),
    footer = root.querySelector("footer");
  let keys = [],
    tab = "Discover",
    page = 0,
    fav = list("fav"),
    recent = list("recent"),
    busy = false,
    space = "";
  try {
    keys = await store("getAllKeys");
    const est = await navigator.storage?.estimate?.();
    if (est)
      space =
        " · " + Math.floor((est.quota - est.usage) / 1048576) + " MiB free";
  } catch {
    status.textContent = "Device storage unavailable";
  }
  const has = (m) => m.base || keys.includes(m.id);
  function draw() {
    const filters = [...root.querySelectorAll("select")],
      items = parkList.filter(
        (m) =>
          (tab === "Discover" ||
            (tab === "Installed"
              ? has(m)
              : (tab === "Favourites" ? fav : recent).includes(m.id))) &&
          filters.every(
            (el) => !el.value || el.value === m[el.dataset.keyname],
          ) &&
          Object.values(m)
            .join(" ")
            .toLowerCase()
            .includes(search.value.trim().toLowerCase()),
      );
    if (tab === "Recent")
      items.sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id));
    root
      .querySelectorAll("[data-tab]")
      .forEach((b) => b.setAttribute("aria-pressed", b.dataset.tab === tab));
    tiles.innerHTML =
      items
        .slice(page * 6, page * 6 + 6)
        .map(
          (m) =>
            `<article data-index="${m.n + 2}"><div class="mapImage" style="background-image:url(/art/compact/${m.n}.jpg)"><button aria-label="Favourite ${m.name}" aria-pressed="${fav.includes(m.id)}" data-op="favourite">${fav.includes(m.id) ? "★" : "☆"}</button></div><small>${m.region} · ${m.side} × ${m.side} m</small><strong>${m.name}</strong><span>${m.landmark} · ${m.challenge}</span><small>${m.craft} · ${m.difficulty} · ${m.base ? "Included" : m.bytes + " B " + (has(m) ? "installed" : "download")}</small><button data-op="${has(m) ? "select" : "install"}" class="primary">${has(m) ? "Select park" : "Download free"}</button>${m.base ? "" : has(m) ? '<button data-op="remove" ' + (active === m.n + 2 ? "disabled" : "") + ">Remove</button>" : '<button data-op="file">Open file</button>'}</article>`,
        )
        .join("") || "<p>No matching parks</p>";
    footer.innerHTML =
      "<button data-prev " +
      (!page ? "disabled" : "") +
      ">Previous</button> " +
      items.length +
      " parks" +
      space +
      " <button data-next " +
      ((page + 1) * 6 >= items.length ? "disabled" : "") +
      ">Next</button>";
  }
  root.oninput = () => {
    page = 0;
    draw();
  };
  root.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b || busy) return;
    const { op } = b.dataset;
    if (!op) {
      if (b.dataset.tab) {
        tab = b.dataset.tab;
        page = 0;
      } else page += b.hasAttribute("data-next") ? 1 : -1;
      draw();
      root.scrollIntoView({ block: "start" });
      return;
    }
    const i = +b.closest("article").dataset.index,
      m = parkList[i];
    if (op === "favourite") {
      fav = fav.includes(m.id)
        ? fav.filter((id) => id !== m.id)
        : [m.id, ...fav];
      save("fav", fav);
      draw();
      return;
    }
    async function act(file) {
      busy = true;
      b.disabled = true;
      status.textContent = m.name + "…";
      try {
        if (op === "select") {
          const model = m.base ? null : await installed(m);
          if (!root.isConnected || !root.closest("dialog")?.open) return;
          select(i, model);
          return;
        }
        if (op === "remove") {
          if (i === active) return;
          await store("delete", m.id);
          keys = keys.filter((id) => id !== m.id);
        } else {
          await install(m, file);
          keys.push(m.id);
        }
        status.textContent =
          m.name + (op === "remove" ? " removed" : " ready offline");
        draw();
      } catch (err) {
        b.disabled = false;
        b.textContent = "Retry";
        if (op === "select" && !m.base) {
          keys = keys.filter((id) => id !== m.id);
          draw();
        }
        status.textContent = err.message + " · Retry or use Open file";
        status.scrollIntoView({ block: "nearest" });
      } finally {
        busy = false;
      }
    }
    if (op === "file") {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".json";
      input.onchange = () => input.files[0] && act(input.files[0]);
      input.click();
    } else await act();
  };
  draw();
}
