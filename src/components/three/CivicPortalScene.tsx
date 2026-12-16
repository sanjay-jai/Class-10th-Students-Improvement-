import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createCompassDialTexture,
  createContactShadowTexture,
} from './proceduralTextures';

export type CameraPreset = 'overview' | 'astrolabe' | 'aerial';

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; targetOffset: [number, number, number] }
> = {
  overview: { pos: [3.2, 3.2, 8.6], targetOffset: [0, 1.35, 0] },
  astrolabe: { pos: [1.4, 2.75, 4.9], targetOffset: [0, 2.35, 0] },
  aerial: { pos: [0.4, 7.2, 5.4], targetOffset: [0, 0.8, 0] },
};

// Reusable math objects outside render loop to avoid per-frame GC
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _dummyObj = new THREE.Object3D();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function CivicPortalScene() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [preset, setPreset] = useState<CameraPreset>('overview');
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const presetTriggerRef = useRef<{ preset: CameraPreset; active: boolean }>({
    preset: 'overview',
    active: false,
  });

  const handleSelectPreset = (next: CameraPreset) => {
    setPreset(next);
    presetTriggerRef.current = { preset: next, active: true };
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    const isSoftwareGl = detectSoftwareWebGL();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const bgHex = 0xe9f0f7;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.Fog(bgHex, 13, 34);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    // Offset lookAt X on wide desktop screens so monument frames in the open left space
    const getDesktopTargetShiftX = () => (window.innerWidth >= 1024 ? 1.85 : 0);

    camera.position.set(
      CAMERA_PRESETS.overview.pos[0] + getDesktopTargetShiftX() * 0.55,
      CAMERA_PRESETS.overview.pos[1],
      CAMERA_PRESETS.overview.pos[2]
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      onContextRestored
    );

    // Studio Reflection Environment (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 3-Point Warm/Cool Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xeef6ff, 0xcbd5e1, 0.95);
    hemiLight.position.set(0, 14, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e6, 1.85);
    keyLight.position.set(6, 10, 7);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 28;
      keyLight.shadow.camera.left = -6;
      keyLight.shadow.camera.right = 6;
      keyLight.shadow.camera.top = 6;
      keyLight.shadow.camera.bottom = -6;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.9);
    rimLight.position.set(-7, 5, -6);
    scene.add(rimLight);

    // Materials Library (varied roughness & metalness across adjacent parts)
    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];
    const disposableTexs: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposableGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposableMats.push(m);
      return m;
    };

    const porcelainMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.35,
        metalness: 0.06,
      })
    );
    const slateStoneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdbe5f0,
        roughness: 0.72,
        metalness: 0.05,
      })
    );
    const brushedBrassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd99b26,
        metalness: 0.92,
        roughness: 0.2,
        anisotropy: 0.75,
        clearcoat: 0.25,
      })
    );
    const darkCobaltMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1b3b6f,
        roughness: 0.28,
        metalness: 0.42,
      })
    );
    const sapphireGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x2563eb,
        roughness: 0.08,
        metalness: 0.05,
        transmission: isSoftwareGl ? 0 : 0.88,
        transparent: true,
        opacity: isSoftwareGl ? 0.52 : 1,
        ior: 1.54,
        thickness: 1.2,
        clearcoat: 1.0,
      })
    );

    const pillarAccentColors = [
      0x1b3b6f, // Tamil / Civic Cobalt
      0x0f766e, // English / Botanical Teal
      0xd97706, // Maths / Amber Gold
      0x1d4ed8, // Science / Royal Blue
      0x15803d, // Social Science / Emerald
    ];

    // Studio Ground Floor & Soft Contact Shadow
    const floorGeo = trackGeo(new THREE.PlaneGeometry(70, 70));
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: bgHex,
        roughness: 0.92,
        metalness: 0.0,
      })
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    scene.add(floor);

    const shadowTex = createContactShadowTexture();
    disposableTexs.push(shadowTex);
    const shadowPlaneMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    const shadowPlane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(7.2, 7.2)),
      shadowPlaneMat
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.015;
    scene.add(shadowPlane);

    // Instanced Architectural Grid Nodes (64 markers in radial rings)
    const nodeGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.045, 0.04, 12));
    const nodeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.45,
        metalness: 0.4,
      })
    );
    const nodeCount = 64;
    const nodeMesh = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    let idx = 0;
    for (let ring = 0; ring < 2; ring++) {
      const r = ring === 0 ? 4.2 : 6.0;
      const perRing = 32;
      for (let i = 0; i < perRing; i++) {
        const angle = (i / perRing) * Math.PI * 2;
        _dummyObj.position.set(Math.cos(angle) * r, 0.02, Math.sin(angle) * r);
        const s = ring === 0 ? 1 : 0.82;
        _dummyObj.scale.set(s, 1, s);
        _dummyObj.updateMatrix();
        nodeMesh.setMatrixAt(idx++, _dummyObj.matrix);
      }
    }
    nodeMesh.instanceMatrix.needsUpdate = true;
    nodeMesh.computeBoundingSphere();
    scene.add(nodeMesh);

    // HERO COMPOSITE GROUP 1: Tiered Porcelain & Brass Plinth
    const monumentGroup = new THREE.Group();
    scene.add(monumentGroup);

    const step1 = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(2.75, 2.95, 0.22, 48)),
      slateStoneMat
    );
    step1.position.y = 0.11;
    step1.castShadow = true;
    step1.receiveShadow = true;
    monumentGroup.add(step1);

    const step2 = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(2.25, 2.38, 0.24, 48)),
      porcelainMat
    );
    step2.position.y = 0.34;
    step2.castShadow = true;
    step2.receiveShadow = true;
    monumentGroup.add(step2);

    const brassTrimRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(2.28, 0.028, 16, 72)),
      brushedBrassMat
    );
    brassTrimRing.rotation.x = Math.PI / 2;
    brassTrimRing.position.y = 0.46;
    monumentGroup.add(brassTrimRing);

    const centralPedestal = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.68, 0.88, 0.72, 32)),
      darkCobaltMat
    );
    centralPedestal.position.y = 0.82;
    centralPedestal.castShadow = true;
    centralPedestal.receiveShadow = true;
    monumentGroup.add(centralPedestal);

    const pedestalCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.76, 0.72, 0.08, 32)),
      brushedBrassMat
    );
    pedestalCap.position.y = 1.22;
    pedestalCap.castShadow = true;
    monumentGroup.add(pedestalCap);

    // Compass Dial Decal on Step 2 Top
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const dialTex = createCompassDialTexture(maxAniso);
    disposableTexs.push(dialTex);
    const dialMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: dialTex,
        transparent: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const dialPlane = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(2.2, 64)),
      dialMat
    );
    dialPlane.rotation.x = -Math.PI / 2;
    dialPlane.position.y = 0.465;
    monumentGroup.add(dialPlane);

    // HERO COMPOSITE GROUP 2: Five Subject Knowledge Pillars (multi-part each)
    const pillars: Array<{
      group: THREE.Group;
      cap: THREE.Mesh;
      baseHeight: number;
      phase: number;
    }> = [];

    const pillarHeights = [1.45, 1.75, 1.95, 1.65, 1.55];
    const pillarRadius = 1.58;

    for (let i = 0; i < 5; i++) {
      const angle = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const pGroup = new THREE.Group();
      pGroup.position.set(
        Math.cos(angle) * pillarRadius,
        0.46,
        Math.sin(angle) * pillarRadius
      );

      // Part 1: Brass Collar Foot
      const collar = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.22, 0.26, 0.1, 6)),
        brushedBrassMat
      );
      collar.position.y = 0.05;
      collar.castShadow = true;
      pGroup.add(collar);

      // Part 2: Hexagonal Beveled Porcelain Shaft
      const h = pillarHeights[i];
      const shaft = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.16, 0.19, h, 6)),
        porcelainMat
      );
      shaft.position.y = 0.1 + h / 2;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      pGroup.add(shaft);

      // Part 3: Colored Subject Accent Band
      const accentMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: pillarAccentColors[i],
          roughness: 0.22,
          metalness: 0.55,
        })
      );
      const band = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.175, 0.175, 0.22, 6)),
        accentMat
      );
      band.position.y = 0.1 + h - 0.14;
      pGroup.add(band);

      // Part 4: Floating Faceted Capstone
      const cap = new THREE.Mesh(
        trackGeo(new THREE.OctahedronGeometry(0.15, 0)),
        accentMat
      );
      cap.position.y = 0.1 + h + 0.26;
      cap.castShadow = true;
      pGroup.add(cap);

      monumentGroup.add(pGroup);
      pillars.push({
        group: pGroup,
        cap,
        baseHeight: 0.1 + h + 0.26,
        phase: i * 1.25,
      });
    }

    // HERO COMPOSITE GROUP 3: Central Gyroscopic Astrolabe & Sapphire Core
    const astrolabeGroup = new THREE.Group();
    astrolabeGroup.position.set(0, 2.45, 0);
    monumentGroup.add(astrolabeGroup);

    const outerGimbal = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.95, 0.032, 20, 72)),
      brushedBrassMat
    );
    outerGimbal.castShadow = true;
    astrolabeGroup.add(outerGimbal);

    const midGimbal = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.76, 0.026, 20, 64)),
      darkCobaltMat
    );
    midGimbal.rotation.y = Math.PI / 3;
    midGimbal.castShadow = true;
    astrolabeGroup.add(midGimbal);

    const innerGimbal = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.56, 0.022, 18, 56)),
      brushedBrassMat
    );
    innerGimbal.rotation.x = Math.PI / 2.5;
    astrolabeGroup.add(innerGimbal);

    const coreCrystal = new THREE.Mesh(
      trackGeo(new THREE.IcosahedronGeometry(0.32, 0)),
      sapphireGlassMat
    );
    coreCrystal.castShadow = true;
    astrolabeGroup.add(coreCrystal);

    // Subtle Orbital Ribbon Arc
    const orbitCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-2.6, 1.3, 0.8),
        new THREE.Vector3(0, 3.65, -1.8),
        new THREE.Vector3(2.6, 1.4, 0.6),
        new THREE.Vector3(0, 0.9, 2.7),
      ],
      true
    );
    const orbitTube = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(orbitCurve, 80, 0.014, 8, true)),
      brushedBrassMat
    );
    monumentGroup.add(orbitTube);

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 4.2;
    controls.maxDistance = 15;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.target.set(
      CAMERA_PRESETS.overview.targetOffset[0] + getDesktopTargetShiftX(),
      CAMERA_PRESETS.overview.targetOffset[1],
      CAMERA_PRESETS.overview.targetOffset[2]
    );
    controls.update();

    const onControlsStart = () => {
      presetTriggerRef.current.active = false;
    };
    controls.addEventListener('start', onControlsStart);

    // Pre-warm shaders when hardware GPU is active
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation Loop with Software-WebGL afterDraw pacing
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      if (!prefersReducedMotion) {
        outerGimbal.rotation.y += delta * 0.28;
        outerGimbal.rotation.x = Math.sin(elapsed * 0.4) * 0.22;
        midGimbal.rotation.x += delta * 0.36;
        midGimbal.rotation.z += delta * 0.14;
        innerGimbal.rotation.y -= delta * 0.45;
        coreCrystal.rotation.y += delta * 0.5;
        coreCrystal.position.y = Math.sin(elapsed * 1.4) * 0.04;

        for (const p of pillars) {
          p.cap.position.y =
            p.baseHeight + Math.sin(elapsed * 1.5 + p.phase) * 0.055;
          p.cap.rotation.y += delta * 0.7;
        }
      }

      if (presetTriggerRef.current.active) {
        const cfg = CAMERA_PRESETS[presetTriggerRef.current.preset];
        const shiftX = getDesktopTargetShiftX();
        _targetPos.set(cfg.pos[0] + shiftX * 0.55, cfg.pos[1], cfg.pos[2]);
        _targetLook.set(
          cfg.targetOffset[0] + shiftX,
          cfg.targetOffset[1],
          cfg.targetOffset[2]
        );

        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          _targetPos.x,
          5.5,
          delta
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          _targetPos.y,
          5.5,
          delta
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          _targetPos.z,
          5.5,
          delta
        );

        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          _targetLook.x,
          5.5,
          delta
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          _targetLook.y,
          5.5,
          delta
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          _targetLook.z,
          5.5,
          delta
        );

        if (
          camera.position.distanceTo(_targetPos) < 0.03 &&
          controls.target.distanceTo(_targetLook) < 0.03
        ) {
          presetTriggerRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', onControlsStart);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        onContextRestored
      );

      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
      for (const t of disposableTexs) t.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="fixed inset-0 z-0 overflow-hidden bg-[#e9f0f7]">
      {/* Isolated WebGL Canvas Mount */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#e9f0f7] text-xs text-slate-600">
          Restoring 3D viewport...
        </div>
      )}

      {/* Collapsible Bottom-Left 3D Camera Dock (Zero Viewport Occlusion, No backdrop-blur over WebGL) */}
      <div className="hidden lg:flex flex-col items-start fixed bottom-5 left-6 z-10 pointer-events-auto">
        <button
          type="button"
          onClick={() => setControlsCollapsed((v) => !v)}
          className="mb-1.5 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-md shadow-sm hover:bg-slate-50 cursor-pointer"
        >
          {controlsCollapsed ? '▴ Show 3D Controls' : '▾ Hide 3D Controls'}
        </button>

        {!controlsCollapsed && (
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl shadow-sm">
            {(
              [
                { id: 'overview', label: 'Campus View' },
                { id: 'astrolabe', label: 'Astrolabe' },
                { id: 'aerial', label: 'Aerial' },
              ] as Array<{ id: CameraPreset; label: string }>
            ).map((item) => {
              const active = preset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectPreset(item.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#1b3b6f] text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <span className="px-2 text-[11px] text-slate-400 select-none">
              Drag to Orbit
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
