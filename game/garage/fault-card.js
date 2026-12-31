const escape = (text) =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

function outcome(s, message) {
  if (s.faultEvent) return s.faultEvent.diagnosis;
  if (message === "Crash disarm")
    return {
      component: "Flight controller",
      cause: "Crash recovery stopped the motors.",
      fix: "Check for damage before retrying.",
    };
  if (message === "Map return timed out")
    return {
      component: "Map boundary",
      cause: "The quad stayed outside the map for 20 seconds.",
      fix: "Follow the direction shown at the edge to return.",
    };
  if (message === "Water contact")
    return {
      component: "Water contact",
      cause: "The quad reached the water surface.",
      fix: "Inspect the electronics and fly higher over water.",
    };
  if (message === "Pack depleted")
    return {
      component: "Battery",
      cause: "The pack ran out of charge.",
      reading: "0% remaining",
      fix: "Start with a full pack or shorten the route.",
    };
  if (message === "Severe impact" || message === "Obstacle contact") {
    const impact = s.incidents.find(
      (e) => e.kind === "impact" && Math.abs(e.t - s.t) < 0.05,
    );
    return {
      component: "Collision",
      cause: s.crashReason || impact?.what || "The quad struck a surface.",
      reading: s.crashReason && impact?.what,
      fix: s.crashReason
        ? "Repair damaged parts before flying again."
        : "Inspect the arms and props. Approach more slowly.",
    };
  }
}

export function faultCard(s, message, practice = false) {
  const info = outcome(s, message);
  if (!info) return "";
  const smoke = s.faultEvent?.smoke
    ? '<span class="magicSmoke" aria-hidden="true"><i></i><i></i><i></i></span>'
    : "";
  const noWear = !practice && s.faultEvent?.loss && !s.o.damageOn;
  return `<section class="faultCard" aria-label="Simulated fault">
    <strong>${escape(info.component)}${smoke}</strong>
    <div><b>Cause</b>${escape(info.cause)}</div>
    ${info.reading ? `<output>${escape(info.reading)}</output>` : ""}
    <div><b>Try</b>${escape(info.fix)}</div>
    ${noWear ? "<small>Damage off · No wear saved</small>" : ""}
  </section>`;
}
