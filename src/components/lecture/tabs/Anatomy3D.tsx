"use client";

import { Html, OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { useLocale } from "@/components/i18n/LocaleProvider";
import {
  anatomyFromLecture, colonHighlight, highlightedOrgans, organRecall, type HighlightKind,
} from "@/lib/anatomy/lecture-anatomy";
import {
  ATTRIBUTION, COLON_REGIONS, HIGHLIGHT, ORGAN_BY_KEY, ORGANS, SELECTED, SYSTEM_LABEL,
  type BodySystem, type ColonRegion, type OrganKey,
} from "@/lib/anatomy/organ-model";

type GeometryMap = Partial<Record<OrganKey, THREE.BufferGeometry>>;
type RegionIndex = Partial<Record<OrganKey, Uint8Array>>;

type Manifest = {
  parts: Record<string, { vertices: number; triangles: number; regions?: number; system: BodySystem }>;
};

/** Fetches the packed organ meshes once and turns them into three.js geometries. */
function useOrganModel() {
  const [geometries, setGeometries] = useState<GeometryMap>({});
  const [regions, setRegions] = useState<RegionIndex>({});
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const manifest: Manifest = await fetch("/anatomy/manifest.json").then(r => r.json());
        const nextGeometries: GeometryMap = {};
        const nextRegions: RegionIndex = {};
        await Promise.all(Object.entries(manifest.parts).map(async ([key, part]) => {
          const buffer = await fetch(`/anatomy/${key}.bin`).then(r => r.arrayBuffer());
          const view = new DataView(buffer);
          const positions = new Float32Array(part.vertices * 3);
          for (let i = 0; i < positions.length; i++) positions[i] = view.getFloat32(i * 4, true) * 0.001;
          const index = new Uint32Array(part.triangles * 3);
          const base = part.vertices * 12;
          for (let i = 0; i < index.length; i++) index[i] = view.getUint32(base + i * 4, true);
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
          geometry.setIndex(new THREE.BufferAttribute(index, 1));
          geometry.computeVertexNormals();
          nextGeometries[key as OrganKey] = geometry;
          if (part.regions) nextRegions[key as OrganKey] = new Uint8Array(buffer, base + index.length * 4, part.vertices);
        }));
        if (cancelled) return;
        setGeometries(nextGeometries);
        setRegions(nextRegions);
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return { geometries, regions, status };
}

const COLON_COLOR = {
  base: ORGAN_BY_KEY.colon.color,
  inflamed: "#c8452f",
  affected: "#d98324",
} as const;

/** Recolours the colon's own vertices so only the regions this lecture names change. */
function paintColon(geometry: THREE.BufferGeometry, map: Uint8Array, highlights: Map<ColonRegion, HighlightKind>) {
  const count = map.length;
  const colors = new Float32Array(count * 3);
  const scratch = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const region = COLON_REGIONS[map[i]] ?? "caecum";
    const kind = highlights.get(region);
    scratch.set(kind === "inflamed" ? COLON_COLOR.inflamed : kind === "affected" ? COLON_COLOR.affected : COLON_COLOR.base);
    colors[i * 3] = scratch.r;
    colors[i * 3 + 1] = scratch.g;
    colors[i * 3 + 2] = scratch.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

export function Anatomy3D({ text }: { text: string }) {
  const { locale, t } = useLocale();
  const ar = locale === "ar";
  const match = useMemo(() => anatomyFromLecture(text), [text]);
  const { geometries, regions, status } = useOrganModel();
  const [selected, setSelected] = useState<OrganKey | null>(null);
  const [peel, setPeel] = useState(false);
  const [visibleSystems, setVisibleSystems] = useState<BodySystem[]>(["digestive", "urinary"]);
  const [showLabels, setShowLabels] = useState(true);

  const highlights = useMemo(() => colonHighlight(match), [match]);
  const highlighted = useMemo(() => highlightedOrgans(match), [match]);
  const visible = useMemo(() => ORGANS.filter(o => visibleSystems.includes(o.system)), [visibleSystems]);
  /** "Peeling" hides the organs that sit in front, exposing the kidneys, ureters and bladder. */
  const shown = useMemo(() => visible.filter(o => !peel || o.depth <= 2), [visible, peel]);
  const note = (organ: OrganKey) => match.hits.find(h => h.organ === organ);
  const recall = selected ? organRecall(selected, ar) : null;

  return (
    <div className="grid gap-4" data-testid="anatomy-3d">
      <div className="card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{t("Explore anatomy in 3D")}</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted">{t("Rotate the model, peel back the outer organs, and tap a structure to see what this lecture says about it.")}</p>
          </div>
          {match.topic.en
            ? <span className="chip font-semibold">{ar ? match.topic.ar : match.topic.en}</span>
            : <span className="chip">{t("No anatomy topic found in this lecture")}</span>}
        </div>
        {match.outsideModel.length > 0 && (
          <p className="mt-3 text-xs text-muted">
            {t("This lecture also covers")} {(ar ? match.outsideModel.map(o => o.ar) : match.outsideModel.map(o => o.en)).join(ar ? "، " : ", ")} {t("— not part of this model.")}
          </p>
        )}
      </div>

      <div className="card relative overflow-hidden p-0">
        <div className="relative h-[clamp(360px,58vh,620px)] w-full" data-testid="anatomy-canvas">
          {status === "ready" ? (
            <WebGLBoundary fallback={<p className="grid h-full place-items-center px-6 text-center text-sm text-muted">{t("3D is not available on this device. The organ list below still names every structure.")}</p>}>
              <Canvas dpr={[1, 2]} camera={{ fov: 34, near: 0.01, far: 20, position: [0, 0, 1.6] }} gl={{ antialias: true, alpha: true }}>
                <ambientLight intensity={1.25} />
                <directionalLight position={[2, 3, 4]} intensity={1.9} />
                <directionalLight position={[-3, -1, -3]} intensity={0.6} />
                <Scene
                  geometries={geometries}
                  regions={regions}
                  shown={shown}
                  highlights={highlights}
                  highlighted={highlighted}
                  selected={selected}
                  onSelect={setSelected}
                  showLabels={showLabels}
                  ar={ar}
                />
                <OrbitControls enablePan={false} minDistance={0.42} maxDistance={3.2} rotateSpeed={0.7} />
              </Canvas>
            </WebGLBoundary>
          ) : (
            <p className="grid h-full place-items-center text-sm text-muted" role="status">
              {status === "error" ? t("The 3D model could not be loaded.") : t("Loading the 3D model…")}
            </p>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-center gap-2 p-3 text-xs text-muted">
            <span className="chip font-semibold">{t("Anterior view")}</span>
            <span>{t("Drag to rotate · pinch or scroll to zoom · tap a structure")}</span>
          </div>
        </div>
      </div>

      <div className="card flex flex-wrap items-center gap-3 p-3">
        {(["digestive", "urinary"] as BodySystem[]).map(system => (
          <button
            key={system}
            type="button"
            className={`btn btn-sm ${visibleSystems.includes(system) ? "btn-primary" : "btn-ghost"}`}
            aria-pressed={visibleSystems.includes(system)}
            onClick={() => setVisibleSystems(prev => prev.includes(system) ? prev.filter(s => s !== system) : [...prev, system])}
          >
            {ar ? SYSTEM_LABEL[system].ar : SYSTEM_LABEL[system].en}
          </button>
        ))}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={peel} onChange={e => setPeel(e.target.checked)} />
          {t("Peel outer organs")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showLabels} onChange={e => setShowLabels(e.target.checked)} />
          {t("Labels")}
        </label>
      </div>

      <div className="card p-4">
        <h3 className="text-sm font-semibold">{t("Structures in this model")}</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {visible.map(organ => {
            const hit = note(organ.key);
            return (
              <button
                key={organ.key}
                type="button"
                className={`btn btn-sm ${selected === organ.key ? "btn-primary" : "btn-ghost"}`}
                aria-pressed={selected === organ.key}
                onClick={() => setSelected(prev => prev === organ.key ? null : organ.key)}
                style={hit ? { borderColor: HIGHLIGHT, color: HIGHLIGHT } : undefined}
              >
                {ar ? organ.label.ar : organ.label.en}
                {hit ? " •" : ""}
              </button>
            );
          })}
        </div>
        {selected && recall && (
          <div className="mt-4 rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>
            <h4 className="font-semibold">{ar ? ORGAN_BY_KEY[selected].label.ar : ORGAN_BY_KEY[selected].label.en}</h4>
            {note(selected)
              ? <p className="mt-1 text-sm"><strong>{t("In this lecture")}:</strong> {ar ? note(selected)!.note.ar : note(selected)!.note.en}</p>
              : <p className="mt-1 text-sm text-muted">{t("In this model; this lecture does not describe disease here.")}</p>}
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer font-semibold">{t("Recall check")}</summary>
              <p className="mt-2">{recall.q}</p>
              <details className="mt-1">
                <summary className="cursor-pointer text-muted">{t("Show answer")}</summary>
                <p className="mt-1">{recall.a}</p>
              </details>
            </details>
          </div>
        )}
        <p className="mt-4 text-xs text-muted">
          {t("3D model:")} {ATTRIBUTION}. {t("Organ shapes are real anatomical data; the colour overlay comes from this lecture's text, never from AI guessing.")}
        </p>
      </div>
    </div>
  );
}

type SceneProps = {
  geometries: GeometryMap;
  regions: RegionIndex;
  shown: typeof ORGANS;
  highlights: Map<ColonRegion, HighlightKind>;
  highlighted: OrganKey[];
  selected: OrganKey | null;
  onSelect: (organ: OrganKey) => void;
  showLabels: boolean;
  ar: boolean;
};

/** Frames the model once, then lets the student orbit it. */
function Scene({ geometries, regions, shown, highlights, highlighted, selected, onSelect, showLabels, ar }: SceneProps) {
  const { camera } = useThree();
  const group = useRef<THREE.Group>(null);
  const fitted = useRef(false);

  useEffect(() => {
    if (fitted.current || !group.current) return;
    const box = new THREE.Box3().setFromObject(group.current);
    if (box.isEmpty()) return;
    const centre = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const vFov = (34 * Math.PI) / 180;
    const distance = Math.max(
      (size.y * 0.62) / Math.tan(vFov / 2),
      (size.x * 0.62) / (Math.tan(vFov / 2) * Math.max((camera as THREE.PerspectiveCamera).aspect, 0.5)),
      0.5,
    );
    group.current.position.sub(centre);
    camera.position.set(0, 0, distance);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    fitted.current = true;
  }, [camera, geometries]);

  // the packed meshes are Z-up (BodyParts3D), so stand the body upright once
  return (
    <group rotation={[-Math.PI / 2, 0, 0]}>
      <group ref={group}>
        {shown.map(organ => {
          const geometry = geometries[organ.key];
          if (!geometry) return null;
          const hit = highlighted.includes(organ.key);
          const isSelected = selected === organ.key;
          if (organ.key === "colon" && regions.colon) {
            paintColon(geometry, regions.colon, highlights);
            return (
              <mesh key={organ.key} geometry={geometry} onClick={e => { e.stopPropagation(); onSelect(organ.key); }}>
                <meshStandardMaterial vertexColors roughness={0.55} side={THREE.DoubleSide} />
              </mesh>
            );
          }
          const color = isSelected ? SELECTED : hit ? HIGHLIGHT : organ.color;
          return (
            <mesh key={organ.key} geometry={geometry} onClick={e => { e.stopPropagation(); onSelect(organ.key); }}>
              <meshStandardMaterial color={color} roughness={0.58} side={THREE.DoubleSide} />
            </mesh>
          );
        })}
        {showLabels && shown.filter(o => highlighted.includes(o.key) || selected === o.key).map(organ => {
          const geometry = geometries[organ.key];
          if (!geometry) return null;
          geometry.computeBoundingSphere();
          const centre = geometry.boundingSphere?.center ?? new THREE.Vector3();
          return (
            <Html key={`label-${organ.key}`} position={centre} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
              <span style={{ whiteSpace: "nowrap", borderRadius: 7, padding: "2px 7px", fontSize: 12, fontWeight: 600, color: "#1d2b28", background: "rgba(255,252,246,0.94)", border: `1px solid ${selected === organ.key ? SELECTED : HIGHLIGHT}`, boxShadow: "0 1px 2px rgba(20,30,28,0.2)" }}>
                {ar ? organ.label.ar : organ.label.en}
              </span>
            </Html>
          );
        })}
      </group>
    </group>
  );
}

/** If WebGL cannot start the tab must still teach: the organ list below is the fallback. */
class WebGLBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
