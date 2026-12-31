import re, json, sys
from pathlib import Path

for v in ("2026.12.2",):
    root = Path(sys.argv[1]) / v / "src/main"

    def read(f):
        return (root / f).read_text()

    defs = dict(
        re.findall(
            r'^#define\s+(\w+)[ \t]+("[^"]+"|\w+)',
            "\n".join(
                f.read_text(errors="ignore")
                for d in "config fc flight pg sensors common rx drivers osd".split()
                for f in (root / d).glob("*.h")
            ),
            re.M,
        )
    )
    defs.update(UINT8_MAX="255", PWM_RANGE_MIN="1000", PWM_RANGE_MAX="2000")

    def resolve(a):
        for _ in range(4):
            a = defs.get(a, a)
        return int(a) if a.isdigit() else a.strip('"')

    defaults = dict(
        re.findall(
            r"\.(\w+)\s*=\s*(\w+)",
            "\n".join(
                f.read_text()
                for f in [
                    *list((root / "pg").glob("*.c")),
                    root / "flight/pid.c",
                    root / "fc/controlrate_profile.c",
                    root / "sensors/gyro.c",
                ]
            ),
        )
    )
    reg = {}
    for num, l in enumerate(read("cli/settings.c").splitlines(), 1):
        m = re.search(
            r'{\s*("[^"]+"|PARAM_NAME_\w+),.*?\.config\.\w+.*?{\s*([\w-]+)\s*(?:,\s*([\w-]+))?\s*}.*?offsetof\(\w+,\s*(\w+)',
            l,
        )
        if not m:
            continue
        k, a, b, field = m.groups()
        k = resolve(k)
        if not re.match(
            "^(?:deadband$|yaw_deadband$|yaw_control_reversed$|fpv_mix_degrees$|[pidf]_(?:roll|pitch|yaw)|d_m|simplified_|gyro_(?:lpf|notch)|dterm_|dyn_notch|rpm_filter|rc_smoothing(?!_debug)|anti_gravity|iterm_|pidsum|dyn_idle|tpa_(?:rate|mode|breakpoint|low)|motor_output_limit|rates_type|quickrates|(?:roll|pitch|yaw)_(?:rc_rate|srate|expo|rate_limit)|feedforward_|yaw_lowpass|throttle_boost|thr_mid|thr_expo|throttle_limit|thr_hover|motor_idle|dshot_idle|vbat_sag_compensation|pid_at_min_throttle|acc_limit|thrust_linear|acro_trainer_(?!debug)|angle_(?!pitch)|horizon_|ez_landing_|pid_process_denom)",
            k,
        ):
            continue
        reg[k] = [
            resolve(defaults.get(field, field)),
            resolve(a),
            resolve(b) if b else None,
            num,
            (
                "Rates"
                if "PROFILE_RATE" in l
                else "Global" if "MASTER_VALUE" in l else "PID"
            ),
        ]
    tables = {
        "OFF_ON": "OFF ON",
        "RATES_TYPE": "BETAFLIGHT RACEFLIGHT KISS ACTUAL QUICK",
        "THROTTLE_LIMIT_TYPE": "OFF SCALE CLIP",
        "GYRO_LPF_TYPE": "PT1 BIQUAD PT2 PT3",
        "DTERM_LPF_TYPE": "PT1 BIQUAD PT2 PT3",
        "ITERM_RELAX": "OFF RP RPY RP_INC RPY_INC",
        "ITERM_RELAX_TYPE": "GYRO SETPOINT",
        "FEEDFORWARD_AVERAGING": "OFF 2_POINT 3_POINT 4_POINT",
        "SIMPLIFIED_TUNING_PIDS_MODE": "OFF RP RPY",
        "TPA_MODE": "PD D",
    }
    for k, t in reg.items():
        d, a, b = t[:3]
        if b is None:
            t[1] = tables[a[6:]].split()
            if "lpf" in k:
                d = "FILTER_PT1"
            d = (
                ("ON" if d in (1, "true", "simplified_gyro_filter") else "OFF")
                if a == "TABLE_OFF_ON"
                else next(x for x in t[1] if d.endswith("_" + x))
            )
        if type(d) == str and b != None:
            d = dict(
                rcRates=7,
                rcExpo=0,
                rates=67,
                rate_limit=1998,
                DEFAULT_PID_PROCESS_DENOM=1,
                gyro_lpf1_static_hz=250,
                gyro_lpf2_static_hz=500,
                gyro_lpf1_dyn_min_hz=250,
                gyro_lpf1_dyn_max_hz=500,
                gyro_lpf1_dyn_expo=5,
                simplified_gyro_filter_multiplier=100,
            ).get(d, d)
        for axis, p, i, lo, hi, f in [
            ("roll", 45, 80, 30, 40, 120),
            ("pitch", 47, 84, 34, 46, 125),
            ("yaw", 45, 80, 0, 0, 120),
        ]:
            for key, val in zip(
                ["p", "i", "d", "f", "d_min", "d_max"],
                [p, i, lo if v.startswith("2") else hi, f, lo, hi],
            ):
                if k == key + "_" + axis:
                    d = val
        d = dict(
            motor_idle=550,
            deadband=0, yaw_deadband=0, fpv_mix_degrees=0, yaw_control_reversed="OFF",
            dshot_idle_value=550,
            pid_at_min_throttle="ON",
            angle_p_gain=50,
            angle_feedforward=50,
            horizon_level_strength=75,
            horizon_limit_sticks=75,
        ).get(k, d)
        if k.startswith("gyro_notch"):
            d = 0
        assert d in t[1] if b is None else isinstance(d, int) and a <= d <= b, k
        t[0] = d

    # Include all compile-time alternatives, regardless of MCU or peripherals.
    lines = read("cli/settings.c").splitlines()
    all_names = dict(re.findall(r'^#define\s+(PARAM_NAME_\w+)\s+"([^"]+)"',
        "\n".join(f.read_text(errors="ignore") for f in sorted(root.rglob("*.h"))), re.M))
    entries, conditions, gyro = [], [], []
    for n, line in enumerate(lines,1):
        if n <= lines.index("const clivalue_t valueTable[] = {")+1:
            continue
        line = line.strip()
        if line == "};":
            break
        if line.startswith("#if"):
            conditions.append(line[1:])
        if line.startswith("#else"):
            conditions[-1] = "else " + conditions[-1]
        if line.startswith("#elif"):
            conditions[-1] = line[1:]
        if line.startswith("#endif"):
            conditions.pop()
        if line.startswith("GYRO_DEVICE_RECORDS("):
            for name, group, bounds, scope, _, _ in gyro:
                entries.append([name.replace("{}",line.split("(")[1].split(",")[0]), group, bounds,scope,n, " · ".join(conditions)])
        if not line.startswith("{"):
            continue
        key, flags, rest = [x.strip() for x in line[1:].split(",",2)]
        name = all_names[key] if key.startswith("PARAM_NAME") else key.strip('"').replace('" STR(N) "',"{}")
        assert re.fullmatch(r'[a-zA-Z0-9_{}]+',name), name
        m = re.search(r'\.config\.(\w+)\s*=\s*\{(.*?)\}\s*,\s*(\w+)',rest)
        if not m:
            m = re.search(r"\.config\.([\w.]+)\s*=\s*([^,]+),\s*(\w+)",rest)
        assert m,line
        kind, data, group = m.groups()
        scope = next((s.split("_VALUE")[0] for s in flags.split() if s.endswith("_VALUE")),"")
        bounds = " ".join(data.strip().split())
        if "minmax" in kind:
            bounds = " – ".join(x.strip() for x in bounds.split(","))
        elif kind != "lookup":
            bounds = kind + " " + bounds
        (gyro if "{}" in name else entries).append([name,group.removeprefix("PG_"),bounds,scope,n," · ".join(conditions)])
    assert not conditions
    # Each harmonic weight has a 0–100 input in FilterSubTab.vue.
    # Allowlisted multirotor mixer and spin controls. See mixer_init.c,
    # sensors/gyro.c and sensors/gyro.h for generic reset values and bounds.
    for key, default, lo, hi in [
        ("mixer_type", "LEGACY", ["LEGACY", "LINEAR", "DYNAMIC", "EZLANDING"], None),
        ("yaw_motors_reversed", "OFF", ["OFF", "ON"], None),
        ("gyro_offset_yaw", 0, -1000, 1000),
        ("yaw_spin_recovery", "AUTO", ["OFF", "ON", "AUTO"], None),
        ("yaw_spin_threshold", 1950, 500, 1950),
    ]:
        reg[key] = [default, lo, hi, next(row[4] for row in entries if row[0] == key), "Global"]
    # Virtual receiver, board, battery and motor telemetry. Generic multirotor
    # reset values from pg/{rx,motor}.c, flight/mixer_init.c and sensors/.
    # The sim has one active pack, shared by the four local PID slots.
    for key, default, lo, hi in [
        ("mid_rc",1500,1200,1700), ("min_check",1050,750,1999 if v=="2026.12.2" else 2250),
        ("max_check",1900,750,2250), ("airmode_start_throttle_percent",25,0,100),
        ("acc_lpf_hz",25,0,500), ("acc_trim_pitch",0,-300,300), ("acc_trim_roll",0,-300,300),
        *[("align_board_"+axis,0,-180,360) for axis in ["roll","pitch","yaw"]],
        ("motor_kv",1960,1,40000), ("motor_poles",14,4,255),
        ("dshot_bidir","OFF",["OFF","ON"],None), ("rpm_limit","OFF",["OFF","ON"],None),
        ("rpm_limit_p",25,0,100), ("rpm_limit_i",10,0,1000), ("rpm_limit_d",8,0,100),
        ("rpm_limit_value",18000,1,65535),
        ("vbat_scale",110,0,255), ("vbat_divider",10,1,255), ("vbat_multiplier",1,1,255),
        ("vbat_display_lpf_period",30,1,255), ("vbat_sag_lpf_period",2,1,255),
        ("use_cbat_alerts","OFF",["OFF","ON"],None), ("cbat_alert_percent",10,0,100),
        ("bat_capacity",0,0,20000), ("force_battery_cell_count",0,0,24),
        ("vbat_max_cell_voltage",430,100,500), ("vbat_min_cell_voltage",330,100,500),
        ("vbat_warning_cell_voltage",350,100,500), ("vbat_hysteresis",1,0,250),
        ("vbat_duration_for_warning",0,0,150), ("vbat_duration_for_critical",0,0,150),
        ("use_vbat_alerts","ON",["OFF","ON"],None), ("vbat_cutoff_percent",100,0,100)
    ]:
        reg[key] = [default, lo, hi, next(row[4] for row in entries if row[0]==key), "Global"]
    # Crash detector thresholds from pid.c, bounds and option order from cli/settings.c.
    for key, default in dict(crash_dthreshold=50, crash_gthreshold=400,
        crash_setpoint_threshold=350, crash_time=500, crash_delay=0,
        crash_recovery_angle=10, crash_recovery_rate=100, crash_limit_yaw=200,
        crash_recovery="OFF", level_race_mode="OFF").items():
        entry = next(row for row in entries if row[0] == key)
        if key == "crash_recovery":
            lo, hi = ["OFF", "ON", "BEEP", "DISARM"], None
        elif key == "level_race_mode":
            lo, hi = ["OFF", "ON"], None
        else:
            lo, hi = map(int, entry[2].split(" – "))
        reg[key] = [default, lo, hi, entry[4], "PID"]
    weights = re.search(r'\.rpm_filter_weights\s*=\s*\{([^}]+)',read("pg/rpm_filter.c"))[1]
    reg["rpm_filter_weights"] = [[int(x) for x in weights.split(",")],0,100,next(row[4] for row in entries if row[0]=="rpm_filter_weights"),"Global"]
    json.dump(reg, open(v + ".json", "w"), indent=1)
    assert set(reg) <= {e[0] for e in entries}
    commands = {}
    for n, line in enumerate(read("cli/cli.c").splitlines(),1):
        match = re.search(r'CLI_COMMAND_DEF\("([^"]+)",\s*"([^"]*)"',line)
        if match:
            commands.setdefault(match[1], [match[1], "CLI", match[2], "Command", n, ""])
    print(v,len(reg),len(entries),len(set(e[0] for e in entries)),len(commands))
    with open(v+"-catalog.json","w") as out:
        out.write("[\n"+",\n".join(json.dumps(e,ensure_ascii=False) for e in entries+list(commands.values()))+"\n]\n")
