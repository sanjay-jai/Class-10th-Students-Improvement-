import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createClassroomBoardTexture,
  createCourtyardTileTexture,
  createGlobeTexture,
  createOpenBookPageTexture,
  createProjectionBeamTexture,
  createSoftShadowTexture,
} from './backgroundTextures';

interface PortalBackground3DProps {
  activeDivision: 'student' | 'admin';
}

const _dummy = new THREE.Object3D();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _flightPos = new THREE.Vector3();
const _flightNext = new THREE.Vector3();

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

export function PortalBackground3D({ activeDivision }: PortalBackground3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const divisionRef = useRef<'student' | 'admin'>(activeDivision);
  const manualOrbitRef = useRef(false);
  const [contextLost, setContextLost] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);

  useEffect(() => {
    divisionRef.current = activeDivision;
  }, [activeDivision]);

  const handleResetView = () => {
    manualOrbitRef.current = false;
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
    const aspect = width / Math.max(height, 1);

    const scene = new THREE.Scene();
    const horizonColor = 0xdde9f8;
    scene.background = new THREE.Color(horizonColor);
    scene.fog = new THREE.Fog(horizonColor, 19, 48);

    const getBaseCamZ = (asp: number) =>
      asp < 0.85 ? 19.6 : asp < 1.15 ? 16.8 : asp < 1.4 ? 15.2 : 14.0;

    const camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 140);
    camera.position.set(0, 4.1, getBaseCamZ(aspect));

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
    renderer.toneMappingExposure = 1.1;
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

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Warm Morning Campus Illumination
    const hemi = new THREE.HemisphereLight(0xfffcf5, 0xc4d6ec, 1.1);
    hemi.position.set(0, 20, 0);
    scene.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xfff3dc, 1.95);
    sunLight.position.set(8, 15, 11);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = 1024;
      sunLight.shadow.mapSize.height = 1024;
      sunLight.shadow.camera.near = 1;
      sunLight.shadow.camera.far = 42;
      sunLight.shadow.camera.left = -14;
      sunLight.shadow.camera.right = 14;
      sunLight.shadow.camera.top = 12;
      sunLight.shadow.camera.bottom = -12;
      sunLight.shadow.bias = -0.0004;
      sunLight.shadow.normalBias = 0.02;
    }
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.95);
    rimLight.position.set(-10, 8, -9);
    scene.add(rimLight);

    // Trackers for clean disposal
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    const texs: THREE.Texture[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      mats.push(m);
      return m;
    };

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // =========================================================================
    // 1. WARM SUNLIT MORNING CAMPUS SKY DOME
    // =========================================================================
    const skyUniforms = { uTime: { value: 0 } };
    const skyGeo = trackGeo(new THREE.SphereGeometry(68, 32, 24));
    const skyMat = trackMat(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: skyUniforms,
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec3 vWorldPos;
          void main() {
            vec3 dir = normalize(vWorldPos);
            float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

            vec3 groundCol = vec3(0.867, 0.914, 0.973); // #dde9f8
            vec3 sunWarm = vec3(0.992, 0.925, 0.835);   // warm sunlit cream horizon
            vec3 morningSky = vec3(0.792, 0.882, 0.980);
            vec3 zenith = vec3(0.918, 0.953, 0.992);

            vec3 col = mix(groundCol, sunWarm, smoothstep(0.43, 0.53, h));
            col = mix(col, morningSky, smoothstep(0.51, 0.68, h));
            col = mix(col, zenith, smoothstep(0.66, 0.96, h));

            // Soft drifting morning sunbeams
            float beam = sin(dir.x * 5.0 + uTime * 0.14) * cos(dir.z * 3.0 - uTime * 0.1);
            float beamBand = smoothstep(0.3, 0.95, beam) * smoothstep(0.49, 0.68, h) * (1.0 - smoothstep(0.7, 0.9, h));
            col = mix(col, vec3(1.0, 0.97, 0.89), beamBand * 0.28);

            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    // =========================================================================
    // 2. EDUCATION MATERIALS PALETTE
    // =========================================================================
    const porcelainMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.3,
        metalness: 0.05,
      })
    );
    const paperMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfdf8ee,
        roughness: 0.72,
        metalness: 0.02,
      })
    );
    const oakWoodMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8b5a2b,
        roughness: 0.52,
        metalness: 0.06,
      })
    );
    const goldMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xe2a428,
        metalness: 0.92,
        roughness: 0.18,
        clearcoat: 0.3,
      })
    );
    const silverMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd1d5db,
        metalness: 0.88,
        roughness: 0.22,
      })
    );
    const navyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1b3b6f,
        roughness: 0.34,
        metalness: 0.18,
      })
    );
    const emeraldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x15803d,
        roughness: 0.36,
        metalness: 0.14,
      })
    );
    const crimsonMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        roughness: 0.38,
        metalness: 0.12,
      })
    );
    const tealMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0f766e,
        roughness: 0.35,
        metalness: 0.15,
      })
    );
    const pencilYellowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.32,
        metalness: 0.08,
      })
    );
    const eraserPinkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        roughness: 0.68,
        metalness: 0.02,
      })
    );
    const graphiteMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.45,
        metalness: 0.2,
      })
    );
    const labGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        roughness: 0.08,
        metalness: 0.04,
        transmission: isSoftwareGl ? 0 : 0.84,
        transparent: true,
        opacity: isSoftwareGl ? 0.55 : 1,
        ior: 1.5,
        thickness: 0.8,
        clearcoat: 1.0,
      })
    );
    const glowingEmeraldLiquid = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.45,
        roughness: 0.2,
      })
    );

    // =========================================================================
    // 3. ACADEMIC COURTYARD FLOOR & DISTANT CAMPUS ARCHWAY SILHOUETTE
    // =========================================================================
    const courtyardFloor = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(80, 64)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xdce7f4,
          roughness: 0.84,
          metalness: 0.04,
        })
      )
    );
    courtyardFloor.rotation.x = -Math.PI / 2;
    courtyardFloor.position.y = -0.35;
    courtyardFloor.receiveShadow = true;
    scene.add(courtyardFloor);

    const tileTex = createCourtyardTileTexture(maxAniso);
    texs.push(tileTex);
    const tileOverlay = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(76, 60)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: tileTex,
          transparent: true,
          opacity: 0.75,
          depthWrite: false,
        })
      )
    );
    tileOverlay.rotation.x = -Math.PI / 2;
    tileOverlay.position.y = -0.33;
    scene.add(tileOverlay);

    // Classical School Campus Colonnade Arches in Distant Background
    const campusMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xcbd9ec,
        roughness: 0.75,
        metalness: 0.04,
      })
    );
    const colonnadeGroup = new THREE.Group();
    colonnadeGroup.position.set(0, -0.35, -13.5);
    scene.add(colonnadeGroup);

    const archCount = 9;
    for (let i = 0; i <= archCount; i++) {
      const px = (i - archCount / 2) * 2.8;
      const colMesh = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 3.4, 14)),
        campusMat
      );
      colMesh.position.set(px, 1.7, 0);
      colonnadeGroup.add(colMesh);

      if (i < archCount) {
        const archMesh = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(1.4, 0.16, 10, 24, Math.PI)),
          campusMat
        );
        archMesh.position.set(px + 1.4, 3.4, 0);
        colonnadeGroup.add(archMesh);
      }
    }
    const cornice = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(archCount * 2.8 + 0.8, 0.45, 0.65)),
      campusMat
    );
    cornice.position.set(0, 4.95, 0);
    colonnadeGroup.add(cornice);

    // Contact Shadow Material
    const shadowTex = createSoftShadowTexture();
    texs.push(shadowTex);
    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      })
    );

    const beamTex = createProjectionBeamTexture();
    texs.push(beamTex);
    const projectionBeamMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: beamTex,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );

    // Helper: Build a detailed Hardcover Textbook mesh group
    const createHardcoverBook = (
      bw: number,
      bh: number,
      bd: number,
      coverMat: THREE.Material
    ) => {
      const g = new THREE.Group();
      const pages = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(bw - 0.12, bh - 0.08, bd - 0.08)),
        paperMat
      );
      pages.position.x = 0.04;
      pages.castShadow = true;
      pages.receiveShadow = true;
      g.add(pages);

      const topCover = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(bw, 0.045, bd)),
        coverMat
      );
      topCover.position.y = bh / 2 - 0.022;
      topCover.castShadow = true;
      g.add(topCover);

      const botCover = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(bw, 0.045, bd)),
        coverMat
      );
      botCover.position.y = -bh / 2 + 0.022;
      botCover.castShadow = true;
      g.add(botCover);

      const spine = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.06, bh, bd)),
        coverMat
      );
      spine.position.x = -bw / 2 + 0.03;
      spine.castShadow = true;
      g.add(spine);

      // Gold spine band accent
      const band = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.068, 0.05, bd * 0.85)),
        goldMat
      );
      band.position.x = -bw / 2 + 0.03;
      g.add(band);

      return g;
    };

    // =========================================================================
    // 4. LEFT WING (x = -5.5) — STACKED BOOKS, OPEN ILLUSTRATED BOOK & 5 SUBJECT PROJECTIONS
    // =========================================================================
    const studentWing = new THREE.Group();
    studentWing.position.set(-5.5, -0.35, 0.45);
    scene.add(studentWing);

    const sShadow = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(6.8, 6.8)),
      shadowMat
    );
    sShadow.rotation.x = -Math.PI / 2;
    sShadow.position.y = 0.02;
    studentWing.add(sShadow);

    // Stack of 5 Large Hardcover Encyclopedia Volumes
    const stackSpecs = [
      { w: 3.1, h: 0.32, d: 2.35, rot: 0.18, mat: navyMat },
      { w: 2.85, h: 0.3, d: 2.15, rot: -0.22, mat: emeraldMat },
      { w: 2.6, h: 0.28, d: 1.98, rot: 0.35, mat: crimsonMat },
      { w: 2.35, h: 0.27, d: 1.82, rot: -0.1, mat: tealMat },
      { w: 2.1, h: 0.26, d: 1.66, rot: 0.12, mat: navyMat },
    ];
    let stackY = 0;
    for (const spec of stackSpecs) {
      const book = createHardcoverBook(spec.w, spec.h, spec.d, spec.mat);
      book.position.y = stackY + spec.h / 2;
      book.rotation.y = spec.rot;
      studentWing.add(book);
      stackY += spec.h;
    }

    // Floating Open Illustrated Book on top of the stack
    const openBookGroup = new THREE.Group();
    openBookGroup.position.set(0, stackY + 0.42, 0.15);
    openBookGroup.rotation.x = 0.24;
    studentWing.add(openBookGroup);

    // Hardcover outer boards angled open
    const leftBoard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.18, 0.05, 1.55)),
      navyMat
    );
    leftBoard.position.set(-0.59, -0.02, 0);
    leftBoard.rotation.z = -0.14;
    leftBoard.castShadow = true;
    openBookGroup.add(leftBoard);

    const rightBoard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.18, 0.05, 1.55)),
      navyMat
    );
    rightBoard.position.set(0.59, -0.02, 0);
    rightBoard.rotation.z = 0.14;
    rightBoard.castShadow = true;
    openBookGroup.add(rightBoard);

    // Curved Page Blocks (ExtrudeGeometry)
    const leftPageCurve = new THREE.Shape();
    leftPageCurve.moveTo(0, 0);
    leftPageCurve.quadraticCurveTo(-0.55, 0.24, -1.12, 0.08);
    leftPageCurve.lineTo(-1.12, 0.16);
    leftPageCurve.quadraticCurveTo(-0.55, 0.32, 0, 0.08);
    leftPageCurve.closePath();

    const rightPageCurve = new THREE.Shape();
    rightPageCurve.moveTo(0, 0);
    rightPageCurve.quadraticCurveTo(0.55, 0.24, 1.12, 0.08);
    rightPageCurve.lineTo(1.12, 0.16);
    rightPageCurve.quadraticCurveTo(0.55, 0.32, 0, 0.08);
    rightPageCurve.closePath();

    const pageExtrudeOpts = {
      depth: 1.44,
      bevelEnabled: false,
    };
    const lPageMesh = new THREE.Mesh(
      trackGeo(new THREE.ExtrudeGeometry(leftPageCurve, pageExtrudeOpts)),
      paperMat
    );
    lPageMesh.position.set(0, 0.02, -0.72);
    lPageMesh.castShadow = true;
    openBookGroup.add(lPageMesh);

    const rPageMesh = new THREE.Mesh(
      trackGeo(new THREE.ExtrudeGeometry(rightPageCurve, pageExtrudeOpts)),
      paperMat
    );
    rPageMesh.position.set(0, 0.02, -0.72);
    rPageMesh.castShadow = true;
    openBookGroup.add(rPageMesh);

    // Illustrated Book Page Surfaces (Science Atom & Maths Pythagoras)
    const leftPageTex = createOpenBookPageTexture('left', maxAniso);
    const rightPageTex = createOpenBookPageTexture('right', maxAniso);
    texs.push(leftPageTex, rightPageTex);

    const leftIllust = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.04, 1.38)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: leftPageTex,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      )
    );
    leftIllust.rotation.x = -Math.PI / 2;
    leftIllust.rotation.y = -0.08;
    leftIllust.position.set(-0.56, 0.24, 0);
    openBookGroup.add(leftIllust);

    const rightIllust = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.04, 1.38)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: rightPageTex,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      )
    );
    rightIllust.rotation.x = -Math.PI / 2;
    rightIllust.rotation.y = 0.08;
    rightIllust.position.set(0.56, 0.24, 0);
    openBookGroup.add(rightIllust);

    // Upward Projection Light Cone from the Open Book
    const bookBeam = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(2.35, 0.72, 3.2, 40, 1, true)),
      projectionBeamMat
    );
    bookBeam.position.set(0, stackY + 2.15, 0.15);
    studentWing.add(bookBeam);

    // 5 Distinct Projected 3D Education Objects Orbiting Inside the Light Beam
    const projectedSubjects: Array<{
      group: THREE.Group;
      angle: number;
      radius: number;
      baseY: number;
      phase: number;
    }> = [];

    // 1) Graduation Mortarboard Cap
    const gradCapGroup = new THREE.Group();
    const skull = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.24, 0.27, 0.22, 24)),
      navyMat
    );
    gradCapGroup.add(skull);
    const mortar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.66, 0.045, 0.66)),
      navyMat
    );
    mortar.position.y = 0.13;
    mortar.rotation.y = Math.PI / 4;
    mortar.castShadow = true;
    gradCapGroup.add(mortar);
    const tasselCord = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.34, 8)),
      goldMat
    );
    tasselCord.position.set(0.28, 0.02, 0.18);
    tasselCord.rotation.z = -0.3;
    gradCapGroup.add(tasselCord);
    const tasselDrop = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.055, 0.14, 12)),
      goldMat
    );
    tasselDrop.position.set(0.34, -0.15, 0.18);
    gradCapGroup.add(tasselDrop);

    // 2) Science Erlenmeyer Flask & Electron Orbit
    const flaskGroup = new THREE.Group();
    const flaskGlass = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.32, 0.56, 24)),
      labGlassMat
    );
    flaskGroup.add(flaskGlass);
    const flaskNeck = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.09, 0.11, 0.28, 20)),
      labGlassMat
    );
    flaskNeck.position.y = 0.34;
    flaskGroup.add(flaskNeck);
    const flaskLiquid = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.26, 0.28, 24)),
      glowingEmeraldLiquid
    );
    flaskLiquid.position.y = -0.11;
    flaskGroup.add(flaskLiquid);
    const atomRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.42, 0.018, 12, 36)),
      goldMat
    );
    atomRing.rotation.x = Math.PI / 2.5;
    atomRing.rotation.y = 0.4;
    flaskGroup.add(atomRing);

    // 3) Tilted Classroom World Globe
    const miniGlobeTex = createGlobeTexture(maxAniso);
    texs.push(miniGlobeTex);
    const miniGlobeMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: miniGlobeTex,
        roughness: 0.35,
        metalness: 0.06,
      })
    );
    const miniGlobeGroup = new THREE.Group();
    const miniGlobeSphere = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.3, 28, 24)),
      miniGlobeMat
    );
    miniGlobeSphere.rotation.z = 0.41;
    miniGlobeSphere.castShadow = true;
    miniGlobeGroup.add(miniGlobeSphere);
    const miniMeridian = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.35, 0.022, 12, 36, Math.PI * 1.2)),
      goldMat
    );
    miniMeridian.rotation.z = -Math.PI / 4;
    miniGlobeGroup.add(miniMeridian);

    // 4) Classic Yellow Hexagonal Pencil
    const pencilGroup = new THREE.Group();
    const pShaft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.72, 6)),
      pencilYellowMat
    );
    pShaft.castShadow = true;
    pencilGroup.add(pShaft);
    const pFerrule = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.088, 0.088, 0.12, 16)),
      silverMat
    );
    pFerrule.position.y = 0.42;
    pencilGroup.add(pFerrule);
    const pEraser = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.12, 16)),
      eraserPinkMat
    );
    pEraser.position.y = 0.54;
    pencilGroup.add(pEraser);
    const pWoodCone = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.085, 0.2, 6)),
      paperMat
    );
    pWoodCone.position.y = -0.46;
    pWoodCone.rotation.z = Math.PI;
    pencilGroup.add(pWoodCone);
    const pLead = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.032, 0.08, 6)),
      graphiteMat
    );
    pLead.position.y = -0.58;
    pLead.rotation.z = Math.PI;
    pencilGroup.add(pLead);
    pencilGroup.rotation.z = -0.45;

    // 5) Maths Drafting Brass Compass & Geometry Prism
    const compassGroup = new THREE.Group();
    const leg1 = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.028, 0.01, 0.68, 10)),
      goldMat
    );
    leg1.position.set(-0.13, -0.05, 0);
    leg1.rotation.z = -0.26;
    compassGroup.add(leg1);
    const leg2 = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.028, 0.01, 0.68, 10)),
      goldMat
    );
    leg2.position.set(0.13, -0.05, 0);
    leg2.rotation.z = 0.26;
    compassGroup.add(leg2);
    const hinge = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 16)),
      navyMat
    );
    hinge.rotation.x = Math.PI / 2;
    hinge.position.y = 0.28;
    compassGroup.add(hinge);
    const handleStem = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 12)),
      goldMat
    );
    handleStem.position.y = 0.39;
    compassGroup.add(handleStem);

    const subjectMeshes = [
      gradCapGroup,
      flaskGroup,
      miniGlobeGroup,
      pencilGroup,
      compassGroup,
    ];

    subjectMeshes.forEach((grp, i) => {
      const angle = (i * Math.PI * 2) / subjectMeshes.length;
      const radius = 1.65;
      const baseY = stackY + 1.9 + (i % 2) * 0.45;
      grp.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
      studentWing.add(grp);
      projectedSubjects.push({
        group: grp,
        angle,
        radius,
        baseY,
        phase: i * 1.2,
      });
    });

    // =========================================================================
    // 5. RIGHT WING (x = +5.5) — ILLUSTRATED CHALKBOARD, ACADEMIC TROPHY & GLOBE
    // =========================================================================
    const adminWing = new THREE.Group();
    adminWing.position.set(5.5, -0.35, 0.45);
    scene.add(adminWing);

    const aShadow = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(7.0, 7.0)),
      shadowMat
    );
    aShadow.rotation.x = -Math.PI / 2;
    aShadow.position.y = 0.02;
    adminWing.add(aShadow);

    // 3-Step Academic Honor Terrace Base
    const step1 = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(2.5, 2.65, 0.24, 48)),
      porcelainMat
    );
    step1.position.y = 0.12;
    step1.castShadow = true;
    step1.receiveShadow = true;
    adminWing.add(step1);

    const step2 = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(2.05, 2.18, 0.26, 48)),
      navyMat
    );
    step2.position.y = 0.37;
    step2.castShadow = true;
    step2.receiveShadow = true;
    adminWing.add(step2);

    const podiumTrim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(2.08, 0.026, 14, 64)),
      goldMat
    );
    podiumTrim.rotation.x = Math.PI / 2;
    podiumTrim.position.y = 0.5;
    adminWing.add(podiumTrim);

    // Grand Framed Classroom Chalkboard displaying Analytics & Formulas
    const boardGroup = new THREE.Group();
    boardGroup.position.set(0.15, 2.45, -0.55);
    boardGroup.rotation.y = -0.34;
    adminWing.add(boardGroup);

    const boardFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.45, 2.25, 0.14)),
      oakWoodMat
    );
    boardFrame.castShadow = true;
    boardGroup.add(boardFrame);

    const boardTex = createClassroomBoardTexture(maxAniso);
    texs.push(boardTex);
    const boardSurface = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(3.18, 1.98)),
      trackMat(new THREE.MeshBasicMaterial({ map: boardTex }))
    );
    boardSurface.position.z = 0.075;
    boardGroup.add(boardSurface);

    // Chalk Tray & Colored Chalk Sticks
    const chalkTray = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.35, 0.08, 0.22)),
      oakWoodMat
    );
    chalkTray.position.set(0, -1.08, 0.14);
    boardGroup.add(chalkTray);

    const chalkColors = [0xfef08a, 0xffffff, 0x93c5fd];
    chalkColors.forEach((c, idx) => {
      const chalk = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 10)),
        trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }))
      );
      chalk.rotation.z = Math.PI / 2;
      chalk.position.set(-0.8 + idx * 0.32, -1.02, 0.18);
      boardGroup.add(chalk);
    });

    // Twin Brass Support Posts connecting Chalkboard to Honor Terrace
    for (const sx of [-1.25, 1.25]) {
      const post = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 1.5, 14)),
        goldMat
      );
      post.position.set(sx, -1.4, -0.02);
      boardGroup.add(post);
    }

    // Polished Gold Academic Excellence Trophy on Front-Right Podium
    const trophyGroup = new THREE.Group();
    trophyGroup.position.set(0.85, 0.5, 0.9);
    adminWing.add(trophyGroup);

    const trophyPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.32, 0.0),
      new THREE.Vector2(0.32, 0.14),
      new THREE.Vector2(0.11, 0.26),
      new THREE.Vector2(0.09, 0.45),
      new THREE.Vector2(0.34, 0.72),
      new THREE.Vector2(0.4, 1.05),
      new THREE.Vector2(0.36, 1.05),
      new THREE.Vector2(0.28, 0.74),
      new THREE.Vector2(0.0, 0.58),
    ];
    const trophyCup = new THREE.Mesh(
      trackGeo(new THREE.LatheGeometry(trophyPts, 32)),
      goldMat
    );
    trophyCup.castShadow = true;
    trophyGroup.add(trophyCup);

    for (const side of [-1, 1]) {
      const handleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.34, 0.98, 0),
        new THREE.Vector3(side * 0.54, 0.92, 0),
        new THREE.Vector3(side * 0.5, 0.7, 0),
        new THREE.Vector3(side * 0.25, 0.64, 0),
      ]);
      const handle = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(handleCurve, 20, 0.028, 8, false)),
        goldMat
      );
      trophyGroup.add(handle);
    }

    const trophyStar = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.14, 0)),
      goldMat
    );
    trophyStar.position.y = 1.28;
    trophyGroup.add(trophyStar);

    // Classroom Globe on Brass Stand (Front-Left of Honor Terrace)
    const deskGlobeGroup = new THREE.Group();
    deskGlobeGroup.position.set(-0.92, 0.5, 0.85);
    adminWing.add(deskGlobeGroup);

    const globeStandBase = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 0.12, 24)),
      goldMat
    );
    globeStandBase.position.y = 0.06;
    deskGlobeGroup.add(globeStandBase);

    const globeNeck = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.05, 0.08, 0.32, 16)),
      goldMat
    );
    globeNeck.position.y = 0.25;
    deskGlobeGroup.add(globeNeck);

    const globeArc = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.56, 0.032, 14, 40, Math.PI * 1.15)),
      goldMat
    );
    globeArc.position.y = 0.9;
    globeArc.rotation.z = -Math.PI * 0.57;
    deskGlobeGroup.add(globeArc);

    const deskGlobeSphere = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.48, 32, 24)),
      miniGlobeMat
    );
    deskGlobeSphere.position.y = 0.9;
    deskGlobeSphere.rotation.z = 0.41;
    deskGlobeSphere.castShadow = true;
    deskGlobeGroup.add(deskGlobeSphere);

    // Giant Sculpted Leaning Pencil Monument beside the Chalkboard
    const giantPencil = new THREE.Group();
    giantPencil.position.set(-1.55, 1.55, -0.1);
    giantPencil.rotation.z = -0.18;
    giantPencil.rotation.x = 0.14;
    adminWing.add(giantPencil);

    const gpShaft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.13, 0.13, 1.7, 6)),
      pencilYellowMat
    );
    gpShaft.castShadow = true;
    giantPencil.add(gpShaft);
    const gpFerrule = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.135, 0.135, 0.2, 16)),
      silverMat
    );
    gpFerrule.position.y = 0.95;
    giantPencil.add(gpFerrule);
    const gpEraser = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.125, 0.125, 0.22, 16)),
      eraserPinkMat
    );
    gpEraser.position.y = 1.15;
    giantPencil.add(gpEraser);
    const gpTip = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.13, 0.36, 6)),
      paperMat
    );
    gpTip.position.y = -1.03;
    gpTip.rotation.z = Math.PI;
    giantPencil.add(gpTip);
    const gpLead = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.048, 0.13, 6)),
      graphiteMat
    );
    gpLead.position.y = -1.25;
    gpLead.rotation.z = Math.PI;
    giantPencil.add(gpLead);

    // =========================================================================
    // 6. CREATIVE SKY PROJECTION: GLIDING ORIGAMI PAPER AIRPLANES & RIBBON PATHS
    // =========================================================================
    const skyFlightCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-5.5, 3.2, 0.5),
        new THREE.Vector3(-2.6, 5.1, -2.5),
        new THREE.Vector3(0, 5.45, -3.1),
        new THREE.Vector3(2.8, 4.95, -2.2),
        new THREE.Vector3(5.5, 3.4, 0.5),
        new THREE.Vector3(2.4, 2.1, -4.4),
        new THREE.Vector3(-2.4, 2.1, -4.4),
      ],
      true
    );

    const trailLine = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(skyFlightCurve, 128, 0.016, 6, true)),
      trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
        })
      )
    );
    scene.add(trailLine);

    // Origami Paper Airplane Geometry
    const planeGeo = trackGeo(new THREE.BufferGeometry());
    const planeVerts = new Float32Array([
      // Left outer wing
      0, 0, 0.38, -0.36, 0.05, -0.24, -0.07, 0.015, -0.24,
      // Left keel
      0, 0, 0.38, -0.07, 0.015, -0.24, 0, -0.1, -0.24,
      // Right keel
      0, 0, 0.38, 0, -0.1, -0.24, 0.07, 0.015, -0.24,
      // Right outer wing
      0, 0, 0.38, 0.07, 0.015, -0.24, 0.36, 0.05, -0.24,
    ]);
    planeGeo.setAttribute('position', new THREE.BufferAttribute(planeVerts, 3));
    planeGeo.computeVertexNormals();

    const planeMatWhite = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.4,
        side: THREE.DoubleSide,
      })
    );
    const planeMatGold = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        roughness: 0.35,
        side: THREE.DoubleSide,
      })
    );

    const paperPlanes: Array<{ mesh: THREE.Mesh; offset: number }> = [];
    for (let i = 0; i < 6; i++) {
      const pMesh = new THREE.Mesh(
        planeGeo,
        i % 2 === 0 ? planeMatWhite : planeMatGold
      );
      pMesh.scale.setScalar(1.05);
      pMesh.castShadow = true;
      scene.add(pMesh);
      paperPlanes.push({ mesh: pMesh, offset: i / 6 });
    }

    // =========================================================================
    // 7. FLOATING MINIATURE BOOKS & ACADEMIC GOLD STARS FIELD (INSTANCED)
    // =========================================================================
    const miniBookCount = 48;
    const miniBookGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.06, 0.32));
    const miniBookMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.42,
        metalness: 0.1,
      })
    );
    const miniBooks = new THREE.InstancedMesh(
      miniBookGeo,
      miniBookMat,
      miniBookCount
    );
    miniBooks.frustumCulled = false;

    const bookMeta: Array<{
      x: number;
      y: number;
      z: number;
      speed: number;
      phase: number;
      scale: number;
    }> = [];
    const academicPalette = [
      new THREE.Color(0x1b3b6f),
      new THREE.Color(0x15803d),
      new THREE.Color(0xd97706),
      new THREE.Color(0x0f766e),
      new THREE.Color(0xb91c1c),
    ];

    for (let i = 0; i < miniBookCount; i++) {
      let bx = (Math.random() - 0.5) * 24;
      const bz = -8.5 + Math.random() * 12;
      if (bz > -1 && Math.abs(bx) < 2.8) {
        bx += bx >= 0 ? 3.2 : -3.2;
      }
      const by = 0.9 + Math.random() * 5.8;
      const sc = 0.75 + Math.random() * 0.7;
      bookMeta.push({
        x: bx,
        y: by,
        z: bz,
        speed: 0.35 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        scale: sc,
      });
      _dummy.position.set(bx, by, bz);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      miniBooks.setMatrixAt(i, _dummy.matrix);
      miniBooks.setColorAt(i, academicPalette[i % academicPalette.length]);
    }
    miniBooks.instanceMatrix.needsUpdate = true;
    if (miniBooks.instanceColor) miniBooks.instanceColor.needsUpdate = true;
    miniBooks.computeBoundingSphere();
    scene.add(miniBooks);

    // =========================================================================
    // 8. ORBIT CONTROLS & POINTER PARALLAX
    // =========================================================================
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.05;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.minPolarAngle = 0.32;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.target.set(0, 1.75, 0);
    controls.update();

    const onOrbitStart = () => {
      manualOrbitRef.current = true;
    };
    controls.addEventListener('start', onOrbitStart);

    const pointer = { x: 0, y: 0 };
    const onPointerMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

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
      const isStudentMode = divisionRef.current === 'student';

      if (!prefersReducedMotion) {
        skyUniforms.uTime.value = elapsed;

        // Open Book Gentle Hover
        openBookGroup.position.y = stackY + 0.42 + Math.sin(elapsed * 1.2) * 0.06;
        openBookGroup.rotation.y = Math.sin(elapsed * 0.45) * 0.14;

        // 5 Projected Education Objects Orbiting the Book
        const orbitSpeed = isStudentMode ? 0.34 : 0.18;
        for (const subj of projectedSubjects) {
          const a = subj.angle + elapsed * orbitSpeed;
          subj.group.position.x = Math.cos(a) * subj.radius;
          subj.group.position.z = Math.sin(a) * subj.radius;
          subj.group.position.y =
            subj.baseY + Math.sin(elapsed * 1.65 + subj.phase) * 0.14;
          subj.group.rotation.y += delta * 0.7;
        }

        // Right Wing Chalkboard & Honor Animations
        deskGlobeSphere.rotation.y += delta * (isStudentMode ? 0.25 : 0.48);
        trophyStar.rotation.y += delta * 0.9;
        trophyStar.position.y = 1.28 + Math.sin(elapsed * 2.0) * 0.05;
        boardGroup.position.y = 2.45 + Math.sin(elapsed * 0.9) * 0.04;
        giantPencil.rotation.y += delta * 0.4;

        // Gliding Paper Airplanes along the Sky Curve
        const flightSpeed = isStudentMode ? 0.065 : -0.065;
        for (const plane of paperPlanes) {
          const t = ((plane.offset + elapsed * flightSpeed) % 1 + 1) % 1;
          const tNext = (t + (flightSpeed >= 0 ? 0.008 : -0.008) + 1) % 1;
          skyFlightCurve.getPointAt(t, _flightPos);
          skyFlightCurve.getPointAt(tNext, _flightNext);
          plane.mesh.position.copy(_flightPos);
          plane.mesh.lookAt(_flightNext);
        }

        // Floating Mini Books
        for (let i = 0; i < miniBookCount; i++) {
          const b = bookMeta[i];
          const py = b.y + Math.sin(elapsed * b.speed + b.phase) * 0.26;
          _dummy.position.set(b.x, py, b.z);
          _dummy.rotation.set(
            Math.sin(elapsed * 0.4 + b.phase) * 0.3,
            elapsed * 0.35 + b.phase,
            Math.cos(elapsed * 0.3 + b.phase) * 0.2
          );
          _dummy.scale.setScalar(b.scale);
          _dummy.updateMatrix();
          miniBooks.setMatrixAt(i, _dummy.matrix);
        }
        miniBooks.instanceMatrix.needsUpdate = true;
      }

      // Reactive Camera Framing
      if (!manualOrbitRef.current) {
        const baseZ = getBaseCamZ(camera.aspect || 1.5);
        const focusX = isStudentMode ? -1.15 : 1.15;
        const parallaxX = prefersReducedMotion ? 0 : pointer.x * 0.6;
        const parallaxY = prefersReducedMotion ? 0 : pointer.y * 0.3;

        _targetCamPos.set(focusX * 0.7 + parallaxX, 4.1 + parallaxY, baseZ);
        _targetLookAt.set(focusX * 0.5, 1.7, 0);

        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          _targetCamPos.x,
          3.0,
          delta
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          _targetCamPos.y,
          3.0,
          delta
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          _targetCamPos.z,
          3.0,
          delta
        );

        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          _targetLookAt.x,
          3.0,
          delta
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          _targetLookAt.y,
          3.0,
          delta
        );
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
      camera.aspect = w / Math.max(h, 1);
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
      window.removeEventListener('pointermove', onPointerMove);
      controls.removeEventListener('start', onOrbitStart);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        onContextRestored
      );
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="fixed inset-0 z-0 overflow-hidden bg-[#dde9f8]">
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
      />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#dde9f8] text-xs text-slate-600">
          Restoring 3D scene...
        </div>
      )}

      {/* Subtle Collapsible Bottom-Left 3D Interaction Pill */}
      <div className="hidden lg:flex flex-col items-start fixed bottom-4 left-5 z-20 pointer-events-auto">
        {controlsOpen ? (
          <div className="flex items-center gap-1.5 p-1.5 bg-white border border-slate-200 rounded-lg shadow-sm text-xs">
            <span className="px-2 text-slate-500 select-none">
              Drag background to orbit
            </span>
            <button
              type="button"
              onClick={handleResetView}
              className="px-2.5 py-1 font-medium text-white bg-[#1b3b6f] rounded-md hover:bg-[#142d57] cursor-pointer"
            >
              Reset View
            </button>
            <button
              type="button"
              onClick={() => setControlsOpen(false)}
              className="px-2 py-1 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Hide
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setControlsOpen(true)}
            className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded-md shadow-sm hover:text-slate-900 cursor-pointer"
          >
            3D View
          </button>
        )}
      </div>
    </div>
  );
}
