// Ideal mixture. NASA troposphere curve and CIPM-2007 Appendix A.1 vapor pressure.
export function atmosphere(h, offset = 0, humidity = 0, pressure = 0) {
  const base = 15.04 - 0.00649 * h,
    T = base + 273.15 + offset;
  const p = 101290 * ((base + 273.1) / 288.08) ** 5.256 + 100 * pressure;
  const sv = Math.exp(
    1.2378847e-5 * T * T - 0.019121316 * T + 33.93711047 - 6343.1645 / T,
  );
  const vapor = Math.min(p * 0.9, (sv * humidity) / 100);
  // Magnus estimate, °C. A dry atmosphere has no finite dew point.
  const log = Math.log(Math.max(.000001,vapor)/611.2);
  const dew = vapor > 0 ? 243.12*log/(17.62-log) : -Infinity;
  return { T, p, dew, rho: (p - vapor) / (287.05 * T) + vapor / (461.5 * T) };
}
import {meanAt} from "./altitude.js";
import {turbulence} from "./turbulence.js";
const eddies={u:0,v:0,w:0,fu:0,fv:0,fw:0}, still={...eddies};
import {localFlow} from "./local-flow.js";
export function windField(s, floor, wall, wx, wz, p = s.p, out = s.wind) {
  const { t, o, weather, director: sky } = s;
  if (!o.windOn || weather.indoor) {
    if(p===s.p)s.meanWind=0;
    return out.set(0,0,0);
  }
  const height = Math.max(0, p.y - (floor===-100 ? 0 : floor) -
    (s.water?.active?s.water.offset(s.p,p):0));
  // Above water use wave roughness in place of the land coefficient.
  const z0=s.localRoughness??weather.roughness??.03;
  let speed = meanAt(weather,o,sky,height,z0);
  const c = s.ext?.c,
    custom = c?.wind;
  let updraft = 0;
  if (custom) {
    if (p === s.p)
      s.ext.wind += (c.SIM_WIND_SPD - s.ext.wind) / (1 + 480 * c.SIM_WIND_TC);
    const z = (c.SIM_WIND_DIR_Z * Math.PI) / 180;
    const adjusted =
      c.SIM_WIND_T === 0
        ? s.ext.wind * Math.sqrt(Math.min(1, height / c.SIM_WIND_T_ALT))
        : c.SIM_WIND_T === 2
          ? Math.max(
              0,
              s.ext.wind +
                Math.min(0, height - c.SIM_WIND_T_ALT) * c.SIM_WIND_T_COEF,
            )
          : s.ext.wind;
    speed = adjusted * Math.cos(z);
    updraft = adjusted * Math.sin(z);
  }
  if(p===s.p)s.meanWind=speed;
  const angle = custom
      ? ((c.SIM_WIND_DIR + 90) * Math.PI) / 180
      : weather.az + (sky?.turn ?? 0) + (o.heading * Math.PI) / 180,
    cs = Math.cos(angle),
    sn = Math.sin(angle);
  const pulse = o.squall * Math.exp(-(((t - 1.1) / 0.115) ** 2));
  // The gust field drifts with the mean wind. Flying through it meets the
  // same eddies faster. Distance is integrated, so a wind change never jumps.
  const time = sky?.gustTime ?? t;
  const gust = custom ? c.SIM_WIND_TURB : (speed * o.gust * (sky?.gust ?? 1)) / 100;
  const thermal =
    o.thermal *
    Math.exp(-((p.x - s.origin.x) ** 2 + (p.z - s.origin.z) ** 2) / 800);
  const ed = o.eddy * 0.01 + (sky?.eddy ?? 0);
  // A spatial updraft moves away from the launch site in the mean flow.
  const lift = sky?.thermal
    ? sky.thermal *
      Math.exp(
        -(
          (p.x - s.origin.x - 0.12 * sky.windX) ** 2 +
          (p.z - s.origin.z - 0.12 * sky.windZ) ** 2
        ) / 1500,
      )
    : 0;
  const lee = o.shelterOn
    ? Math.max(0, 1 - Math.max(0, wall) / 8) * Math.max(0, -wx * cs - wz * sn)
    : 0;
  // Sample terrain at 30 Hz. Air rises on the windward slope and
  // follows descending terrain more weakly as the flow separates.
  if (s.terrainHeight && o.shelterOn && p === s.p && s.tick % 16 === 0) {
    const x = s.terrainHeight(p.x + 3, p.z) - s.terrainHeight(p.x - 3, p.z);
    const z = s.terrainHeight(p.x, p.z + 3) - s.terrainHeight(p.x, p.z - 3);
    s.gradeX = Number.isFinite(x) ? x / 6 : 0;
    s.gradeZ = Number.isFinite(z) ? z / 6 : 0;
  }
  const grade = o.shelterOn && !s.overWater ? (s.gradeX ?? 0) * cs + (s.gradeZ ?? 0) * sn : 0;
  const ridge = grade
    ? speed * Math.min(0.65, Math.max(-0.3, grade)) * Math.exp(-height / 24)
    : 0;
  const canopy =
    o.shelterOn && s.treeWake
      ? s.treeWake *
        Math.max(0, 1 - (t - s.treeTime) / 0.85) *
        Math.max(0, cs * s.treeX + sn * s.treeZ)
      : 0;
  // Air behind a stand of trees is slower and broken up, without touching it.
  if (s.treesUpwind && p === s.p && s.tick % 16 === 8) {
    const lee = o.shelterOn && speed > 0.2 ? s.treesUpwind(p, cs, sn) : 0;
    s.treeLee = (s.treeLee ?? 0) + (lee - (s.treeLee ?? 0)) * 0.16;
  }
  const grove = o.shelterOn ? s.treeLee ?? 0 : 0;
  if(s.parkAir && p===s.p && s.tick%16===0)localFlow(s,wall,wx,wz,height);
  const local=o.shelterOn&&s.parkAir&&!custom;
  const tail=local?s.trafficWake??0:0;
  const field=local?s.parkFlow:null;
  if(field && p===s.p)field.solve(p,t,cs,sn,speed);
  const grid=field?.active ? field.at(p) : null;
  const squeeze=local&&!field?(s.reflection??0)*Math.abs(cs*wz-sn*wx)*.14:0;
  const flow = speed * (1+(local?(s.localGust??0)+squeeze:0))* (1 - 0.7 * lee) * (1 - 0.3 * canopy) * (1 - 0.6 * grove);
  const separation=local?Math.max(0,-grade)*Math.exp(-height/16):0;
  const rough = Math.min(.22,separation*.23)*speed + tail + ed + 0.15 * speed * lee + 0.17 * speed * canopy + 0.2 * speed * grove * (1 - 0.5 * grove);
  const air = gust || rough || (local && lee)
    ? turbulence(eddies, s.gustSeed ?? 6215, (s.windRun ?? 0) + 1.5 * time,
        p.x * cs + p.z * sn, p.z * cs - p.x * sn, height)
    : still;
  out.set(
    flow * (cs+(grid?.x??0)) +
      pulse +
      gust * .62 * (air.u * cs - .8 * air.w * sn) + rough * .8 * air.fu,
    updraft + flow * (grid?.y??0) +
      o.draft +
      ridge + (local?.12*speed*lee*air.fv:0) +
      (sky?.draft ?? 0) +
      lift +
      thermal +
      gust * .34 * air.v + rough * .8 * air.fv,
    flow * (sn+(grid?.z??0)) - (local?(s.seaBreeze??0)*Math.min(speed,3)*.4:0) +
      gust * .62 * (air.u * sn + .8 * air.w * cs) + rough * .8 * air.fw,
  );
  return s.water?.active ? s.water.couple(s.p,p,out) : out;
}
