import { Component, memo, Suspense, useRef, useState } from "react";
import axios from "axios";
import { Canvas } from "@react-three/fiber";
import { Html, OrbitControls, Stage } from "@react-three/drei";

import Phone from "./Phone";
import InfoPopup from "./InfoPopup";

function HotspotMarker({ hotspot, index, editable, onSelect }) {
  const position = hotspot.position || {};

  return (
    <Html
      position={[Number(position.x), Number(position.y), Number(position.z)]}
      center
      zIndexRange={[50, 0]}
    >
      <button
        type="button"
        aria-label={`${editable ? "Edit" : "View"} ${hotspot.title || `feature ${index + 1}`}`}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(hotspot, event);
        }}
        className={
          editable
            ? "flex h-8 min-w-8 items-center justify-center rounded-full border-2 border-white bg-slate-900 px-2 text-xs font-semibold text-white shadow-lg transition hover:scale-110"
            : "h-10 w-10 cursor-pointer rounded-full bg-transparent"
        }
      >
        {editable ? index + 1 : null}
      </button>
    </Html>
  );
}

class ModelViewerErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previousProps) {
    if (previousProps.model3d !== this.props.model3d && this.state.failed) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="flex h-full min-h-40 items-center justify-center rounded-2xl bg-slate-950 p-6 text-center text-sm text-white">
          This 3D model could not be loaded. Check the GLB file and try again.
        </div>
      );
    }
    return this.props.children;
  }
}

function ModelViewerCanvas({
  productId,
  model3d,
  hotspots = [],
  editable = false,
  onPlaceHotspot,
  onSelectHotspot,
  onModelLoaded,
  className = "relative h-full w-full",
}) {
  const viewerRef = useRef(null);
  const [selectedInfo, setSelectedInfo] = useState(null);
  const [popupPosition, setPopupPosition] = useState(null);

  function getViewerPosition(event) {
    const bounds = viewerRef.current?.getBoundingClientRect();
    if (!bounds || typeof event?.clientX !== "number" || typeof event?.clientY !== "number") {
      return null;
    }
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }

  async function handleSurfaceClick(event) {
    if (editable) {
      onPlaceHotspot?.({
        x: event.point.x,
        y: event.point.y,
        z: event.point.z,
      });
      return;
    }

    if (hotspots.length > 0) {
      const clicked = event.point;
      const nearestHotspot = hotspots.reduce((nearest, hotspot) => {
        const position = hotspot.position || {};
        const distance = Math.hypot(
          Number(position.x) - clicked.x,
          Number(position.y) - clicked.y,
          Number(position.z) - clicked.z
        );
        return !nearest || distance < nearest.distance
          ? { hotspot, distance }
          : nearest;
      }, null);
      if (nearestHotspot) {
        setSelectedInfo(nearestHotspot.hotspot);
        setPopupPosition(getViewerPosition(event));
        return;
      }
    }

    if (!productId) return;
    const meshName = event.object?.name;
    if (!meshName) return;

    try {
      const response = await axios.get(
        `/api/mesh-info/${productId}/${encodeURIComponent(meshName)}`
      );
      setSelectedInfo(response.data);
      setPopupPosition(getViewerPosition(event));
    } catch (error) {
      if (error.response?.status !== 404) {
        console.error("Could not load 3D mesh details:", error);
      }
      setSelectedInfo(null);
    }
  }

  function handleSelectHotspot(hotspot, event) {
    if (editable) {
      onSelectHotspot?.(hotspot);
      return;
    }
    setSelectedInfo(hotspot);
    setPopupPosition(getViewerPosition(event));
  }

  return (
    <div ref={viewerRef} className={className}>
      <Canvas
        frameloop="demand"
        dpr={[1, 1.5]}
        camera={{ position: [0, 0, 5], fov: 45 }}
        style={{ background: "#2b2b2b", borderRadius: "16px" }}
        onPointerMissed={() => setSelectedInfo(null)}
      >
        <ambientLight intensity={1.5} />
        <directionalLight position={[5, 5, 5]} intensity={2} />
        <Suspense
          fallback={
            <Html center>
              <span className="rounded-full bg-white/90 px-4 py-2 text-xs font-medium text-slate-800 shadow">
                Loading 3D model...
              </span>
            </Html>
          }
        >
          <Stage environment="city" intensity={1} adjustCamera>
            <Phone
              model3d={model3d}
              onSurfaceClick={handleSurfaceClick}
              onModelLoaded={onModelLoaded}
            />
          </Stage>
          {hotspots.map((hotspot, index) => (
            <HotspotMarker
              key={hotspot.id || `${index}-${hotspot.title}`}
              hotspot={hotspot}
              index={index}
              editable={editable}
              onSelect={handleSelectHotspot}
            />
          ))}
        </Suspense>
        <OrbitControls
          makeDefault
          enableRotate
          enableZoom
          enablePan={false}
        />
      </Canvas>

      {!editable && (
        <InfoPopup
          info={selectedInfo}
          position={popupPosition}
          containerRef={viewerRef}
          onClose={() => setSelectedInfo(null)}
        />
      )}
    </div>
  );
}

function ModelViewer(props) {
  return (
    <ModelViewerErrorBoundary model3d={props.model3d}>
      <ModelViewerCanvas {...props} />
    </ModelViewerErrorBoundary>
  );
}

export default memo(ModelViewer);
