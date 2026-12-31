// Virtual measurements never alter actual cell count, energy or part specifications.
import { current, voltage } from "../firmware/sensors.js";
import { Euler, Quaternion, Vector3 } from "three";
import { clamp } from "./profile.js";
const rad = Math.PI / 180;
export class Instruments {
  constructor(s) {
    this.c = s.o.bf || s.alt?.c;
    this.bf = !!s.o.bf;
    this.ap = !!s.alt?.ap;
    const c = this.c;
    this.stage = 0;
    this.voltageStage = 0;
    this.elapsed = 0;
    this.critical = 0;
    this.cut = 1;
    this.used = 0;
    this.usedWh = 0;
    this.alert = false;
    this.percent = null;
    this.cells = s.f.cells;
    if (!c) return;
    const unit = this.bf ? rad : rad / 10;
    if (c.align_board_roll || c.align_board_pitch || c.align_board_yaw) {
      // Aircraft X forward, Y right, Z down mapped into Three's X right, Y up, Z aft.
      this.rotation = new Quaternion().setFromEuler(
        new Euler(
          c.align_board_pitch * unit,
          -c.align_board_yaw * unit,
          -c.align_board_roll * unit,
          "YZX",
        ),
      );
      this.vector = new Vector3();
      this.estimate = new Euler(0, 0, 0, "YXZ");
      this.temp = new Quaternion();
      this.inverse = this.rotation.clone().conjugate();
    }
    if (this.bf) {
      this.estimate ??= new Euler(0, 0, 0, "YXZ");
      this.scale =
        ((c.vbat_scale / 110) * 10) / c.vbat_divider / c.vbat_multiplier;
      this.display = this.sag = s.volts * this.scale;
      this.cells =
        c.force_battery_cell_count ||
        clamp(
          Math.floor((100 * this.display) / c.vbat_max_cell_voltage) + 1,
          1,
          8,
        );
    }
  }
  gyro(x) {
    if (this.rotation)
      this.vector.fromArray(x).applyQuaternion(this.rotation).toArray(x);
  }
  attitude(s) {
    const c = this.c;
    const e = this.rotation
      ? this.estimate.setFromQuaternion(
          this.temp.copy(s.q).multiply(this.inverse),
        )
      : this.bf
        ? this.estimate.copy(s.heading)
        : s.heading;
    if (this.bf) {
      e.x -= (c.acc_trim_pitch * rad) / 10;
      e.z += (c.acc_trim_roll * rad) / 10;
    }
    return e;
  }
  update(s, h) {
    const c = this.c;
    if (!c) return;
    const amps = s.ext ? current(s.ext, s, h) : s.amps,
      measured = s.ext ? voltage(s.ext, s) : s.volts;
    if (s.ext) s.ext.volts = measured;
    this.used += (amps * h) / 3.6;
    this.usedWh += (measured * amps * h) / 3.6;
    if (this.absent) {
      this.alert = false;
      this.stage = 0;
      return;
    }
    if (this.bf) {
      const volts = s.volts * this.scale;
      this.display +=
        ((volts - this.display) * h) /
        (h + c.vbat_display_lpf_period / (20 * Math.PI));
      this.sag +=
        ((volts - this.sag) * h) / (h + c.vbat_sag_lpf_period / (20 * Math.PI));
      const warning = c.vbat_warning_cell_voltage * this.cells,
        critical = c.vbat_min_cell_voltage * this.cells;
      const value = Math.round(this.display * 100);
      const maximum = c.vbat_max_cell_voltage * this.cells;
      this.percent = c.bat_capacity
        ? clamp(1 - this.used / c.bat_capacity)
        : maximum > critical
          ? clamp((value - critical) / (maximum - critical))
          : 0;
      this.elapsed += h;
      if (this.voltageStage === 2) {
        if (value > critical) {
          this.voltageStage = 1;
          this.elapsed = 0;
        }
      } else if (
        value <=
        (this.voltageStage ? critical : warning) - c.vbat_hysteresis
      ) {
        const delay = this.voltageStage
          ? c.vbat_duration_for_critical
          : c.vbat_duration_for_warning;
        if (this.elapsed >= delay * 0.1) this.voltageStage++;
      } else {
        this.elapsed = 0;
        if (value > warning) this.voltageStage = 0;
      }
      if (
        c.vbat_cutoff_percent < 100 &&
        (this.critical || this.voltageStage === 2)
      ) {
        this.critical += h;
        this.cut =
          1 - clamp(this.critical / 10) * (1 - c.vbat_cutoff_percent / 100);
      }
      const remaining = Math.trunc(
        Math.fround(
          Math.fround((c.bat_capacity - Math.trunc(this.used)) * 100) /
            c.bat_capacity,
        ),
      );
      const consumptionStage =
        c.use_cbat_alerts === "ON" && c.bat_capacity > 0
          ? remaining <= 0
            ? 2
            : remaining <= c.cbat_alert_percent
              ? 1
              : 0
          : 0;
      this.stage = Math.max(this.voltageStage, consumptionStage);
      this.alert =
        consumptionStage > 0 ||
        (this.voltageStage > 0 && c.use_vbat_alerts === "ON");
      return;
    }
    this.display = measured;
    if (this.ap) {
      const remaining = c.BATT_CAPACITY - this.used;
      this.percent =
        c.BATT_CAPACITY > 0 ? clamp(remaining / c.BATT_CAPACITY) : null;
      this.elapsed = measured < c.BATT_LOW_VOLT ? this.elapsed + h : 0;
      this.critical = measured < c.BATT_CRT_VOLT ? this.critical + h : 0;
      const low = (seconds, minimum) =>
        (c.BATT_LOW_TIMER > 0 && seconds > c.BATT_LOW_TIMER) ||
        (minimum > 0 && c.BATT_CAPACITY > 0 && remaining < minimum);
      this.stage = low(this.critical, c.BATT_CRT_MAH)
        ? 2
        : low(this.elapsed, c.BATT_LOW_MAH)
          ? 1
          : 0;
    } else {
      const remaining =
        c.battery_capacity -
        (c.battery_capacity_unit ? this.usedWh : this.used);
      const cv = (measured / this.cells) * 100;
      this.percent = c.battery_capacity
        ? clamp(remaining / c.battery_capacity)
        : clamp(
            (cv - c.vbat_min_cell_voltage) /
              Math.max(1, c.vbat_max_cell_voltage - c.vbat_min_cell_voltage),
          );
      const low = (voltage, amount) =>
        cv <= voltage ||
        (c.battery_capacity > 0 && amount > 0 && remaining <= amount);
      this.stage = low(c.vbat_min_cell_voltage, c.battery_capacity_critical)
        ? 2
        : low(c.vbat_warning_cell_voltage, c.battery_capacity_warning)
          ? 1
          : 0;
    }
    this.alert = this.stage > 0;
  }
  sagScale() {
    const c = this.c;
    if (!this.bf || c.rpm_limit === "ON" || c.vbat_warning_cell_voltage >= 420)
      return 1;
    const range = 420 - c.vbat_warning_cell_voltage;
    return (
      1 -
      (((clamp(
        ((100 * this.sag) / this.cells - c.vbat_warning_cell_voltage) / range,
      ) *
        range) /
        420) *
        c.vbat_sag_compensation) /
        100
    );
  }
}
