const MAX_HOTSPOTS = 20;
const MAX_FEATURES_PER_HOTSPOT = 8;

function boundedText(value, field, maxLength, required = false) {
  const text = String(value || "").trim();
  if (required && !text) {
    throw new Error(`${field} is required.`);
  }
  if (text.length > maxLength) {
    throw new Error(`${field} must be ${maxLength} characters or fewer.`);
  }
  return text;
}

function normalizeModelHotspots(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new Error("3D hotspots must be a list.");
  }
  if (value.length > MAX_HOTSPOTS) {
    throw new Error(`A product can have up to ${MAX_HOTSPOTS} 3D hotspots.`);
  }

  return value.map((hotspot, index) => {
    const position = hotspot?.position;
    const coordinates = ["x", "y", "z"].map((axis) => position?.[axis]);
    if (coordinates.some((coordinate) =>
      typeof coordinate !== "number" || !Number.isFinite(coordinate) || Math.abs(coordinate) > 10000
    )) {
      throw new Error(`3D hotspot ${index + 1} has an invalid position.`);
    }

    const features = hotspot.features === undefined ? [] : hotspot.features;
    if (!Array.isArray(features) || features.length > MAX_FEATURES_PER_HOTSPOT) {
      throw new Error(`3D hotspot ${index + 1} can have up to ${MAX_FEATURES_PER_HOTSPOT} feature points.`);
    }

    return {
      id: String(index + 1),
      position: { x: coordinates[0], y: coordinates[1], z: coordinates[2] },
      title: boundedText(hotspot.title, `3D hotspot ${index + 1} title`, 100, true),
      subtitle: boundedText(hotspot.subtitle, `3D hotspot ${index + 1} subtitle`, 160),
      description: boundedText(hotspot.description, `3D hotspot ${index + 1} description`, 2000),
      features: features.map((feature, featureIndex) =>
        boundedText(feature, `3D hotspot ${index + 1} feature ${featureIndex + 1}`, 200, true)
      ),
    };
  });
}

function hasPublishableModelHotspots(hotspots) {
  return Array.isArray(hotspots) &&
    hotspots.length > 0 &&
    hotspots.every((hotspot) =>
      typeof hotspot.title === "string" &&
      hotspot.title.trim() &&
      typeof hotspot.description === "string" &&
      hotspot.description.trim()
    );
}

module.exports = { normalizeModelHotspots, hasPublishableModelHotspots };
