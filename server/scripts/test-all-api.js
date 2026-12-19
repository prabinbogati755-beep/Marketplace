const { spawnSync } = require("child_process");
const path = require("path");

const scripts = [
  "test-api-flow.js",
  "test-seller-admin-flow.js",
];

let failed = false;
for (const script of scripts) {
  const result = spawnSync(process.execPath, [path.join(__dirname, script)], {
    cwd: path.join(__dirname, ".."),
    encoding: "utf8",
    timeout: 120000,
  });
  process.stdout.write(result.stdout || "");
  process.stderr.write(result.stderr || "");
  console.log(`${script}: ${result.status === 0 ? "PASS" : "FAIL"}`);
  if (result.status !== 0) failed = true;
}

if (failed) process.exitCode = 1;
