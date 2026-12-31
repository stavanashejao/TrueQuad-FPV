import { Vector3 } from "three";
import { catalog } from "../garage/parts.js";
import { rig, csv } from "./flight-study.js";
import { contact } from "../contact.js";
import { impactFailure } from "../flight-outcome.js";

const rows = [];
for (const { id, base, name } of catalog.frame) {
  for (const rings of base === 4 ? [0, 1, 2] : [0]) {
    for (const [face, xyz] of Object.entries({
      left: [1, 0, 0],
      frontLeft: [1, 0, 1],
      underside: [0, 1, 0],
      top: [0, -1, 0],
    })) {
      const normal = new Vector3(...xyz).normalize();
      for (const surface of ["solid", "soil", "metal", "wood"]) {
        for (const speed of [3, 5, 9, 14, 20]) {
          const s = rig({ frame: id }, { construction: { rings } });
          s.v.copy(normal).multiplyScalar(-speed);
          contact(s, normal, 0.01, surface);
          const e = s.incidents[0];
          const wear = [
            s.propWear,
            s.guardDamage,
            s.armDamage,
            s.motorDamage,
            [s.frameDamage],
            s.ledger.pack,
            s.ledger.camera,
            s.ledger.fc,
            s.ledger.esc,
            s.ledger.vtx,
          ].map((a) => +(100 * Math.max(...a)).toFixed(3));
          if (
            !Number.isFinite(e.meanG) ||
            !wear.every((x) => x >= 0 && x <= 100)
          )
            throw Error(id + " invalid measurement");
          if (speed <= 5 && s.materials.guard && wear[0] > 0)
            throw Error(id + " failed low-speed protection");
          rows.push([
            name,
            s.materials.frame,
            s.materials.guard?.name ?? "Open",
            face,
            surface,
            speed,
            e.first,
            Math.round(e.meanG),
            ...wear,
            impactFailure(s) || (speed > 16 ? "Severe impact" : ""),
          ]);
        }
      }
    }
  }
}
process.stdout.write(
  csv(
    "frame,material,guard,face,surface,speed_m_s,first,mean_g,prop_pct,guard_pct,arm_pct,motor_pct,frame_pct,pack_pct,camera_pct,fc_pct,esc_pct,vtx_pct,stop",
    rows,
  ),
);
