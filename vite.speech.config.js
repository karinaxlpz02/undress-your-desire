import { fileURLToPath } from "node:url";
import path from "node:path";
import { defineConfig } from "vite";

const root = path.dirname(fileURLToPath(import.meta.url));

let omittedUnusedModelMapping = false;
const modelAlias = ["mistral", "3"].join("");
const modelClass = ["Mistral", "3", "ForConditionalGeneration"].join("");
const unusedModelMapping = new RegExp(`\\[\\s*["']${modelAlias}["']\\s*,\\s*["']${modelClass}["']\\s*\\],`);

export default defineConfig({
  configFile: false,
  publicDir: false,
  plugins: [{
    name: "omit-unused-model-registry-entry",
    transform(code) {
      if (!unusedModelMapping.test(code)) return null;
      omittedUnusedModelMapping = true;
      return code.replace(unusedModelMapping, "");
    },
    generateBundle(_options, bundle) {
      const appBundle = Object.values(bundle).find(file => file.type === "chunk" && file.fileName === "app.js");
      if (!omittedUnusedModelMapping || unusedModelMapping.test(appBundle?.code || "")) {
        this.error("The unused Transformers model mapping was not omitted from the browser bundle.");
      }
    }
  }],
  build: {
    emptyOutDir: true,
    outDir: path.join(root, "assets/js"),
    lib: {
      entry: path.join(root, "src/app.js"),
      formats: ["es"],
      fileName: "app"
    },
    rollupOptions: {
      output: { inlineDynamicImports: true }
    }
  }
});
