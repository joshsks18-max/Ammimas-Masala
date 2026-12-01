import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // React Three Fiber mutates three.js objects inside useFrame by design; the compiler's
    // immutability rule doesn't model that render loop.
    files: ["src/components/three/**"],
    rules: { "react-hooks/immutability": "off" },
  },
  {
    // We read browser-only state (localStorage, WebGL support, consent) after hydration on purpose,
    // so server and client render the same markup first.
    rules: { "react-hooks/set-state-in-effect": "warn" },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", ".data/**"]),
]);

export default eslintConfig;
