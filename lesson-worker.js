import { estimate } from "./harmony.js";

self.onmessage = ({ data }) => {
  self.postMessage(estimate(data.samples, data.rate));
};
