const palette = [
  0, 0xffffff, 0xff0000, 0xff8000, 0xffff00, 0x80ff00, 0x00ff00, 0x00ff80,
  0x00ffff, 0x0080ff, 0x0000ff, 0x8000ff, 0xff00ff, 0xff0080,
];
export function led(c, time, armed, warning, index = 0) {
  if (!c?.strip) return null;
  const beep = c.ledstrip_visual_beeper && warning;
  const beacon = c.ledstrip_profile === 1;
  const lit = beep
    ? time % 0.3 < 0.15
    : !beacon ||
      ((!c.ledstrip_beacon_armed_only || armed) &&
        (time * 1000) % c.ledstrip_beacon_period_ms <
          c.ledstrip_beacon_period_ms * c.ledstrip_beacon_percent * 0.01);
  const hue =
    !beep && c.ledstrip_profile === 2
      ? ((time * c.ledstrip_rainbow_freq + index * c.ledstrip_rainbow_delta) %
          360) /
        360
      : null;
  const color =
    palette[
      beep
        ? c.ledstrip_visual_beeper_color
        : beacon
          ? c.ledstrip_beacon_color
          : c.ledstrip_race_color
    ];
  return { hue, color, brightness: lit ? c.ledstrip_brightness / 100 : 0 };
}
