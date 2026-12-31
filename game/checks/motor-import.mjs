import { fitDrive } from "../personal-drive.js";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
console.log(
  "log,voltage,frame,rpmPerVolt,lag_ms,bend,test_rmse_rpm,hold_rmse_rpm,test_windows",
);
for (const file of process.argv.slice(2)) {
  const six = basename(file).startsWith("fawk");
  const { drive: d, measuredVoltage } = fitDrive(readFileSync(file, "utf8"), {
    frame: six ? 5 : 1,
    poles: 14,
    cells: six ? 6 : 4,
    voltage: 3.7,
  });
  console.log(
    [
      basename(file),
      measuredVoltage ? "logged" : "assumed",
      d.frame,
      d.rpmPerVolt,
      d.lag,
      d.bend,
      d.error,
      d.hold,
      d.windows,
    ].join(","),
  );
}
