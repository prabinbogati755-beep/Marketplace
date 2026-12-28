const assert = require("node:assert/strict");
const {
  hasPublishableModelHotspots,
  normalizeModelHotspots,
} = require("../utils/modelHotspots");

assert.deepStrictEqual(normalizeModelHotspots(), []);
assert.deepStrictEqual(normalizeModelHotspots(null), []);

const normalized = normalizeModelHotspots([
  {
    position: { x: 1, y: -2, z: 3 },
    title: "  Grip  ",
    subtitle: "  Textured finish ",
    description: "  A textured handle. ",
    features: ["  Non-slip surface  "],
  },
]);

assert.deepStrictEqual(normalized, [
  {
    id: "1",
    position: { x: 1, y: -2, z: 3 },
    title: "Grip",
    subtitle: "Textured finish",
    description: "A textured handle.",
    features: ["Non-slip surface"],
  },
]);
assert.strictEqual(hasPublishableModelHotspots(normalized), true);
assert.strictEqual(hasPublishableModelHotspots([]), false);
assert.strictEqual(
  hasPublishableModelHotspots([{ title: "Title", description: " " }]),
  false
);

assert.throws(
  () => normalizeModelHotspots({ position: { x: 0, y: 0, z: 0 }, title: "x" }),
  /must be a list/
);
assert.throws(
  () => normalizeModelHotspots([{ position: { x: Infinity, y: 0, z: 0 }, title: "x" }]),
  /invalid position/
);
assert.throws(
  () => normalizeModelHotspots([{ position: { x: 0, y: 0, z: 0 }, title: " " }]),
  /title is required/
);
assert.throws(
  () => normalizeModelHotspots([
    {
      position: { x: 0, y: 0, z: 0 },
      title: "x",
      features: Array(9).fill("Feature"),
    },
  ]),
  /up to 8 feature points/
);
assert.throws(
  () => normalizeModelHotspots(Array(21).fill({
    position: { x: 0, y: 0, z: 0 },
    title: "x",
  })),
  /up to 20 3D hotspots/
);

console.log("3D hotspot validation checks passed.");
