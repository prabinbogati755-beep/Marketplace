const assert = require("assert");
const Module = require("module");
const path = require("path");

const controllerPath = path.join(__dirname, "..", "controllers", "authController.js");
const originalLoad = Module._load;
let databaseQueries = 0;
const fakePool = {
  query: async () => {
    databaseQueries += 1;
    throw new Error("Production guard should run before database access.");
  },
};

Module._load = function loadWithFakeDatabase(request, parent, isMain) {
  if (request === "../config/db" && parent?.filename === controllerPath) {
    return fakePool;
  }
  return originalLoad.call(this, request, parent, isMain);
};

const { sendOtp } = require("../controllers/authController");
Module._load = originalLoad;

async function main() {
  const originalNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";

  let responseStatus;
  let responseBody;
  const response = {
    status(status) {
      responseStatus = status;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    },
  };

  try {
    await sendOtp({ body: { phone: "9812345678" } }, response);
    assert.strictEqual(responseStatus, 503);
    assert.match(responseBody.message, /SMS delivery is configured/);
    assert.strictEqual(databaseQueries, 0);
    console.log("Production OTP guard checks passed.");
  } finally {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
