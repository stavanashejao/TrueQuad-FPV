import {flexFactor} from "../fracture.js";
import { cleanBuild } from "./construction.js";
import { fit, byId, hardware } from "./parts.js";
import { alternate } from "./firmware.js";
import {
  syncTune,
  automatic,
  controller,
  restoreTune,
} from "../tuning/presets.js";
import {
  profile,
  current,
  slots,
  versions,
  basicKeys,
} from "../tuning/profile.js";
import { initial } from "../settings.js";
import { refreshProps } from "../damage.js";
// Development economy. Preserve the existing wallet while testing.
export const unlimited = true;
const clip = (x) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);
// Impact sensitivity is a gameplay assumption. Single-part losses use four
// identical entries so replacement quotes share the rotor-set accounting.
const shock = { pack: 0.68, esc: 0.5, fc: 0.36, camera: 0.82, vtx: 0.6 };
const electronics = [...Object.keys(shock), "gps", "buzzer", "rx", "led"];
const losses = () => [0, 0, 0, 0];
const sectionArray = a => Array.from({length:12},(_,i)=>clip(a?.[i]));
const safeArray = (a) => losses().map((_, i) => clip(a?.[i]));
// Tuning travels with an owned FC. Never apply arbitrary stored keys to
// the simulation, and never replace a parked controller with a loaner tune.
import { navigation } from "../navigation.js";
import { cleanLayout } from "../firmware/layout.js";
import { clean } from "../firmware/registry.js";
export function snapshot(o = {}) {
  const bf = profile(o?.bf);
  const altTune = bf ? null : alternate(o?.altTune?.family, o?.altTune?.values);
  const normalized = { ...o, bf, altTune };
  return {
    bf,
    presetMode: automatic(normalized) ? controller(normalized) : "custom",
    ...(!bf && !altTune
      ? Object.fromEntries(
          basicKeys.map((k) => [
            k,
            Number.isFinite(o?.[k]) ? o[k] : initial[k],
          ]),
        )
      : {}),
    ...(typeof o?.assist === "boolean"
      ? { assist: o.assist, aid: [1, 2].includes(o.aid) ? o.aid : 0 }
      : {}),
    navigation: navigation(o?.navigation),
    osd: cleanLayout(o?.osd),
    extensions: clean(o?.extensions),
    altTune,
    banks: o?.banks
      ? Object.fromEntries(
          Object.keys(versions).map((v) => [v, slots(o.banks, v)]),
        )
      : undefined,
  };
}
export function needsSetup(user) {
  return !user.parts || user.pending;
}
export function purchase(user, config, parts, repairs = []) {
  const next = checkout(user, parts, repairs),
    previous = user.parts;
  const pending = needsSetup(user);
  const construction = cleanBuild(config.construction ?? next.builds[next.parts.frame]);
  next.builds[next.parts.frame] = construction;
  if (previous && config.parts?.fc === previous.fc)
    next.tunes[previous.fc] = snapshot(config);
  if (previous) next.models[previous.frame] = fit(previous);
  next.models[next.parts.frame] = next.parts;
  const unchanged =
    previous &&
    JSON.stringify(user.builds?.[next.parts.frame]) === JSON.stringify(construction) &&
    config.parts &&
    Object.keys(next.parts).every((k) => config.parts[k] === next.parts[k]);
  const equipped = unchanged
    ? { ...config, wear: installedWear(next) }
    : equip(config, next);
  equipped.construction = construction;
  equipped.packCycles=next.cycles[next.parts.pack]??0;
  // Keep customized lens and video settings across unrelated purchases.
  if(config.parts?.camera===next.parts.camera) equipped.fov=config.fov;
  else equipped.autoFov=true;
  if (config.parts?.vtx === next.parts.vtx) equipped.video = config.video;
  else equipped.autoVideo = true;
  const fc = next.parts.fc;
  if (pending) {
    delete next.tunes[fc];
    Object.assign(equipped, {
      bf: profile({ v: current }),
      presetMode: "bf",
      extensions: {},
      osd: {},
      navigation: {},
      altTune: null,
      banks: undefined,
    });
  } else if (fc !== config.parts?.fc) {
    // A replacement starts on the last simulator family, with its own tune.
    const family = config.parts ? controller(config) : "bf";
    Object.assign(
      equipped,
      next.tunes[fc] ??
        restoreTune(
          {
            ...equipped,
            bf: null,
            altTune: null,
            extensions: {},
            osd: {},
            navigation: {},
            banks: undefined,
          },
          family,
        ),
    );
  }
  next.pending = pending;
  const fitted = syncTune(equipped);
  next.tunes[fc] = snapshot(fitted);
  return { next, equipped: fitted };
}
export function account(raw) {
  const ids = Array.isArray(raw?.owned)
    ? raw.owned.filter((id) => byId.has(id) && byId.get(id).k !== "power")
    : [];
  const parts = raw?.parts ? fit(raw.parts) : null;
  const wear = {};
  for(const id of ids)
    if(byId.get(id).k==="frame" && raw.wear?.[id+"-sections"])
      wear[id+"-sections"]=sectionArray(raw.wear[id+"-sections"]);
  for (const id of ids)
    for (const key of [id, id + "-guards",id+"-arms"])
      if (raw.wear?.[key]) wear[key] = safeArray(raw.wear[key]);
  return {
    parts,
    owned: ids,
    cycles:Object.fromEntries(ids.filter(id=>byId.get(id).k==="pack"&&Number.isFinite(raw?.cycles?.[id])).map(id=>[id,Math.min(2000,Math.max(0,raw.cycles[id]))])),
    pending: !!parts && raw?.pending === true,
    tunes: Object.fromEntries(
      ids
        .filter((id) => byId.get(id).k === "fc" && raw.tunes?.[id])
        .map((id) => [id, snapshot(raw.tunes[id])]),
    ),
    wear,
    builds: Object.fromEntries(ids.filter(id=>byId.get(id).k === "frame" && raw?.builds?.[id])
      .map(id=>[id, cleanBuild(raw.builds[id])])),
    models: Object.fromEntries(
      ids
        .filter(
          (id) => byId.get(id).k === "frame" && raw.models?.[id]?.frame === id,
        )
        .map((id) => [id, fit(raw.models[id])]),
    ),
    credits:
      Number.isSafeInteger(raw?.credits) && raw.credits >= 0
        ? raw.credits
        : 1800,
  };
}
export function quote(user, parts, repair = []) {
  let cost = 0;
  const cart = [],
    damage = [];
  const ids = Object.values(fit(parts));
  for (const id of ids) {
    const item = byId.get(id);
    if (item.k === "power") continue;
    if (!user.owned.includes(id)) {
      cost += item.price;
      cart.push(item);
    }
    const wear =
      item.k === "frame"
        ? safeArray(user.wear[id + "-guards"]).map((x,i) =>
            Math.max(x, user.wear[id]?.[0] || 0, user.wear[id+"-arms"]?.[i] || 0),
          )
        : user.wear[id];
    if (wear?.some(Boolean)) {
      const price = Math.max(
        1,
        Math.ceil(
          item.price *
            (item.k === "frame"
              ? Math.max(...wear)
              : wear.reduce((a, b) => a + b) / 4),
        ),
      );
      damage.push({ item, price, wear });
      if (repair.includes(id)) cost += price;
    }
  }
  return { cost, cart, damage };
}
export function checkout(user, draft, repairs = []) {
  const parts = fit(draft);
  const { cost, damage } = quote(user, parts, repairs);
  if (!unlimited && cost > user.credits)
    throw new RangeError(
      "Insufficient credits. Choose a lighter kit or fly a Hangar loaner to earn credits.",
    );
  const next = account(user);
  next.parts = parts;
  if (!unlimited) next.credits -= cost;
  next.owned = Array.from(new Set([...next.owned, ...Object.values(parts).filter(id => byId.get(id).k !== "power")]));
  for (const { item } of damage)
    if (repairs.includes(item.id)) {
      delete next.wear[item.id];
      if(item.k==="pack") delete next.cycles[item.id];
      delete next.wear[item.id + "-guards"];
      delete next.wear[item.id+"-arms"];
      delete next.wear[item.id+"-sections"];
    }
  return next;
}
export function equip(options, user) {
  const parts = user.parts;
  const construction = cleanBuild(user.builds?.[parts.frame] ?? options.construction);
  const hw = hardware(parts,construction);
  const next = { ...options, parts, construction, packCycles:user.cycles?.[parts.pack]??0, wear: installedWear(user), ...hw.settings };
  for (const k of [
    "weight",
    "span",
    "diameter",
    "propMass",
    "kv",
    "capacity",
    "area",
    "profile",
    "guardOn",
    "spread",
    "cg",
    "cameraShift",
    "batteryShift",
  ])
    next[k] = initial[k];
  return next;
}
export function installedWear(user) {
  const w = user.wear,
    p = user.parts;
  return {
    ...Object.fromEntries(electronics.map((k) => [k, safeArray(w[p[k]])])),

    prop: safeArray(w[p.prop]),
    motor: safeArray(w[p.motor]),
    frame: safeArray(w[p.frame]),
    guards: safeArray(w[p.frame + "-guards"]),
    arms: safeArray(w[p.frame+"-arms"]),
    sectionsWear:sectionArray(w[p.frame+"-sections"]),
  };
}
export function setWear(s) {
  const w = s.o.wear;
  if (!w || !s.hw) return;
  s.propWear = safeArray(w.prop);
  s.motorDamage = safeArray(w.motor);
  s.frameDamage = clip(w.frame?.[0]);
  s.guardDamage = safeArray(w.guards);
  s.armDamage = safeArray(w.arms);
  s.sectionsWear = sectionArray(w.sectionsWear);
  // Legacy saves and additional fatigue carry only a corner maximum.
  for(let i=0;i<4;i++){
    const k=i*3;
    if(s.armDamage[i]>Math.max(...s.sectionsWear.slice(k,k+3))+1e-12)
      s.sectionsWear[k]=s.armDamage[i];
  }
  s.flexFactor=flexFactor(s.sectionsWear);
  refreshProps(s);
}
// Persistent damage is tracked independently of scheduled faults and
// instant practice repairs. Terminal electrical losses use the same ledger.
export function logImpact(s, k, i, loss) {
  if (!s.ledger) return;
  if (k === "frame" && loss > 0.45) {
    for (const part of Object.keys(shock)) {
      const a = s.ledger[part];
      a.fill(1 - (1 - a[0]) * (1 - clip((loss - 0.45) * shock[part])));
    }
  }
  const w = s.ledger[k];
  if (electronics.includes(k)) w.fill(1 - (1 - w[0]) * (1 - clip(loss)));
  else w[i] = 1 - (1 - w[i]) * (1 - clip(loss));
}
export function prepareLedger(s) {
  if (!s.hw) return;
  s.ledger = {
    prop: s.propWear.slice(),
    motor: s.motorDamage.slice(),
    guards: s.guardDamage.slice(),
    arms: s.armDamage.slice(),
    sectionsWear: s.sectionsWear.slice(),
    frame: [s.frameDamage, 0, 0, 0],
  };
  for (const k of electronics) s.ledger[k] = safeArray(s.o.wear?.[k]);
}
export function earnings(s) {
  return Math.min(1500, Math.max(0, Math.floor(s.time * 1.5 + s.score * 0.4)));
}
export function settle(user, s) {
  const next = account(user);
  if (!unlimited) next.credits += earnings(s);
  const p = next.parts;
  if (
    s.sim.ledger &&
    p &&
    Object.keys(p).every((k) => s.sim.o.parts[k] === p[k])
  ) {
    const { prop, motor, frame, guards } = s.sim.ledger;
    const used=s.sim.powertrain?.battery?.throughput??0;
    if(used>0)next.cycles[p.pack]=(next.cycles[p.pack]??0)+used;
    for (const k of electronics) next.wear[p[k]] = s.sim.ledger[k].slice();
    next.wear[p.prop] = prop.slice();
    next.wear[p.motor] = motor.slice();
    next.wear[p.frame] = frame.slice();
    next.wear[p.frame + "-guards"] = guards.slice();
    next.wear[p.frame+"-arms"]=safeArray(s.sim.ledger.arms);
    next.wear[p.frame+"-sections"]=sectionArray(s.sim.ledger.sectionsWear);
  }
  return next;
}
