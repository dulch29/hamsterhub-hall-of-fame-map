import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Kid } from "../types";
import type { ProvinceFeature } from "../geo/provinces";
import { generateProvincePins, provinceNames } from "../geo/provinces";
import { projectLngLat } from "../geo/project";
import { clusterPoints, fanOut, type ScreenCluster } from "../cluster/screen";
import { awardView, separateAwardGroups, awardAtScreenPoint } from "./awardView";
import {
  PIN_HEIGHT,
  buildingScaleForView,
  createAwards,
  summarizeAwards,
  type AwardSummary,
  type AwardPlacement,
  type AwardArtwork,
} from "./awards";
import { decorateAward } from "./awardDecoration";
import { createAwardBeacons } from "./awardBeacon";
import { createBuildingFireworks } from "./fireworks";
import { getMapEventById } from "./events/eventRegistry";
import { createMapEventManager } from "./events/mapEventManager";
import type { MapEventActionCue, MapEventId } from "./events/types";
import { landingHeight, prepareLandingCamera, LANDING_DURATION } from "./provinceLanding";
import { createProvinceGeometry } from "./provinceGeometry";
import type { MapFailure } from "./mapFailure";
import { bubbleFocusX, isLandscapePhone } from "../ui/bubbleLayout";
export type AwardSelection = { kidId: string; x: number; y: number; width: number; height: number };
type Props = {
  kids: Kid[];
  features: ProvinceFeature[];
  onSelect: (id: string) => void;
  onCluster: (ids: string[]) => void;
  onFailure: (reason: MapFailure) => void;
  preview?: boolean;
  previewArtwork?: AwardArtwork;
  previewRecipientCounts?: Record<string, number>;
  previewProjectCounts?: Record<string, number>;
  onFirework?: (leadKidId: string) => void;
  onAwardSelection?: (selection: AwardSelection | null) => void;
  onAwardDismissRequest?: (animate: boolean) => void;
  awardDismissal?: { request: number; animate: boolean };
  awardFocus?: { request: number; kidId: string; animate: boolean } | null;
  onMapEventSelect?: (eventId: MapEventId) => void;
  onMapEventSpawn?: (eventId: MapEventId) => void;
  onMapEventAction?: (eventId: MapEventId, cue: MapEventActionCue) => void;
  onMapEventDismiss?: () => void;
  activeMapEventId?: MapEventId | null;
  summonMapEvent?: { id: MapEventId; request: number } | null;
};
const mapPoint = (lng: number, lat: number) => {
  const point = projectLngLat({ lng, lat });
  return new THREE.Vector2(point.x, point.y);
};
let cachedProvinceAdjacency: Map<Kid["province"], Kid["province"][]> | null = null;
export default function ThailandMap(props: Props) {
  const [motionPaused, setMotionPaused] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const callbacks = useRef(props);
  callbacks.current = props;
  const actions = useRef<{
    zoom: (factor: number, animate: boolean) => void;
    reset: (animate: boolean) => void;
    finishEntrance: () => void;
    pauseAwards: (paused: boolean) => void;
    dismissAward: (animate: boolean) => void;
    focusAward: (kidId: string, animate: boolean) => void;
    pinMapEvent: (id: MapEventId | null) => void;
    summonMapEvent: (id: MapEventId) => void;
  } | null>(null);
  const updateKids = useRef<((kids: readonly Kid[]) => void) | null>(null);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      callbacks.current.onFailure("webgl-init");
      return;
    }
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-8, 8, 8, -8, 0.1, 100);
    camera.position.set(0, 19, 10);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setClearColor(0xeaf4ff, 0);
    renderer.domElement.setAttribute(
      "aria-label",
      "Interactive 3D map of Thailand. Tab to a maker's badge or use the student list for keyboard navigation.",
    );
    renderer.domElement.setAttribute("role", "img");
    element.append(renderer.domElement);
    const labels = document.createElement("div");
    labels.className = "map-markers";
    element.append(labels);
    const eventLayer = document.createElement("div");
    eventLayer.className = "map-events";
    element.append(eventLayer);
    const status = document.createElement("span");
    status.className = "map-status";
    status.setAttribute("aria-live", "polite");
    status.setAttribute("aria-atomic", "true");
    element.append(status);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, -0.2);
    controls.enableDamping = false;
    controls.minZoom = props.preview ? 0.75 : 1;
    controls.maxZoom = props.preview ? 4.2 : 8;
    controls.minPolarAngle = 0.15;
    controls.maxPolarAngle = 0.85;
    controls.enablePan = !props.preview;
    controls.touches = { ONE: props.preview ? THREE.TOUCH.ROTATE : THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    controls.mouseButtons = {
      LEFT: props.preview ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    controls.update();
    scene.add(new THREE.HemisphereLight(0xe9f5ff, 0x25446c, props.preview ? 2.2 : 2.8));
    const sun = new THREE.DirectionalLight(0xffffff, 2.1);
    sun.position.set(-3, 12, 5);
    scene.add(sun);
    if (props.preview) {
      const rim = new THREE.DirectionalLight(0x79b9ff, 2.6);
      rim.position.set(5, 6, -8);
      scene.add(rim);
    }
    const resources: { dispose: () => void }[] = [];
    const provinceMaterials: {
      code: Kid["province"];
      material: THREE.MeshStandardMaterial;
      baseColor: number;
    }[] = [];
    const colors = props.preview
      ? [0x4c85bc, 0x6095c4, 0x417bae, 0x6a9bc9, 0x528dbd]
      : [0xabcff1, 0xb5d7f3, 0xa3c6e9, 0xc3ddf5, 0x97bee6];
    const sides = new THREE.MeshStandardMaterial({ color: 0x163c68, roughness: 0.6, metalness: 0.15 });
    resources.push(sides);
    const landBounds = new THREE.Box3();
    const provinceGroups = new Map<Kid["province"], THREE.Group>();

    // Build adjacency among all provinces to contrast connected active lands
    let provinceAdjacency = cachedProvinceAdjacency;
    if (!provinceAdjacency) {
      const coordsByProvince = new Map<Kid["province"], Set<string>>();
      for (const feature of props.features) {
        const code = feature.properties.code;
        const coords = new Set<string>();
        const geom = feature.geometry;
        const polys = geom.type === "Polygon" ? [(geom as any).coordinates] : (geom as any).coordinates;
        for (const poly of polys ?? []) {
          for (const pt of poly[0] ?? []) {
            coords.add(`${pt[0].toFixed(3)},${pt[1].toFixed(3)}`);
          }
        }
        coordsByProvince.set(code, coords);
      }
      provinceAdjacency = new Map<Kid["province"], Kid["province"][]>();
      const provCodes = [...coordsByProvince.keys()];
      for (let i = 0; i < provCodes.length; i++) {
        const c1 = provCodes[i]!;
        const set1 = coordsByProvince.get(c1)!;
        const neighbors: Kid["province"][] = [];
        for (let j = 0; j < provCodes.length; j++) {
          if (i === j) continue;
          const c2 = provCodes[j]!;
          const set2 = coordsByProvince.get(c2)!;
          let shared = 0;
          for (const pt of set1) {
            if (set2.has(pt)) {
              shared++;
              if (shared >= 2) break;
            }
          }
          if (shared >= 2) neighbors.push(c2);
        }
        provinceAdjacency.set(c1, neighbors);
      }
      cachedProvinceAdjacency = provinceAdjacency;
    }

    const computeActiveTones = (activeSet: Set<Kid["province"]>) => {
      const tones = new Map<Kid["province"], "bright" | "dark" | "standard">();
      const sorted = [...activeSet].sort();
      for (const code of sorted) {
        const neighbors = (provinceAdjacency.get(code) ?? []).filter((n) => activeSet.has(n));
        if (neighbors.length === 0) {
          tones.set(code, "standard");
        } else {
          const neighborTones = new Set(neighbors.map((n) => tones.get(n)));
          tones.set(code, neighborTones.has("bright") ? "dark" : "bright");
        }
      }
      return tones;
    };
    props.features.forEach((feature, index) => {
      const provinceGroup = new THREE.Group();
      provinceGroups.set(feature.properties.code, provinceGroup);
      scene.add(provinceGroup);
      const polygons =
        feature.geometry.type === "Polygon"
          ? [feature.geometry.coordinates]
          : feature.geometry.coordinates;
      const baseColor = colors[index % colors.length]!;
      const material = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: props.preview ? 0.38 : 0.85,
        metalness: props.preview ? 0.12 : 0,
      });
      provinceMaterials.push({
        code: feature.properties.code,
        material,
        baseColor,
      });
      const lineMaterial = new THREE.LineBasicMaterial({
        color: 0xf3f8ff,
        transparent: true,
        opacity: props.preview ? 0.3 : 0.85,
      });
      resources.push(material, lineMaterial);
      const shapes: THREE.Shape[] = [];
      polygons.forEach((polygon) => {
        const ring = polygon[0];
        if (!ring || ring.length < 4) return;
        const toPath = (points: number[][]) =>
          points.map((p) => mapPoint(p[0]!, p[1]!));
        const shape = new THREE.Shape(toPath(ring));
        polygon
          .slice(1)
          .forEach((hole) => shape.holes.push(new THREE.Path(toPath(hole))));
        shapes.push(shape);
      });
      const { geometry, outline } = createProvinceGeometry(shapes, props.preview ? .24 : .16);
      provinceGroup.add(new THREE.Mesh(geometry, props.preview ? [material, sides] : material));
      provinceGroup.add(new THREE.LineSegments(outline, lineMaterial));
      landBounds.expandByObject(provinceGroup);
      resources.push(geometry, outline);
    });
    const homeTarget = props.preview ? landBounds.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, 0, -0.2);
    const homePosition = homeTarget.clone().add(props.preview
      ? new THREE.Vector3(-10, 19, 12)
      : new THREE.Vector3(0, 19, 10.2));
    let silLeft = Infinity, silRight = -Infinity;
    let silBottom = Infinity, silTop = -Infinity;
    if (props.preview) {
      controls.target.copy(homeTarget);
      camera.position.copy(homePosition);
      controls.update();
      camera.updateMatrixWorld();
      // Center the visible silhouette; a rotated world bounding box biases it left and vertically off-center.
      const vertex = new THREE.Vector3();
      for (const province of provinceGroups.values()) {
        province.updateMatrixWorld(true);
        const land = province.children[0] as THREE.Mesh<THREE.BufferGeometry>;
        const vertices = land.geometry.getAttribute("position");
        const stride = Math.max(1, Math.floor(vertices.count / 30));
        for (let index = 0; index < vertices.count; index += stride) {
          vertex.fromBufferAttribute(vertices, index).applyMatrix4(land.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
          silLeft = Math.min(silLeft, vertex.x);
          silRight = Math.max(silRight, vertex.x);
          silBottom = Math.min(silBottom, vertex.y);
          silTop = Math.max(silTop, vertex.y);
        }
      }
      const shiftX = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar((silLeft + silRight) / 2);
      const shiftY = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar((silBottom + silTop) / 2);
      homeTarget.add(shiftX).add(shiftY);
      homePosition.add(shiftX).add(shiftY);
      controls.target.copy(homeTarget);
      camera.position.copy(homePosition);
      controls.update();
    }
    camera.updateMatrixWorld();
    const landView = new THREE.Box3();
    for (const x of [landBounds.min.x, landBounds.max.x])
      for (const y of [landBounds.min.y, landBounds.max.y])
        for (const z of [landBounds.min.z, landBounds.max.z])
          landView.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse));
    const pinGeometry = new THREE.SphereGeometry(0.065, 10, 8);
    const pinMaterial = new THREE.MeshStandardMaterial({
      color: 0x16325b,
      roughness: 0.4,
    });
    let pinMesh = new THREE.InstancedMesh(pinGeometry, pinMaterial, 500);
    pinMesh.count = 0;
    const matrix = new THREE.Matrix4();
    let positions: { id: string; position: THREE.Vector3 }[] = [];
    scene.add(pinMesh);
    resources.push(pinGeometry, pinMaterial);
    const awards = props.preview ? createAwards(scene) : null;
    const beacons = props.preview ? createAwardBeacons(element) : null;
    const fireworks = props.preview ? createBuildingFireworks(scene) : null;
    const mapEvents = props.preview
      ? createMapEventManager(scene, {
          surfaceY: 0.24,
          onEventSpawn: (eventId) => callbacks.current.onMapEventSpawn?.(eventId),
          onEventAction: (eventId, cue) => callbacks.current.onMapEventAction?.(eventId, cue),
        })
      : null;
    let fireworkTimer = 0;
    let awardPlacements: AwardPlacement[] = [];
    let awardFrame = 0;
    let awardTime = 0;
    let lastAwardFrame: number | null = null;
    let awardsPaused = motionPaused;
    let awardsTurning = false;
    let kidNames = new Map<string, string>();
    let kidProvinces = new Map<string, Kid["province"]>();
    const markerButtons = new Map<string, HTMLButtonElement>();
    let width = 1,
      height = 1,
      frame = 0;
    let fanIds: string[] | null = null;
    let fanPage = 0;
    let restoreFanPageFocus = false;
    let pendingFocusId: string | null = null;
    let selectedPinId: string | null = null;
    let reportedSelection = "";
    let awardReturnView: { position: THREE.Vector3; target: THREE.Vector3; zoom: number } | null = null;
    let eventReturnView: { position: THREE.Vector3; target: THREE.Vector3; zoom: number } | null = null;
    let trackedEventId: MapEventId | null = null;
    let trackedEventFollow = false;
    const eventAnchorScratch = new THREE.Vector3();
    const eventFrameOffsetScratch = new THREE.Vector3();
    const eventDesiredTargetScratch = new THREE.Vector3();
    const eventDeltaScratch = new THREE.Vector3();
    let hoveredMarkerKey: string | null = null;
    let stopped = false;
    let contextLost = false;
    let recoveryTimer: ReturnType<typeof setTimeout> | undefined;
    element.dataset.context = "ready";
    element.dataset.moving = "false";
    element.dataset.trackedEvent = "";
    element.dataset.cameraFollow = "false";
    let sceneDirty = true;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const landingOrder = [...provinceGroups.values()]
      .map((group) => ({ group, z: new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3()).z }))
      .sort((a, b) => a.z - b.z).map(({ group }) => group);
    let landingFrame = 0;
    let landingStarted: number | null = null;
    let landingComplete = !props.preview || reducedMotion.matches || document.hidden;
    // Lift the lowest land corner beyond the sky edge for this fitted viewport.
    const skyLift = () => {
      const previous = camera.position.clone();
      const lift = prepareLandingCamera(camera, landBounds);
      homePosition.add(camera.position.clone().sub(previous));
      return lift;
    };
    let landingLift = landingComplete ? 0 : skyLift();
    element.dataset.landing = landingComplete ? "settled" : "falling";
    element.dataset.hidden = String(document.hidden);
    if (!landingComplete) landingOrder.forEach((group, index) => {
      group.position.y = landingHeight(0, index, landingOrder.length, landingLift);
    });
    const finishLanding = () => {
      if (landingComplete) return;
      cancelAnimationFrame(landingFrame);
      landingComplete = true;
      landingOrder.forEach((group) => { group.position.y = 0; });
      element.dataset.landing = "settled";
      sceneDirty = true;
      requestDraw();
    };
    const tickLanding = (now: number) => {
      if (stopped || contextLost || landingComplete) return;
      landingStarted ??= now;
      awardTime = awardsPaused ? 0 : now - landingStarted;
      landingOrder.forEach((group, index) => { group.position.y = landingHeight(now - landingStarted!, index, landingOrder.length, landingLift); });
      sceneDirty = true;
      if (now - landingStarted >= LANDING_DURATION) {
        lastAwardFrame = now;
        finishLanding();
      }
      draw();
      if (!landingComplete) landingFrame = requestAnimationFrame(tickLanding);
    };
    let cameraFrame = 0;
    let movingCamera = false;
    let finishCamera: (() => void) | null = null;
    const stopCamera = () => {
      cancelAnimationFrame(cameraFrame);
      movingCamera = false;
      finishCamera = null;
      element.dataset.moving = "false";
    };
    const moveCamera = (
      position: THREE.Vector3, target: THREE.Vector3, zoom: number, animate: boolean,
      onComplete?: () => void,
      options?: { durationMs?: number; getDynamicTarget?: () => THREE.Vector3 | null },
    ) => {
      finishLanding();
      stopCamera();
      fanIds = null;
      fanPage = 0;
      status.textContent = "";
      const fromPosition = camera.position.clone();
      const fromTarget = controls.target.clone();
      const fromZoom = camera.zoom;
      const baseOffset = position.clone().sub(target);
      const duration = animate && !contextLost && !reducedMotion.matches && !document.hidden
        ? (options?.durationMs ?? 240)
        : 0;
      const start = performance.now();
      movingCamera = true;
      element.dataset.moving = "true";
      const dynamicPos = new THREE.Vector3();
      const tick = (now: number) => {
        if (stopped) return;
        const progress = duration ? THREE.MathUtils.clamp((now - start) / duration, 0, 1) : 1;
        const eased = 1 - (1 - progress) ** 3;
        const liveTarget = options?.getDynamicTarget?.() ?? target;
        dynamicPos.copy(liveTarget).add(baseOffset);
        camera.position.lerpVectors(fromPosition, dynamicPos, eased);
        controls.target.lerpVectors(fromTarget, liveTarget, eased);
        camera.zoom = THREE.MathUtils.lerp(fromZoom, zoom, eased);
        camera.updateProjectionMatrix();
        controls.update();
        sceneDirty = true;
        if (progress === 1) {
          stopCamera();
          onComplete?.();
        }
        draw();
        if (progress < 1) cameraFrame = requestAnimationFrame(tick);
      };
      finishCamera = () => tick(start + duration);
      tick(start);
    };
    const computeEventFrameTarget = (anchor: THREE.Vector3, zoom: number, out: THREE.Vector3): THREE.Vector3 => {
      out.set(
        THREE.MathUtils.clamp(anchor.x, -5.5, 5.5),
        anchor.y,
        THREE.MathUtils.clamp(anchor.z, -8.5, 8.5),
      );
      const portraitPhone = width <= 700 && !isLandscapePhone({ width, height });
      if (portraitPhone) {
        eventFrameOffsetScratch
          .setFromMatrixColumn(camera.matrixWorld, 1)
          .multiplyScalar((-0.12 * (camera.top - camera.bottom)) / zoom);
        out.add(eventFrameOffsetScratch);
      } else {
        eventFrameOffsetScratch
          .setFromMatrixColumn(camera.matrixWorld, 0)
          .multiplyScalar((-0.12 * (camera.right - camera.left)) / zoom);
        out.add(eventFrameOffsetScratch);
      }
      return out;
    };
    const focusMapEventCamera = (id: MapEventId, animate: boolean) => {
      if (!props.preview || !mapEvents) return;
      const descriptor = getMapEventById(id);
      if (!descriptor) return;
      if (!mapEvents.getEventAnchor(id, eventAnchorScratch)) return;

      finishLanding();
      if (!eventReturnView) {
        eventReturnView = awardReturnView
          ? {
              position: awardReturnView.position.clone(),
              target: awardReturnView.target.clone(),
              zoom: awardReturnView.zoom,
            }
          : {
              position: camera.position.clone(),
              target: controls.target.clone(),
              zoom: camera.zoom,
            };
      }
      trackedEventId = id;
      trackedEventFollow = descriptor.cameraMode === "follow";
      element.dataset.trackedEvent = id;
      element.dataset.cameraFollow = String(trackedEventFollow);

      const targetZoom = Math.min(controls.maxZoom, Math.max(camera.zoom, descriptor.focusZoom));
      const desiredTarget = computeEventFrameTarget(eventAnchorScratch, targetZoom, new THREE.Vector3());
      const camOffset = camera.position.clone().sub(controls.target);
      const desiredPos = desiredTarget.clone().add(camOffset);

      moveCamera(desiredPos, desiredTarget, targetZoom, animate, undefined, {
        durationMs: 360,
        getDynamicTarget: trackedEventFollow
          ? () => {
              if (!mapEvents.getEventAnchor(id, eventAnchorScratch)) return null;
              return computeEventFrameTarget(eventAnchorScratch, targetZoom, eventDesiredTargetScratch);
            }
          : undefined,
      });
    };
    const releaseMapEventCamera = (restoreView: boolean, animate: boolean) => {
      trackedEventId = null;
      trackedEventFollow = false;
      element.dataset.trackedEvent = "";
      element.dataset.cameraFollow = "false";
      if (restoreView && eventReturnView && selectedPinId === null) {
        const view = eventReturnView;
        moveCamera(view.position, view.target, view.zoom, animate, () => {
          eventReturnView = null;
        }, { durationMs: 320 });
      } else {
        eventReturnView = null;
      }
    };
    const draw = () => {
      if (stopped || contextLost) return;
      if (props.preview) sceneDirty = true;
      camera.updateMatrixWorld();
      if (props.preview) {
        element.dataset.cameraTarget = controls.target.toArray().map((value) => value.toFixed(5)).join(",");
        element.dataset.cameraTilt = controls.getPolarAngle().toFixed(5);
        element.dataset.cameraAngle = controls.getAzimuthalAngle().toFixed(5);
        element.dataset.cameraZoom = camera.zoom.toFixed(5);
        element.dataset.selectedProvince = selectedPinId ? kidProvinces.get(selectedPinId) ?? "" : "";
        const activeSet = new Set(kidProvinces.values());
        const activeTones = computeActiveTones(activeSet);
        provinceMaterials.forEach(({ code, material, baseColor }) => {
          const active = activeSet.has(code);
          const selected = code === kidProvinces.get(selectedPinId ?? "");
          if (selected) {
            material.color.setHex(0xdcfff0);
            material.emissive.setHex(0x28795d);
          } else if (active) {
            const tone = activeTones.get(code) ?? "standard";
            material.color.setHex(tone === "bright" ? 0xd2f7ec : tone === "dark" ? 0x68c0ab : 0xa9eddb);
            material.emissive.setHex(tone === "bright" ? 0x226c55 : tone === "dark" ? 0x0e3a2e : 0x164b3b);
          } else {
            material.color.setHex(baseColor);
            material.emissive.setHex(0);
          }
        });
      }
      const positionById = new Map(positions.map((p) => [p.id, p.position]));
      const projectedPoints = positions
        .map((p) => {
          const s = p.position.clone().project(camera);
          return {
            id: p.id,
            x: ((s.x + 1) * width) / 2,
            y: ((1 - s.y) * height) / 2,
          };
        });
      const points = projectedPoints.filter(
          (p) =>
            p.x > -24 && p.x < width + 24 && p.y > -24 && p.y < height + 24,
        );
      const selectedPoint = props.preview ? projectedPoints.find((p) => p.id === selectedPinId) : undefined;
      const portraitPhone = width <= 700 && !isLandscapePhone({ width, height });
      const clusterPreview = props.preview && camera.zoom < (portraitPhone ? 2.4 : 2.1);
      let groups: ScreenCluster[] = !props.preview || clusterPreview
        ? clusterPoints(points.filter((p) => p !== selectedPoint), props.preview ? (portraitPhone ? 28 : 34) : 36)
        : points.map((p) => ({ ...p, ids: [p.id] }));
      if ((!props.preview || clusterPreview) && selectedPoint) {
        if (!props.preview) groups = separateAwardGroups(groups, selectedPoint, width, height);
        groups.push({ ...selectedPoint, ids: [selectedPoint.id] });
      }
      const selectionKey = selectedPoint
        ? `${selectedPoint.id}:${selectedPoint.x.toFixed(1)}:${selectedPoint.y.toFixed(1)}:${width}:${height}`
        : "";
      if (selectionKey !== reportedSelection) {
        reportedSelection = selectionKey;
        callbacks.current.onAwardSelection?.(selectedPoint
          ? { kidId: selectedPoint.id, x: selectedPoint.x, y: selectedPoint.y, width, height }
          : null);
      }
      awardPlacements = [];
      const focusedMarker =
        document.activeElement instanceof HTMLButtonElement &&
        labels.contains(document.activeElement)
          ? document.activeElement
          : null;
      const usedMarkers = new Set<string>();
      let hoveredPinId: string | null = null;
      const marker = (
        id: string,
        x: number,
        y: number,
        text: string,
        title: string,
        click: (event: MouseEvent) => void,
        cluster = false,
        origin?: { x: number; y: number },
        summary: AwardSummary | null = props.preview ? summarizeAwards([id], callbacks.current.previewArtwork) : null,
        clusterIds?: readonly string[],
      ) => {
        const key = `${cluster ? "cluster" : "pin"}:${id}`;
        usedMarkers.add(key);
        let button = markerButtons.get(key);
        if (!button) {
          button = document.createElement("button");
          button.type = "button";
          const core = document.createElement("span");
          core.className = "marker-core";
          core.setAttribute("aria-hidden", "true");
          const value = document.createElement("span");
          value.className = "marker-value";
          core.append(value);
          const ribbon = document.createElement("span");
          ribbon.className = "marker-ribbon";
          ribbon.setAttribute("aria-hidden", "true");
          for (let i = 0; i < 3; i++) {
            const spark = document.createElement("span");
            spark.className = `marker-spark marker-spark-${i}`;
            core.append(spark);
          }
          button.append(ribbon, core);
          if (!props.preview) {
            const label = document.createElement("span");
            label.className = "marker-label";
            label.setAttribute("aria-hidden", "true");
            button.append(label);
          } else {
            const buildingLabel = document.createElement("span");
            buildingLabel.className = "building-label";
            buildingLabel.setAttribute("aria-hidden", "true");
            button.append(buildingLabel);
          }
          if (origin && !reducedMotion.matches) {
            core.animate([
              { opacity: 0, transform: origin
                ? `translate(${origin.x - x}px, ${origin.y - y}px) scale(0.97)`
                : "translateY(6px) scale(0.97)" },
              { opacity: 1, transform: "translate(0, 0) scale(1)" },
            ], { duration: 240, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
          }
          markerButtons.set(key, button);
          labels.append(button);
        }
        button.className = cluster ? "map-marker cluster-marker" : "map-marker";
        // Bound compositor work in the spread fixture; every other light is static.
        button.classList.toggle("is-ambient", usedMarkers.size <= 30);
        button.style.left = `${x}px`;
        button.style.top = `${y}px`;
        const value = button.querySelector(".marker-value")!;
        if (value.textContent !== text) value.textContent = text;
        if (!props.preview) button.title = title;
        button.setAttribute("aria-label", title);
        const label = button.querySelector(".marker-label");
        if (label) label.textContent = cluster ? "" : title;
        if (props.preview && !cluster) {
          button.setAttribute("aria-pressed", String(selectedPinId === id));
        }
        if (props.preview && summary) {
          button.dataset.award = summary.primary;
          const recipientCount = clusterIds
            ? clusterIds.reduce((sum, memberId) => sum + (callbacks.current.previewRecipientCounts?.[memberId] ?? 1), 0)
            : (callbacks.current.previewRecipientCounts?.[summary.leadId] ?? summary.makerCount);
          const provinceCode = kidProvinces.get(summary.leadId);
          const provinceName = provinceCode ? provinceNames[provinceCode] ?? "" : "";
          if (cluster && clusterIds) {
            button.setAttribute("aria-label", `${clusterIds.length} จังหวัด (${recipientCount} คน) · คลิกเพื่อซูมดู`);
          } else if (!cluster && provinceName) {
            button.setAttribute("aria-label", `${provinceName} (${recipientCount})`);
          }
          decorateAward(button, summary, recipientCount);
          const buildingLabel = button.querySelector<HTMLElement>(".building-label");
          if (buildingLabel) {
            if (cluster && clusterIds) {
              const nextKey = `cluster:${clusterIds.length}:${recipientCount}`;
              if (buildingLabel.dataset.labelKey !== nextKey) {
                buildingLabel.dataset.labelKey = nextKey;
                buildingLabel.dataset.mode = "hover";
                buildingLabel.textContent = `${clusterIds.length} จังหวัด · คลิกเพื่อซูมดู`;
              }
            } else {
              const projectCount = callbacks.current.previewProjectCounts?.[summary.leadId] ?? recipientCount;
              const isSelected = selectedPinId === id;
              const nextKey = isSelected ? `selected:${provinceName}:${projectCount}` : `hover:${provinceName}`;
              if (buildingLabel.dataset.labelKey !== nextKey) {
                buildingLabel.dataset.labelKey = nextKey;
                buildingLabel.dataset.mode = isSelected ? "selected" : "hover";
                if (isSelected) {
                  const countSpan = document.createElement("span");
                  countSpan.className = "building-label__count";
                  countSpan.textContent = String(projectCount);
                  buildingLabel.replaceChildren(
                    `${provinceName} has `,
                    countSpan,
                    ` ${projectCount === 1 ? "project" : "projects"}.`,
                  );
                } else {
                  buildingLabel.textContent = provinceName;
                }
              }
            }
          }
          button.dataset.hovered = String(hoveredMarkerKey === key);
          // Ground 3D province pins directly onto the extruded province top surface.
          const elevation = provinceGroups.get(provinceCode!)?.position.y ?? 0;
          const projected = !cluster && !origin && positionById.has(id)
            ? positionById.get(id)!.clone()
            : awardAtScreenPoint(x, y, width, height, camera, 0.24);
          projected.y = 0.24 + elevation;
          let screenX = x;
          let screenY = y;
          if (elevation !== 0) {
            const lifted = projected.clone().project(camera);
            screenX = ((lifted.x + 1) * width) / 2;
            screenY = ((1 - lifted.y) * height) / 2;
          }
          button.style.left = `${screenX}px`;
          button.style.top = `${screenY}px`;
          awardPlacements.push({ id: summary.leadId, position: projected, summary, recipientCount, province: provinceCode });
          if (buildingLabel) {
            const pixelsPerUnit = height * camera.zoom / (camera.top - camera.bottom);
            const scale = buildingScaleForView(pixelsPerUnit, selectedPinId === id, hoveredMarkerKey === key);
            const roofWorld = projected.clone();
            roofWorld.y += (PIN_HEIGHT + 0.16) * scale;
            const roofScreen = roofWorld.project(camera);
            const roofScreenY = ((1 - roofScreen.y) * height) / 2;
            const liftPx = Math.max(24, Math.round(screenY - roofScreenY + 14));
            buildingLabel.style.setProperty("--building-label-lift", `${liftPx}px`);
          }
          if (hoveredMarkerKey === key) hoveredPinId = summary.leadId;
          button.onpointerenter = (event) => {
            if (event.pointerType !== "mouse") return;
            hoveredMarkerKey = key;
            sceneDirty = true;
            requestDraw();
          };
          button.onpointerleave = () => {
            if (hoveredMarkerKey !== key) return;
            hoveredMarkerKey = null;
            sceneDirty = true;
            requestDraw();
          };
        }
        button.dataset.id = id;
        button.onclick = (event) => {
          if (props.preview && !cluster) {
            selectAwardById(id, event.detail > 0);
          }
          click(event);
        };
        return button;
      };
      groups.forEach((group) => {
        if (group.ids.length === 1) {
          const id = group.ids[0]!;
          marker(id, group.x, group.y, "</>", kidNames.get(id) ?? "Maker", () =>
            callbacks.current.onSelect(id),
          );
        } else if (
          fanIds &&
          fanIds.length === group.ids.length &&
          fanIds.every((id, index) => id === group.ids[index])
        ) {
          const pageSize = 24;
          const pageCount = Math.ceil(group.ids.length / pageSize);
          fanPage %= pageCount;
          const start = fanPage * pageSize;
          const pageIds = group.ids.slice(start, start + pageSize);
          const announcement = `Showing makers ${start + 1} to ${start + pageIds.length} of ${group.ids.length}`;
          if (status.textContent !== announcement)
            status.textContent = announcement;
          const targets = fanOut(pageIds, 0, 0, props.preview ? 72 : 42);
          const minX = Math.min(...targets.map((p) => p.x));
          const maxX = Math.max(...targets.map((p) => p.x));
          const minY = Math.min(...targets.map((p) => p.y));
          const maxY = Math.max(...targets.map((p) => p.y));
          const pageY = maxY + 48;
          // Include marker radii and the page control in the footprint. Reserve
          // space for the caption above and map controls/legend below.
          const clampCenter = (value: number, min: number, max: number) =>
            min <= max
              ? THREE.MathUtils.clamp(value, min, max)
              : (min + max) / 2;
          const margin = props.preview ? 32 : 24;
          const cx = clampCenter(group.x, margin - minX, width - margin - maxX);
          const cy = clampCenter(
            group.y + (props.preview && selectedPoint ? 80 : 0),
            80 - minY,
            height - 120 - (pageCount > 1 ? pageY : maxY),
          );
          targets.forEach((p) =>
            marker(
              p.id,
              cx + p.x,
              cy + p.y,
              "</>",
              kidNames.get(p.id) ?? "Maker",
              () => callbacks.current.onSelect(p.id),
              false,
              { x: group.x, y: group.y },
            ),
          );
          if (pageCount > 1) {
            const pageButton = marker(
              `${group.id}:page`,
              cx,
              cy + pageY,
              `${fanPage + 1}/${pageCount}`,
              `Next makers in group. Page ${fanPage + 1} of ${pageCount}, makers ${start + 1}–${start + pageIds.length} of ${group.ids.length}.`,
              () => {
                fanPage = (fanPage + 1) % pageCount;
                restoreFanPageFocus = true;
                requestDraw();
              },
              true,
            );
            if (restoreFanPageFocus) {
              pageButton.focus({ preventScroll: true });
            }
          }
        } else
          marker(
            group.id,
            group.x,
            group.y,
            String(group.ids.length),
            `Explore ${group.ids.length} makers. Zoom in or choose from the group list.`,
            (event) => {
              pendingFocusId = group.ids[0]!;
              callbacks.current.onCluster(group.ids);
              if (props.preview) {
                if (camera.zoom < controls.maxZoom * 0.9) {
                  awardReturnView ??= { position: homePosition.clone(), target: homeTarget.clone(), zoom: 1 };
                  const ids = new Set(group.ids);
                  const center = positions
                    .filter((p) => ids.has(p.id))
                    .reduce((sum, p) => sum.add(p.position), new THREE.Vector3())
                    .divideScalar(group.ids.length);
                  const delta = center.clone().sub(controls.target);
                  moveCamera(camera.position.clone().add(delta), center,
                    Math.min(controls.maxZoom, Math.max(camera.zoom * 2.2, 3.0)), event.detail > 0);
                } else {
                  fanIds = group.ids;
                  fanPage = 0;
                  requestDraw();
                }
                return;
              }
              if (camera.zoom >= 7.99) {
                fanIds = group.ids;
                fanPage = 0;
                requestDraw();
                return;
              }
              const ids = new Set(group.ids);
              const center = positions
                .filter((p) => ids.has(p.id))
                .reduce((sum, p) => sum.add(p.position), new THREE.Vector3())
                .divideScalar(group.ids.length);
              const delta = center.clone().sub(controls.target);
              moveCamera(camera.position.clone().add(delta), center,
                Math.min(8, camera.zoom * 1.85), event.detail > 0);
            },
            true,
            undefined,
            props.preview ? summarizeAwards(group.ids, callbacks.current.previewArtwork) : null,
            group.ids,
          );
      });
      let focusMoved = false;
      if (pendingFocusId && !movingCamera) {
        const group = groups.find((group) =>
          group.ids.includes(pendingFocusId!),
        );
        if (group) {
          const key = [
            `cluster:${group.id}:page`,
            `pin:${pendingFocusId}`,
            `cluster:${group.id}`,
          ].find((key) => usedMarkers.has(key));
          const target = key ? markerButtons.get(key) : undefined;
          if (target) {
            target.focus({ preventScroll: true });
            focusMoved = true;
          }
        }
        if (props.preview && !focusMoved) {
          // Zoom/rotation can put the invoking medal outside the current view.
          element.focus({ preventScroll: true });
          focusMoved = true;
        }
        pendingFocusId = null;
      }
      for (const [key, button] of markerButtons) {
        if (!usedMarkers.has(key)) {
          if (hoveredMarkerKey === key) hoveredMarkerKey = null;
          button.remove();
          markerButtons.delete(key);
        }
      }
      for (const placement of awardPlacements) {
        placement.faceViewer = [selectedPinId, hoveredPinId].some((activeId) => activeId !== null
          && kidProvinces.get(activeId) === kidProvinces.get(placement.id));
      }
      if (
        focusedMarker &&
        !focusedMarker.isConnected &&
        !movingCamera &&
        !restoreFanPageFocus &&
        !focusMoved
      ) {
        element.focus({ preventScroll: true });
      }
      restoreFanPageFocus = false;
      updateAwardMatrices();
      beacons?.update(awardPlacements, (id) => .24 + (provinceGroups.get(kidProvinces.get(id)!)?.position.y ?? 0), camera, width, height);
      if (reducedMotion.matches) {
        mapEvents?.update({ dtSec: 0, timeSec: 0, paused: true, reducedMotion: true });
      }
      mapEvents?.syncOverlayButtons(eventLayer, camera, width, height, selectMapEvent);
      if (sceneDirty) {
        renderer.render(scene, camera);
        sceneDirty = false;
      }
      if ((awardsTurning || (!awardsPaused && selectedPinId === null)) && !awardFrame && !document.hidden && !reducedMotion.matches)
        awardFrame = requestAnimationFrame(tickAwards);
    };
    const selectMapEvent = (eventId: MapEventId) => {
      mapEvents?.triggerClick(eventId);
      callbacks.current.onMapEventSelect?.(eventId);
      sceneDirty = true;
      if (!awardFrame && !stopped && !contextLost && !reducedMotion.matches && !document.hidden) {
        awardFrame = requestAnimationFrame(tickAwards);
      }
      requestDraw();
    };
    const requestDraw = () => {
      if (stopped || contextLost) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { frame = 0; draw(); });
    };
    const updateAwardMatrices = () => {
      const animTime = !reducedMotion.matches && !document.hidden ? awardTime : 0;
      awardsTurning = awards?.update(awardPlacements, height * camera.zoom / (camera.top - camera.bottom),
        selectedPinId, animTime, camera.quaternion,
        reducedMotion.matches || document.hidden ? undefined : performance.now()) ?? false;
    };
    let lastIdleRender = 0;
    const IDLE_FRAME_MS = 42;
    const tickAwards = (now: number) => {
      awardFrame = 0;
      const fireworksActive = fireworks?.active() ?? false;
      const mapEventsPaused = awardsPaused || selectedPinId !== null;
      if (stopped || contextLost || reducedMotion.matches || document.hidden || (awardsPaused && !awardsTurning && !fireworksActive && !mapEvents)) {
        lastAwardFrame = null;
        return;
      }
      if (!landingComplete) {
        lastAwardFrame = now;
        awardFrame = requestAnimationFrame(tickAwards);
        return;
      }
      const dtMs = lastAwardFrame !== null ? Math.min(64, now - lastAwardFrame) : 16;
      if (!awardsPaused) awardTime += dtMs;
      lastAwardFrame = now;
      const stillBursting = fireworks?.update(dtMs / 1000) ?? false;
      const eventsActive = mapEvents?.update({
        dtSec: dtMs / 1000,
        timeSec: now / 1000,
        paused: mapEventsPaused,
        reducedMotion: reducedMotion.matches,
      }) ?? false;
      let cameraFollowed = false;
      if (
        trackedEventId &&
        trackedEventFollow &&
        !movingCamera &&
        !awardsPaused &&
        selectedPinId === null &&
        mapEvents?.getEventAnchor(trackedEventId, eventAnchorScratch)
      ) {
        computeEventFrameTarget(eventAnchorScratch, camera.zoom, eventDesiredTargetScratch);
        const alpha = 1 - Math.exp(-10 * (dtMs / 1000));
        eventDeltaScratch.subVectors(eventDesiredTargetScratch, controls.target).multiplyScalar(alpha);
        if (eventDeltaScratch.lengthSq() > 1e-8) {
          controls.target.add(eventDeltaScratch);
          camera.position.add(eventDeltaScratch);
          controls.update();
          sceneDirty = true;
          cameraFollowed = true;
        }
      }
      const activeMotion = awardsTurning || stillBursting || eventsActive || cameraFollowed;
      if (!activeMotion && selectedPinId !== null) {
        lastAwardFrame = null;
        return;
      }
      // Camera/landing frames also render awards; idle motion is throttled (~24 FPS) and pauses while reading a card.
      if (cameraFollowed && landingComplete && !movingCamera && !frame) {
        draw();
      } else if (landingComplete && !movingCamera && (awardPlacements.length || stillBursting || eventsActive) && !frame) {
        if (activeMotion || now - lastIdleRender >= IDLE_FRAME_MS) {
          lastIdleRender = now;
          updateAwardMatrices();
          mapEvents?.syncOverlayButtons(eventLayer, camera, width, height, selectMapEvent);
          renderer.render(scene, camera);
        }
      }
      if ((activeMotion || (!awardsPaused && selectedPinId === null)) && !awardFrame) {
        awardFrame = requestAnimationFrame(tickAwards);
      } else if (awardsPaused && !activeMotion) {
        lastAwardFrame = null;
      }
    };
    const syncAwardMotion = () => {
      cancelAnimationFrame(awardFrame);
      awardFrame = 0;
      lastAwardFrame = null;
      const playing = (!!awards || !!mapEvents) && !contextLost && !awardsPaused && !reducedMotion.matches && !document.hidden;
      element.dataset.awardMotion = playing ? "playing" : "paused";
      if (reducedMotion.matches) awardTime = 0;
      requestDraw();
      if (playing) awardFrame = requestAnimationFrame(tickAwards);
    };
    const changed = () => {
      if (movingCamera) return;
      if (!selectedPinId) awardReturnView = null;
      sceneDirty = true;
      status.textContent = "";
      if (!props.preview) {
        const next = controls.target.clone();
        controls.target.x = THREE.MathUtils.clamp(next.x, -5, 5);
        controls.target.z = THREE.MathUtils.clamp(next.z, -8, 8);
        camera.position.add(controls.target.clone().sub(next));
      }
      fanIds = null;
      fanPage = 0;
      restoreFanPageFocus = false;
      requestDraw();
    };
    controls.addEventListener("change", changed);
    const userCameraStart = () => {
      finishLanding();
      stopCamera();
      pendingFocusId = null;
      if (!props.preview) selectedPinId = null;
      hoveredMarkerKey = null;
      sceneDirty = true;
      requestDraw();
    };
    controls.addEventListener("start", userCameraStart);
    const dismissAward = (animate: boolean) => {
      selectedPinId = null;
      sceneDirty = true;
      if (awardReturnView) {
        const view = awardReturnView;
        // Retain the first origin if selection interrupts the return journey.
        moveCamera(view.position, view.target, view.zoom, animate, () => { awardReturnView = null; });
      } else requestDraw();
    };
    const dismissPin = (event: KeyboardEvent) => {
      finishLanding();
      if (event.key === "Escape" && !event.defaultPrevented) {
        dismissAward(false);
      }
    };
    const stage = element.parentElement ?? element;
    stage.addEventListener("keydown", dismissPin);
    const dismissBackground = () => {
      hoveredMarkerKey = null;
      if (selectedPinId && callbacks.current.onAwardDismissRequest) callbacks.current.onAwardDismissRequest(true);
      else if (trackedEventId && callbacks.current.onMapEventDismiss) callbacks.current.onMapEventDismiss();
      else dismissAward(true);
    };
    let backgroundPointer: { id: number; x: number; y: number } | null = null;
    const backgroundDown = (event: PointerEvent) => {
      backgroundPointer = event.isPrimary && event.button === 0
        ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    };
    const backgroundMove = (event: PointerEvent) => {
      if (backgroundPointer && Math.hypot(event.clientX - backgroundPointer.x, event.clientY - backgroundPointer.y) > 6)
        backgroundPointer = null;
      if (mapEvents && !movingCamera && !backgroundPointer && event.pointerType !== "touch") {
        const hovered = mapEvents.hover(
          event.clientX,
          event.clientY,
          renderer.domElement.getBoundingClientRect(),
          camera,
        );
        renderer.domElement.style.cursor = hovered.descriptor ? "pointer" : "";
        if (hovered.changed) {
          sceneDirty = true;
          requestDraw();
        }
      }
    };
    const backgroundLeave = () => {
      if (mapEvents?.clearHover()) {
        renderer.domElement.style.cursor = "";
        sceneDirty = true;
        requestDraw();
      }
    };
    const backgroundCancel = () => { backgroundPointer = null; };
    const backgroundClick = (event: MouseEvent) => {
      if (props.preview && (!backgroundPointer
        || Math.hypot(event.clientX - backgroundPointer.x, event.clientY - backgroundPointer.y) > 6)) return;
      backgroundPointer = null;
      if (mapEvents) {
        const hit = mapEvents.pick(
          event.clientX,
          event.clientY,
          renderer.domElement.getBoundingClientRect(),
          camera,
        );
        if (hit) {
          selectMapEvent(hit.id);
          return;
        }
      }
      dismissBackground();
    };
    renderer.domElement.addEventListener("pointerdown", backgroundDown);
    renderer.domElement.addEventListener("pointermove", backgroundMove);
    renderer.domElement.addEventListener("pointerleave", backgroundLeave);
    renderer.domElement.addEventListener("pointercancel", backgroundCancel);
    renderer.domElement.addEventListener("click", backgroundClick);
    const motionPreferenceChanged = () => {
      if (reducedMotion.matches) finishLanding();
      finishCamera?.();
      stopCamera();
      if (reducedMotion.matches)
        labels.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
      syncAwardMotion();
    };
    reducedMotion.addEventListener("change", motionPreferenceChanged);
    const visibilityChanged = () => {
      element.dataset.hidden = String(document.hidden);
      if (document.hidden) {
        finishLanding();
        finishCamera?.();
        stopCamera();
      }
      syncAwardMotion();
    };
    document.addEventListener("visibilitychange", visibilityChanged);
    const resize = new ResizeObserver(() => {
      const nextW = element.clientWidth;
      const nextH = element.clientHeight;
      if (!nextW || !nextH) return;
      if (nextW === width && nextH === height && (landingComplete || landingStarted !== null)) return;
      if (landingStarted !== null && (Math.abs(nextW - width) > 24 || Math.abs(nextH - height) > 24)) finishLanding();
      finishCamera?.();
      stopCamera();
      width = nextW;
      height = nextH;
      const aspect = width / height;
      const tightW = Number.isFinite(silRight - silLeft) && silRight > silLeft
        ? silRight - silLeft
        : landView.max.x - landView.min.x;
      const tightH = Number.isFinite(silTop - silBottom) && silTop > silBottom
        ? silTop - silBottom
        : landView.max.y - landView.min.y;
      const halfHeight = props.preview
        ? Math.max((tightH * 1.15) / 2, (tightW * 1.15) / (2 * aspect))
        : 7.6;
      camera.left = -halfHeight * aspect;
      camera.right = halfHeight * aspect;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      sceneDirty = true;
      fanIds = null;
      fanPage = 0;
      restoreFanPageFocus = false;
      requestDraw();
      if (!landingComplete && landingStarted === null) {
        landingLift = skyLift();
        landingOrder.forEach((group, index) => { group.position.y = landingHeight(0, index, landingOrder.length, landingLift); });
        cancelAnimationFrame(landingFrame);
        landingFrame = requestAnimationFrame(tickLanding);
      }
    });
    resize.observe(element);
    const lost = (event: Event) => {
      event.preventDefault();
      if (stopped || contextLost) return;
      contextLost = true;
      element.dataset.context = "recovering";
      setRecovering(true);
      controls.enabled = false;
      labels.inert = true;
      eventLayer.inert = true;
      finishLanding();
      finishCamera?.();
      stopCamera();
      cancelAnimationFrame(frame);
      syncAwardMotion();
      recoveryTimer = setTimeout(() => {
        if (!stopped && contextLost) callbacks.current.onFailure("context-timeout");
      }, 8000);
    };
    const restored = () => {
      if (stopped || !contextLost) return;
      clearTimeout(recoveryTimer);
      contextLost = false;
      element.dataset.context = "ready";
      setRecovering(false);
      controls.enabled = true;
      labels.inert = false;
      eventLayer.inert = false;
      sceneDirty = true;
      syncAwardMotion();
    };
    renderer.domElement.addEventListener("webglcontextlost", lost);
    renderer.domElement.addEventListener("webglcontextrestored", restored);
    updateKids.current = (kids) => {
      if (stopped) return;
      stopCamera();
      pendingFocusId = null;
      selectedPinId = null;
      hoveredMarkerKey = null;
      awardReturnView = null;
      let pins;
      try {
        pins = generateProvincePins(kids, props.features);
      } catch {
        callbacks.current.onFailure("geometry");
        return;
      }
      positions = pins.map((pin) => {
        const p = mapPoint(pin.position.lng, pin.position.lat);
        return { id: pin.kidId, position: new THREE.Vector3(p.x, props.preview ? 0.24 : 0.28, -p.y) };
      });
      if (pins.length > pinMesh.instanceMatrix.count) {
        scene.remove(pinMesh);
        pinMesh.dispose();
        pinMesh = new THREE.InstancedMesh(
          pinGeometry,
          pinMaterial,
          pins.length,
        );
        scene.add(pinMesh);
      }
      pinMesh.count = props.preview ? 0 : pins.length;
      positions.forEach((p, i) =>
        pinMesh.setMatrixAt(
          i,
          matrix.makeTranslation(p.position.x, 0.28, p.position.z),
        ),
      );
      pinMesh.instanceMatrix.needsUpdate = true;
      // Instance positions can move between provinces without changing capacity.
      pinMesh.boundingBox = null;
      pinMesh.boundingSphere = null;
      const visibleKids = kids.filter((kid) => kid.showOnMap);
      kidNames = new Map(visibleKids.map((kid) => [kid.id, kid.displayName]));
      kidProvinces = new Map(visibleKids.map((kid) => [kid.id, kid.province]));
      const active = new Set(visibleKids.map((kid) => kid.province));
      const activeTones = computeActiveTones(active);
      provinceMaterials.forEach(({ code, material, baseColor }) => {
        if (active.has(code)) {
          if (props.preview) {
            const tone = activeTones.get(code) ?? "standard";
            material.color.setHex(tone === "bright" ? 0xd2f7ec : tone === "dark" ? 0x68c0ab : 0xa9eddb);
            material.emissive.setHex(tone === "bright" ? 0x226c55 : tone === "dark" ? 0x0e3a2e : 0x164b3b);
            material.emissiveIntensity = tone === "bright" ? 0.52 : tone === "dark" ? 0.38 : 0.45;
          } else {
            material.color.setHex(0xffdc50);
            material.emissive.setHex(0x000000);
          }
        } else {
          material.color.setHex(baseColor);
          material.emissive.setHex(0x000000);
        }
      });
      sceneDirty = true;
      fanIds = null;
      fanPage = 0;
      restoreFanPageFocus = false;
      requestDraw();
    };
    const selectAwardById = (id: string, animate: boolean) => {
      const anchor = positions.find((p) => p.id === id);
      if (!anchor) return;
      if (selectedPinId === id) {
        requestDraw();
        return;
      }
      const width = element.clientWidth;
      const height = element.clientHeight;
      finishLanding();
      if (trackedEventId) {
        awardReturnView ??= eventReturnView
          ? {
              position: eventReturnView.position.clone(),
              target: eventReturnView.target.clone(),
              zoom: eventReturnView.zoom,
            }
          : null;
        releaseMapEventCamera(false, false);
      }
      awardReturnView ??= { position: camera.position.clone(), target: controls.target.clone(), zoom: camera.zoom };
      selectedPinId = id;
      sceneDirty = true;
      const view = awardView(anchor.position, camera.position, controls.target, camera.top, camera.zoom);
      const zoom = Math.min(controls.maxZoom, view.zoom);
      const portraitPhone = width <= 700 && !isLandscapePhone({ width, height });
      const shift = portraitPhone
        ? new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1)
            .multiplyScalar(-0.22 * (camera.top - camera.bottom) / zoom)
        : (() => {
            const frameX = bubbleFocusX({ width, height }, callbacks.current.previewRecipientCounts?.[id] ?? 1) / width;
            return new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
              .multiplyScalar((.5 - frameX) * (camera.right - camera.left) / zoom)
              .addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1),
                .08 * (camera.top - camera.bottom) / zoom);
          })();
      moveCamera(new THREE.Vector3(view.position.x, view.position.y, view.position.z).add(shift),
        new THREE.Vector3(view.target.x, view.target.y, view.target.z).add(shift), zoom, animate);
    };
    actions.current = {
      finishEntrance: finishLanding,
      pauseAwards: (paused) => { awardsPaused = paused; syncAwardMotion(); },
      dismissAward: (animate) => {
        const previousId = selectedPinId;
        dismissAward(animate);
        pendingFocusId = previousId;
        requestDraw();
      },
      focusAward: (kidId, animate) => {
        if (props.preview) selectAwardById(kidId, animate);
      },
      pinMapEvent: (id) => {
        mapEvents?.setPinnedEvent(id);
        if (id) {
          if (trackedEventId !== id) {
            focusMapEventCamera(id, !reducedMotion.matches);
          }
        } else if (trackedEventId) {
          releaseMapEventCamera(selectedPinId === null, !reducedMotion.matches);
        }
      },
      summonMapEvent: (id) => {
        if (!mapEvents) return;
        mapEvents.summonEvent(id);
        mapEvents.setPinnedEvent(id);
        mapEvents.triggerClick(id);
        focusMapEventCamera(id, !reducedMotion.matches);
        sceneDirty = true;
        if (!awardFrame && !stopped && !contextLost && !reducedMotion.matches && !document.hidden) {
          awardFrame = requestAnimationFrame(tickAwards);
        }
        requestDraw();
      },
      zoom: (factor, animate) => {
        if (!selectedPinId) awardReturnView = null;
        moveCamera(camera.position.clone(), controls.target.clone(),
          THREE.MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom), animate);
      },
      reset: (animate) => {
        selectedPinId = null;
        awardReturnView = null;
        hoveredMarkerKey = null;
        pendingFocusId = null;
        callbacks.current.onCluster([]);
        moveCamera(homePosition.clone(), homeTarget.clone(), 1, animate);
      },
    };
    requestDraw();
    syncAwardMotion();
    const scheduleFirework = (delayMs: number) => {
      if (!props.preview || !fireworks || stopped) return;
      window.clearTimeout(fireworkTimer);
      fireworkTimer = window.setTimeout(() => {
        if (stopped) return;
        if (
          landingComplete &&
          !contextLost &&
          !document.hidden &&
          !reducedMotion.matches &&
          awardPlacements.length > 0
        ) {
          const target = awardPlacements[Math.floor(Math.random() * awardPlacements.length)]!;
          fireworks.launch(target.position, () => callbacks.current.onFirework?.(target.id));
          if (!awardFrame) awardFrame = requestAnimationFrame(tickAwards);
        }
        scheduleFirework(10000 + Math.round(Math.random() * 6000));
      }, delayMs);
    };
    if (props.preview && fireworks) {
      scheduleFirework(4500);
    }
    return () => {
      stopped = true;
      window.clearTimeout(fireworkTimer);
      clearTimeout(recoveryTimer);
      cancelAnimationFrame(landingFrame);
      cancelAnimationFrame(awardFrame);
      stopCamera();
      reducedMotion.removeEventListener("change", motionPreferenceChanged);
      document.removeEventListener("visibilitychange", visibilityChanged);
      cancelAnimationFrame(frame);
      resize.disconnect();
      controls.dispose();
      stage.removeEventListener("keydown", dismissPin);
      renderer.domElement.removeEventListener("pointerdown", backgroundDown);
      renderer.domElement.removeEventListener("pointermove", backgroundMove);
      renderer.domElement.removeEventListener("pointerleave", backgroundLeave);
      renderer.domElement.removeEventListener("pointercancel", backgroundCancel);
      renderer.domElement.removeEventListener("click", backgroundClick);
      renderer.domElement.style.cursor = "";
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      renderer.domElement.removeEventListener("webglcontextrestored", restored);
      pinMesh.dispose();
      beacons?.dispose();
      fireworks?.dispose();
      mapEvents?.dispose();
      awards?.dispose();
      resources.forEach((r) => r.dispose());
      if (!contextLost) renderer.forceContextLoss();
      renderer.dispose();
      renderer.domElement.remove();
      labels.remove();
      eventLayer.remove();
      status.remove();
      actions.current = null;
      updateKids.current = null;
    };
  }, [props.features, props.preview]);
  useEffect(() => {
    updateKids.current?.(props.kids);
  }, [props.kids, props.features, props.preview]);
  useEffect(() => {
    if (props.awardDismissal?.request) actions.current?.dismissAward(props.awardDismissal.animate);
  }, [props.awardDismissal]);
  useEffect(() => {
    if (props.awardFocus?.request) actions.current?.focusAward(props.awardFocus.kidId, props.awardFocus.animate);
  }, [props.awardFocus]);
  useEffect(() => {
    actions.current?.pinMapEvent(props.activeMapEventId ?? null);
  }, [props.activeMapEventId]);
  useEffect(() => {
    if (props.summonMapEvent?.request) {
      actions.current?.summonMapEvent(props.summonMapEvent.id);
    }
  }, [props.summonMapEvent]);
  useEffect(() => { actions.current?.pauseAwards(motionPaused); }, [motionPaused]);
  useEffect(() => {
    const stage = host.current?.parentElement;
    if (!stage) return;
    const observer = new MutationObserver(() => {
      const attr = stage.getAttribute("data-motion");
      if (attr === "paused" || attr === "playing") {
        actions.current?.finishEntrance();
        setMotionPaused(attr === "paused");
      }
    });
    observer.observe(stage, { attributes: true, attributeFilter: ["data-motion"] });
    return () => observer.disconnect();
  }, []);
  return (
    <div className="map-stage" data-motion={motionPaused ? "paused" : "playing"}>
      {recovering && <p className="map-recovery" role="status">กำลังกู้คืนแผนที่… ยังดูผลงานที่เปิดไว้ได้</p>}
      {!props.preview && (
        <button className="motion-toggle" disabled={recovering}
          onClick={() => { actions.current?.finishEntrance(); setMotionPaused((paused) => !paused); }}>
          {motionPaused ? "Resume sparkles" : "Pause sparkles"}
        </button>
      )}
      <div
        className="map-canvas"
        ref={host}
        tabIndex={-1}
        role="region"
        aria-label="Interactive Thailand map"
      />
      {!props.preview && (
        <>
          <div className="map-controls" aria-label="Map controls">
            <button disabled={recovering} onClick={(event) => actions.current?.zoom(1.5, event.detail > 0)} aria-label="Zoom in">+</button>
            <button disabled={recovering} onClick={(event) => actions.current?.zoom(1 / 1.5, event.detail > 0)} aria-label="Zoom out">−</button>
            <button disabled={recovering} onClick={(event) => actions.current?.reset(event.detail > 0)} aria-label="Reset map view">⌂</button>
          </div>
          <p className="map-hint">Drag to explore · Scroll to zoom · Right-drag to tilt</p>
        </>
      )}
    </div>
  );
}
