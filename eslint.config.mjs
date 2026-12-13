import next from "eslint-config-next";
const config = [
  ...next,
  { ignores: [".next/**", "node_modules/**", "tests/e2e/.auth/**", "playwright-report/**", "test-results/**"] },
];
export default config;
