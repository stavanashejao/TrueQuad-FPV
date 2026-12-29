// Pass a Betaflight App 2026.12.2 checkout with the Vue compiler and Vite installed.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const app = resolve(process.argv[2]);
const {
  default: plugin,
  SETTINGS_SEARCH_MODULE_ID,
  analyzeSettingsSearchSource,
} = await import(
  pathToFileURL(resolve(app, "scripts/vite-plugin-settings-search.mjs"))
);
const read = (p) => readFileSync(resolve(app, p), "utf8");
const labels = JSON.parse(read("locales/en/messages.json"));
const runner = plugin({ tabsDir: resolve(app, "src/components/tabs") });
const js = runner.load.call(
  { warn: console.warn },
  runner.resolveId(SETTINGS_SEARCH_MODULE_ID),
);
const rows = JSON.parse(js.substring(js.indexOf("["), js.lastIndexOf("]") + 1));
const count = rows.length;
for (const [tab, file] of [
  ["Options", "components/dialogs/OptionsDialog.vue"],
  ["Blackbox viewer", "blackbox-viewer/components/UserSettingsDialog.vue"],
]) {
  rows.push(
    ...analyzeSettingsSearchSource(read("src/" + file), { tab }).settings,
  );
}
const label = (k) =>
  labels[k]?.message
    ?.replace(/\$t\((\w+)\.message\)/g, (_, id) => labels[id]?.message ?? id)
    .replace(/<br *\/?>/g, "\n")
    .replace(/<[^>]*>/g, "") || k;
const data = rows.map((r) => [
  r.labelKey.includes("${") ? label(r.sectionKey) : label(r.labelKey),
  r.tab,
  r.subtab || "",
  label(r.sectionKey) || "",
  r.expert || false,
  r.labelKey,
]);
console.log(count, data.length);
writeFileSync(
  new URL("app.json", import.meta.url),
  "[\n" + data.map((row) => JSON.stringify(row)).join(",\n") + "\n]\n",
);
const texts = Object.fromEntries(
  Object.keys(labels)
    .filter(
      (k) =>
        /^(pidTuning(?!Wing)|controlAxis|tab[A-Z]|configurationMotorIdle$|receiver|pidProfileName$|rateProfileName$|save$|refresh$|expertMode$)/.test(
          k,
        ) &&
        !/(Help|Tip|Warning|Note)$/.test(k) &&
        labels[k].message.length < 85,
    )
    .map((k) => [k, label(k)]),
);
writeFileSync(
  new URL("labels.json", import.meta.url),
  JSON.stringify(texts, null, 2) + "\n",
);
