/*import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Stage, useGLTF } from "@react-three/drei";

import iphone17 from "../../assets/models/iphone17.glb";

function Phone() {
  const { scene } = useGLTF(iphone17);

  return (
    <primitive
      object={scene}
      scale={2}
      onClick={(e) => {
        e.stopPropagation();

        console.log("Clicked Mesh:", e.object.name);

        if (
          e.object.material &&
          e.object.material.color
        ) {
          e.object.material.color.set("red");
        }
      }}
    />
  );
}
export default function ModelViewer() {
  return (
    <Canvas
      camera={{ position: [0, 0, 5], fov: 45 }}
      style={{
        background: "#2b2b2b",
        borderRadius: "16px",
      }}
    >
      <ambientLight intensity={1.5} />

      <directionalLight
        position={[5, 5, 5]}
        intensity={2}
      />

      <Stage
        environment="city"
        intensity={1}
        adjustCamera
      >
        <Phone />
      </Stage>

      <OrbitControls
        makeDefault
        enableRotate
        enableZoom
        enablePan={false}
      />
    </Canvas>
  );
} */
 
/*
  import { useState } from "react";

import { Canvas } from "@react-three/fiber";
import { OrbitControls, Stage } from "@react-three/drei";

import Phone from "./Phone";
import InfoPopup from "./InfoPopup";

export default function ModelViewer({ productId }) {
  const [selectedInfo, setSelectedInfo] = useState(null);

  return (
    <div className="relative w-full h-full">

      <Canvas
        camera={{ position: [0, 0, 5], fov: 45 }}
        style={{
          background: "#2b2b2b",
          borderRadius: "16px",
        }}
        onPointerMissed={() => setSelectedInfo(null)}
      >
        <ambientLight intensity={1.5} />

        <directionalLight
          position={[5, 5, 5]}
          intensity={2}
        />

        <Stage
          environment="city"
          intensity={1}
          adjustCamera
        >
          <Phone
            productId={productId}
            setSelectedInfo={setSelectedInfo}
          />
        </Stage>

        <OrbitControls
          makeDefault
          enableRotate
          enableZoom
          enablePan={false}
        />
      </Canvas>

      <InfoPopup
        info={selectedInfo}
        onClose={() => setSelectedInfo(null)}
      />

    </div>
  );
}
*/



import { useState } from "react";

import { Canvas } from "@react-three/fiber";
import { OrbitControls, Stage } from "@react-three/drei";

import Phone from "./Phone";
import InfoPopup from "./InfoPopup";

export default function ModelViewer({
  productId,
  model3d,
}) {
  const [selectedInfo, setSelectedInfo] = useState(null);

  // Popup position
  const [popupPosition, setPopupPosition] = useState({
    x: 30,
    y: 30,
  });

  return (
    <div className="relative w-full h-full">

      <Canvas
        camera={{ position: [0, 0, 5], fov: 45 }}
        style={{
          background: "#2b2b2b",
          borderRadius: "16px",
        }}
       onPointerMissed={() => {
  setSelectedInfo(null);
}}
      >
        <ambientLight intensity={1.5} />

        <directionalLight
          position={[5, 5, 5]}
          intensity={2}
        />

        <Stage
          environment="city"
          intensity={1}
          adjustCamera
        >
                    <Phone
  productId={productId}
  model3d={model3d}
  setSelectedInfo={setSelectedInfo}
  setPopupPosition={setPopupPosition}
/>
        </Stage>

        <OrbitControls
          makeDefault
          enableRotate
          enableZoom
          enablePan={false}
        />
      </Canvas>

      <InfoPopup
        info={selectedInfo}
        position={popupPosition}
        onClose={() => setSelectedInfo(null)}
      />

    </div>
  );
}