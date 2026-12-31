import { fitDrive } from "./personal-drive.js";
self.onmessage = async ({ data }) => {
  try {
    if (data.file.size > 96 * 1024 * 1024)
      throw Error("Choose a CSV under 96 MiB.");
    self.postMessage(fitDrive(await data.file.text(), data));
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
