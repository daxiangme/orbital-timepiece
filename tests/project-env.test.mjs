import assert from "node:assert/strict";
import test from "node:test";

import { readModeArgument } from "../scripts/load-project-env.mjs";

test("configuration preparation requires an explicit Vite mode", () => {
  assert.equal(readModeArgument(["--mode", "development"]), "development");
  assert.equal(readModeArgument(["--mode", "production"]), "production");
  assert.throws(() => readModeArgument([]), /Pass --mode development or --mode production/);
  assert.throws(
    () => readModeArgument(["--mode", "staging"]),
    /Pass --mode development or --mode production/,
  );
});
