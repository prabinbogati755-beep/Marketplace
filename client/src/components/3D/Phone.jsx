// productmodelhoyoo

import { useRef, useEffect } from "react";
import axios from "axios";
import { useGLTF } from "@react-three/drei";

export default function Phone({
  productId,
  model3d,
  setSelectedInfo,
  setPopupPosition,
}) {
  const modelPath = /^https?:\/\//i.test(model3d || "")
    ? model3d
    : model3d
      ? `/models/${model3d}`
      : "";

  const { scene } = useGLTF(modelPath);

  // Automatically show all mesh names when model loads
  useEffect(() => {
    const meshes = [];

    scene.traverse((child) => {
      if (child.isMesh) {
        meshes.push(child.name);
      }
    });

    console.log("===== MODEL MESHES =====");
    console.table(meshes);
  }, [scene]);

  const previousMesh = useRef(null);
  const previousColor = useRef(null);

  const handleClick = async (e) => {
    e.stopPropagation();

    const mesh = e.object;

    // Permanent click logger
    console.log("Clicked Mesh:", mesh.name);

    // Restore previous mesh
    if (
      previousMesh.current &&
      previousColor.current &&
      previousMesh.current.material?.color
    ) {
      previousMesh.current.material.color.copy(
        previousColor.current
      );

      if (previousMesh.current.material.emissive) {
        previousMesh.current.material.emissive.set("#000000");
        previousMesh.current.material.emissiveIntensity = 0;
      }
    }

    // Highlight current mesh
    if (mesh.material?.color) {
      previousMesh.current = mesh;
      previousColor.current = mesh.material.color.clone();

      mesh.material.color.set("#FFD54A");

      if (mesh.material.emissive) {
        mesh.material.emissive.set("#FFD54A");
        mesh.material.emissiveIntensity = 0.8;
      }
    }

    try {
      const res = await axios.get(
        `/api/mesh-info/${productId}/${mesh.name}`
      );

      setSelectedInfo(res.data);

      setPopupPosition({
        x: e.clientX + 20,
        y: e.clientY - 20,
      });
    } catch {
      console.log("No info for", mesh.name);
      setSelectedInfo(null);
    }
  };

  return (
    <primitive
      object={scene}
      scale={2}
      onClick={handleClick}
    />
  );
}