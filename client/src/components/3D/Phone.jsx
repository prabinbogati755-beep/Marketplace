import { useEffect, useRef } from "react";
import { Box3, Vector3 } from "three";
import { useGLTF } from "@react-three/drei";

function collectHotspotCandidates(scene) {
  scene.updateWorldMatrix(true, true);
  const sceneBounds = new Box3().setFromObject(scene);
  const sceneSize = sceneBounds.getSize(new Vector3());
  const sceneSpan = Math.max(sceneSize.x, sceneSize.y, sceneSize.z);
  if (!Number.isFinite(sceneSpan) || sceneSpan <= 0) return [];

  const candidates = [];
  scene.traverse((child) => {
    if (!child.isMesh || !child.visible) return;
    const bounds = new Box3().setFromObject(child);
    if (bounds.isEmpty()) return;

    const size = bounds.getSize(new Vector3());
    const substantialAxes = [size.x, size.y, size.z].filter(
      (dimension) => dimension >= sceneSpan * 0.035
    ).length;
    const largestDimension = Math.max(size.x, size.y, size.z);
    if (largestDimension < sceneSpan * 0.08 || substantialAxes < 2) return;

    const area = 2 * (
      size.x * size.y +
      size.x * size.z +
      size.y * size.z
    );
    if (!Number.isFinite(area) || area <= 0) return;

    const center = bounds.getCenter(new Vector3());
    const rawName = String(child.name || "").trim();
    const genericName = /^(mesh|object|node|primitive)(?:[\s_-]*\d+)?$/i.test(rawName);
    const title = genericName
      ? ""
      : rawName
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    candidates.push({
      position: { x: center.x, y: center.y, z: center.z },
      title,
      area,
    });
  });

  candidates.sort((left, right) => right.area - left.area);
  const selected = [];
  const minDistance = sceneSpan * 0.06;
  for (const candidate of candidates) {
    const tooClose = selected.some((item) => {
      const dx = item.position.x - candidate.position.x;
      const dy = item.position.y - candidate.position.y;
      const dz = item.position.z - candidate.position.z;
      return Math.hypot(dx, dy, dz) < minDistance;
    });
    if (!tooClose) selected.push(candidate);
    if (selected.length >= 8) break;
  }

  return selected.map((candidate, index) => ({
    id: `generated-${index + 1}`,
    position: candidate.position,
    title: candidate.title || `Feature ${index + 1}`,
    subtitle: "",
    description: "",
    features: [],
  }));
}

export default function Phone({ model3d, onSurfaceClick, onModelLoaded }) {
  const onModelLoadedRef = useRef(onModelLoaded);
  const modelPath = /^https?:\/\//i.test(model3d || "")
    ? model3d
    : model3d
      ? model3d.startsWith("/")
        ? model3d
        : `/models/${model3d}`
      : "";
  const { scene } = useGLTF(modelPath);

  useEffect(() => {
    onModelLoadedRef.current = onModelLoaded;
  }, [onModelLoaded]);

  useEffect(() => {
    if (!onModelLoadedRef.current) return undefined;
    const frame = requestAnimationFrame(() => {
      onModelLoadedRef.current?.(collectHotspotCandidates(scene));
    });
    return () => cancelAnimationFrame(frame);
  }, [scene]);

  return (
    <primitive
      object={scene}
      scale={2}
      onClick={(event) => {
        event.stopPropagation();
        onSurfaceClick?.(event);
      }}
    />
  );
}
