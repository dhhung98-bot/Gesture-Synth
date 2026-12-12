import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { build } from "vite";

const { output } = await build({
  build: { write: false, assetsInlineLimit: Infinity },
});
const html = output.find((item) => item.fileName === "index.html").source;
const bundle = output.find((item) => item.isEntry).code;
const styles = output.find((item) => item.fileName.endsWith(".css")).source;

const directory = "node_modules/@mediapipe/hands";
const assets = {};
for (const name of await readdir(directory)) {
  if (/\.(js|wasm|data|binarypb|tflite)$/.test(name)) {
    assets[name] = await readFile(directory + "/" + name, "base64");
  }
}

// Decode only the model and runtime selected by MediaPipe after camera consent.
function installAssets(files) {
  const urls = new Map();
  window.localHandAsset = (name) => {
    if (!urls.has(name)) {
      if (!(name in files)) throw new Error("Missing hand asset " + name);
      const type = name.endsWith(".js") ? "text/javascript" :
        name.endsWith(".wasm") ? "application/wasm" : "application/octet-stream";
      const bytes = Uint8Array.from(atob(files[name]), char => char.charCodeAt(0));
      urls.set(name, URL.createObjectURL(new Blob([bytes], { type })));
      delete files[name];
    }
    return urls.get(name);
  };
}

const setup = "(" + installAssets.toString() + ")(" + JSON.stringify(assets) + ");";
const page = html
  .replace(/<link rel="stylesheet"[^>]*>/, () => "<style>" + styles + "</style>")
  .replace(/<script type="module"[^>]*><\/script>/, () =>
    '<script type="module">' + setup + "\n" + bundle + "</script>");
await mkdir("offline", { recursive: true });
await writeFile("offline/Gesture-Synth.html", page);
