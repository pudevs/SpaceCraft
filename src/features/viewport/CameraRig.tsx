import { useEffect, useRef, type ComponentRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { useSceneStore } from '@/stores/useSceneStore';
import { useEditorStore } from '@/stores/useEditorStore';
import { getCatalogItem } from '@/features/catalog/sampleCatalog';
import { getScaledDimensions } from '@/engine/geometry/furnitureBounds';

type OrbitControlsRef = ComponentRef<typeof OrbitControls>;

const UP_AXIS = new THREE.Vector3(0, 1, 0);

export function CameraRig() {
  const controlsRef = useRef<OrbitControlsRef>(null);
  const perspRef = useRef<THREE.PerspectiveCamera>(null);
  const orthoRef = useRef<THREE.OrthographicCamera>(null);
  const lastReportedZoomRef = useRef<number>(100);

  const { size, invalidate } = useThree();

  const roomWidth = useSceneStore((s) => s.room.width);
  const roomLength = useSceneStore((s) => s.room.length);
  const roomHeight = useSceneStore((s) => s.room.height);
  const viewMode = useSceneStore((s) => s.camera.viewMode);
  const projection = useSceneStore((s) => s.camera.projection);
  const preset = useSceneStore((s) => s.camera.preset);

  const isDraggingFurniture = useEditorStore((s) => s.isDraggingFurniture);
  const isDraggingOpening = useEditorStore((s) => s.isDraggingOpening);
  const cameraCommand = useEditorStore((s) => s.cameraCommand);
  const setZoomPercent = useEditorStore((s) => s.setZoomPercent);

  const isOrthographic = viewMode === '2d' || projection === 'orthographic';
  const roomRadius = Math.max(2.6, Math.hypot(roomWidth, roomLength) * 0.65);

  const applyCameraPose = (targetPreset: 'isometric' | 'top' | 'front' | 'corner') => {
    const cam = isOrthographic ? orthoRef.current : perspRef.current;
    const controls = controlsRef.current;
    if (!cam || !controls) return;

    const targetY = viewMode === '2d' ? 0 : Math.min(1.0, roomHeight * 0.32);
    controls.target.set(0, targetY, 0);

    if (viewMode === '2d' || targetPreset === 'top') {
      cam.position.set(0, Math.max(12, roomRadius * 2.4), 0.001);
      if (cam instanceof THREE.OrthographicCamera) {
        const minViewport = Math.min(size.width, size.height);
        const span = Math.max(roomWidth, roomLength) + 2.4;
        cam.zoom = Math.max(20, (minViewport / span) * 0.78);
        cam.updateProjectionMatrix();
      }
    } else if (targetPreset === 'front') {
      const dist = roomRadius * 1.9;
      cam.position.set(0, roomHeight * 0.75, dist);
      if (cam instanceof THREE.OrthographicCamera) {
        cam.zoom = Math.max(30, Math.min(size.width, size.height) / (roomRadius * 2.6));
        cam.updateProjectionMatrix();
      }
    } else if (targetPreset === 'corner') {
      const dist = roomRadius * 1.65;
      cam.position.set(-dist * 0.9, roomHeight * 1.45, dist * 0.95);
      if (cam instanceof THREE.OrthographicCamera) {
        cam.zoom = Math.max(30, Math.min(size.width, size.height) / (roomRadius * 2.7));
        cam.updateProjectionMatrix();
      }
    } else {
      // Classic Roomify architectural isometric 3/4 view
      const dist = roomRadius * 1.68;
      cam.position.set(dist * 0.92, roomHeight * 1.62 + 1.2, dist * 0.96);
      if (cam instanceof THREE.OrthographicCamera) {
        cam.zoom = Math.max(30, Math.min(size.width, size.height) / (roomRadius * 2.85));
        cam.updateProjectionMatrix();
      }
    }

    cam.lookAt(controls.target);
    controls.update();
    invalidate();
  };

  // Reposition camera cleanly when viewMode, projection, or preset changes
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      applyCameraPose(viewMode === '2d' ? 'top' : preset);
    });
    return () => window.cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, projection, preset]);

  // Execute imperative camera commands from TopBar & bottom-left nav pad
  useEffect(() => {
    if (!cameraCommand) return;
    const cam = isOrthographic ? orthoRef.current : perspRef.current;
    const controls = controlsRef.current;
    if (!cam || !controls) return;

    const offset = cam.position.clone().sub(controls.target);

    switch (cameraCommand.type) {
      case 'reset':
        applyCameraPose(viewMode === '2d' ? 'top' : 'isometric');
        return;
      case 'top':
        applyCameraPose('top');
        return;
      case 'isometric':
        applyCameraPose('isometric');
        return;
      case 'front':
        applyCameraPose('front');
        return;
      case 'zoomIn':
        if (cam instanceof THREE.OrthographicCamera) {
          cam.zoom = Math.min(260, cam.zoom * 1.2);
          cam.updateProjectionMatrix();
        } else {
          offset.multiplyScalar(0.84);
          if (offset.length() >= 2.2) {
            cam.position.copy(controls.target).add(offset);
          }
        }
        break;
      case 'zoomOut':
        if (cam instanceof THREE.OrthographicCamera) {
          cam.zoom = Math.max(18, cam.zoom / 1.2);
          cam.updateProjectionMatrix();
        } else {
          offset.multiplyScalar(1.2);
          if (offset.length() <= 32) {
            cam.position.copy(controls.target).add(offset);
          }
        }
        break;
      case 'orbitLeft':
        if (viewMode === '3d') {
          offset.applyAxisAngle(UP_AXIS, -Math.PI / 8);
          cam.position.copy(controls.target).add(offset);
        } else {
          controls.target.x -= 0.5;
          cam.position.x -= 0.5;
        }
        break;
      case 'orbitRight':
        if (viewMode === '3d') {
          offset.applyAxisAngle(UP_AXIS, Math.PI / 8);
          cam.position.copy(controls.target).add(offset);
        } else {
          controls.target.x += 0.5;
          cam.position.x += 0.5;
        }
        break;
      case 'orbitUp':
        if (viewMode === '3d') {
          const spherical = new THREE.Spherical().setFromVector3(offset);
          spherical.phi = Math.max(0.18, spherical.phi - 0.16);
          offset.setFromSpherical(spherical);
          cam.position.copy(controls.target).add(offset);
        } else {
          controls.target.z -= 0.5;
          cam.position.z -= 0.5;
        }
        break;
      case 'orbitDown':
        if (viewMode === '3d') {
          const spherical = new THREE.Spherical().setFromVector3(offset);
          spherical.phi = Math.min(Math.PI / 2 - 0.08, spherical.phi + 0.16);
          offset.setFromSpherical(spherical);
          cam.position.copy(controls.target).add(offset);
        } else {
          controls.target.z += 0.5;
          cam.position.z += 0.5;
        }
        break;
      case 'focusSelected': {
        const sceneState = useSceneStore.getState();
        const selected = sceneState.furniture.find((f) => f.id === sceneState.selectedFurnitureId);
        if (!selected || selected.visible === false) return;
        const cat = getCatalogItem(selected.catalogId);
        const dims = cat
          ? getScaledDimensions(cat.dimensions, selected.scale)
          : { width: 0.8, depth: 0.8, height: 0.8 };
        const focusY = viewMode === '2d' ? 0 : selected.position[1] + dims.height * 0.45;
        controls.target.set(selected.position[0], focusY, selected.position[2]);

        const objRadius = Math.max(1.2, Math.hypot(dims.width, dims.depth, dims.height));
        if (viewMode === '2d') {
          cam.position.set(selected.position[0], Math.max(12, roomRadius * 2.4), selected.position[2] + 0.001);
          if (cam instanceof THREE.OrthographicCamera) {
            const minViewport = Math.min(size.width, size.height);
            cam.zoom = Math.min(220, Math.max(45, (minViewport / (objRadius * 2.4)) * 0.85));
            cam.updateProjectionMatrix();
          }
        } else if (cam instanceof THREE.OrthographicCamera) {
          const dir = offset.lengthSq() > 0.01 ? offset.normalize() : new THREE.Vector3(1, 0.9, 1).normalize();
          cam.position.copy(controls.target).addScaledVector(dir, roomRadius * 2.2);
          const minViewport = Math.min(size.width, size.height);
          cam.zoom = Math.min(220, Math.max(45, (minViewport / (objRadius * 2.6)) * 0.85));
          cam.updateProjectionMatrix();
        } else {
          const dir = offset.lengthSq() > 0.01 ? offset.normalize() : new THREE.Vector3(1, 0.8, 1).normalize();
          const dist = Math.min(12, Math.max(2.4, objRadius * 2.4));
          cam.position.copy(controls.target).addScaledVector(dir, dist);
        }
        cam.lookAt(controls.target);
        break;
      }
    }

    controls.update();
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraCommand]);

  const handleControlsChange = () => {
    const cam = isOrthographic ? orthoRef.current : perspRef.current;
    const controls = controlsRef.current;
    if (!cam || !controls) return;

    let pct: number;
    if (cam instanceof THREE.OrthographicCamera) {
      const baseZoom = Math.max(30, Math.min(size.width, size.height) / (roomRadius * 2.8));
      pct = Math.round((cam.zoom / baseZoom) * 100);
    } else {
      const dist = cam.position.distanceTo(controls.target);
      const baseDist = roomRadius * 2.25;
      pct = Math.round((baseDist / Math.max(1.5, dist)) * 100);
    }

    const clampedPct = Math.min(400, Math.max(20, pct));
    if (Math.abs(clampedPct - lastReportedZoomRef.current) >= 2) {
      lastReportedZoomRef.current = clampedPct;
      setZoomPercent(clampedPct);
    }
  };

  return (
    <>
      <PerspectiveCamera
        ref={perspRef}
        makeDefault={!isOrthographic}
        fov={38}
        near={0.1}
        far={120}
        position={[6.5, 5.8, 6.8]}
      />
      <OrthographicCamera
        ref={orthoRef}
        makeDefault={isOrthographic}
        near={0.1}
        far={120}
        zoom={75}
        position={[0, 14, 0.001]}
      />
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enabled={!isDraggingFurniture && !isDraggingOpening}
        enableDamping
        dampingFactor={0.08}
        enableRotate={viewMode === '3d'}
        enablePan
        enableZoom
        screenSpacePanning={viewMode === '2d'}
        minDistance={2.2}
        maxDistance={32}
        minZoom={18}
        maxZoom={260}
        minPolarAngle={viewMode === '2d' ? 0 : 0.12}
        maxPolarAngle={viewMode === '2d' ? 0 : Math.PI / 2 - 0.04}
        touches={{
          ONE: viewMode === '2d' ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE,
          TWO: THREE.TOUCH.DOLLY_PAN,
        }}
        onChange={handleControlsChange}
      />
    </>
  );
}
