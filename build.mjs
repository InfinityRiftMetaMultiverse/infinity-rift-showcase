import { build } from "esbuild";
await build({
  entryPoints: {
    flight: "src/rift/flight.js",
    city: "src/city.js",
    connector: "src/connector.js",
    "courier/main": "src/courier/main.js",
    orbit: "src/orbit.js",
  },
  bundle: true,
  minify: true,
  splitting: true,
  format: "esm",
  outdir: "public",
  chunkNames: "shared/[hash]",
  legalComments: "inline",
});
