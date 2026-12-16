import hooks from "eslint-plugin-react-hooks";
import parser from "@typescript-eslint/parser";

export default [{
  files: ["**/*.{ts,tsx}"],
  languageOptions: { parser },
  plugins: { "react-hooks": hooks },
  rules: {
    "react-hooks/rules-of-hooks": "error",
    "react-hooks/exhaustive-deps": "warn",
    "no-debugger": "error",
    "no-dupe-keys": "error",
    "no-duplicate-imports": "error",
    "no-unreachable": "error",
    "no-unsafe-finally": "error",
    "no-constant-binary-expression": "error",
    "no-async-promise-executor": "error",
    "no-fallthrough": "error",
    "no-self-assign": "error",
    "use-isnan": "error",
  },
}];
