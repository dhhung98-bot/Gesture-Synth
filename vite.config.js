import { defineConfig } from "vite";

// Serve the tracking runtime, WASM and model together on the app's own origin.
export default defineConfig({ publicDir: "node_modules/@mediapipe/hands" });
