import { makeLand } from "../world.js";
self.onmessage = ({ data }) => {
  const { heights } = makeLand(data);
  self.postMessage(heights, [heights.buffer]);
};
