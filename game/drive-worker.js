import { fitDrive } from "./personal-drive.js";
import { observations, compareTwin } from "./twin.js";

self.onmessage = async ({ data }) => {
  try {
    const { file, check } = data;
    if (
      file.size + (check?.size ?? 0) > 144 * 1024 * 1024 ||
      Math.max(file.size, check?.size ?? 0) > 96 * 1024 * 1024
    )
      throw Error("Use at most 96 MiB per CSV and 144 MiB combined.");
    const fit = await file.text();
    const validation = check ? await check.text() : undefined;
    if (check && (!validation.trim() || validation === fit))
      throw Error("Choose a different, nonempty validation recording.");
    const result = fitDrive(fit, data, validation);
    const metrics = compareTwin(
      observations(fit, data),
      validation ? observations(validation, data) : null,
      data,
    );
    self.postMessage({ ...result, metrics });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
