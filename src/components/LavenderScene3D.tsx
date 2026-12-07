"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/** Procedural carved granite/limestone plaque reading ONLY "NEXTON INTERNATIONAL" */
function createCarvedStoneTextures() {
  const w = 1024;
  const h = 384;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d")!;

  const grad = cCtx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#ded8cc");
  grad.addColorStop(0.5, "#cbc4b6");
  grad.addColorStop(1, "#b4ac9e");
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = "#b5b5b5";
  bCtx.fillRect(0, 0, w, h);

  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = 0.6 + Math.random() * 2.0;
    const dark = Math.random() > 0.5;
    cCtx.fillStyle = dark ? "rgba(60,55,48,0.16)" : "rgba(255,252,245,0.18)";
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    bCtx.fillStyle = dark ? "rgba(85,85,85,0.22)" : "rgba(215,215,215,0.22)";
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  cCtx.strokeStyle = "rgba(62,56,50,0.5)";
  cCtx.lineWidth = 8;
  cCtx.strokeRect(28, 28, w - 56, h - 56);
  bCtx.strokeStyle = "#2b2b2b";
  bCtx.lineWidth = 8;
  bCtx.strokeRect(28, 28, w - 56, h - 56);

  const drawCarved = (text: string, y: number, font: string, depth = 3) => {
    cCtx.font = font;
    cCtx.textAlign = "center";
    cCtx.textBaseline = "middle";
    cCtx.fillStyle = "rgba(255,252,245,0.7)";
    cCtx.fillText(text, w / 2 + depth, y + depth);
    cCtx.fillStyle = "#2d2722";
    cCtx.fillText(text, w / 2, y);

    bCtx.font = font;
    bCtx.textAlign = "center";
    bCtx.textBaseline = "middle";
    bCtx.fillStyle = "#141414";
    bCtx.fillText(text, w / 2, y);
  };

  drawCarved("NEXTON", h / 2 - 46, "900 98px Segoe UI, sans-serif", 4);
  drawCarved("INTERNATIONAL", h / 2 + 54, "800 66px Segoe UI, sans-serif", 3);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  return { map, bumpMap };
}

/** Realistic architectural glass curtain-wall texture with floor bands, warm interior office lights & sky reflections */
function createGlassCurtainTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;

  // Reflected sky + lavender twilight gradient on glass
  const skyGrad = ctx.createLinearGradient(0, 0, w, h);
  skyGrad.addColorStop(0, "#9fb8e8");
  skyGrad.addColorStop(0.45, "#6b7eb8");
  skyGrad.addColorStop(1, "#3b3a66");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Diagonal architectural specular reflection streak
  const sheen = ctx.createLinearGradient(0, 0, w, h * 0.7);
  sheen.addColorStop(0, "rgba(255,245,230,0.0)");
  sheen.addColorStop(0.48, "rgba(255,245,230,0.28)");
  sheen.addColorStop(0.55, "rgba(255,255,255,0.06)");
  sheen.addColorStop(1, "rgba(255,255,255,0.0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Multi-floor warm glowing office interior strips & dark structural spandrels
  const floors = 4;
  const cols = 6;
  const fw = w / cols;
  const fh = h / floors;

  for (let f = 0; f < floors; f++) {
    const y0 = f * fh;
    // Warm interior ceiling glow inside some office bays
    for (let col = 0; col < cols; col++) {
      const lit = (f + col) % 2 === 0 || f === 0;
      if (lit) {
        const glow = ctx.createLinearGradient(0, y0 + 18, 0, y0 + fh - 16);
        glow.addColorStop(0, "rgba(255,234,179,0.52)");
        glow.addColorStop(1, "rgba(186,198,255,0.12)");
        ctx.fillStyle = glow;
        ctx.fillRect(col * fw + 4, y0 + 16, fw - 8, fh - 30);
      }
    }
    // Dark anodized spandrel slab between floors
    ctx.fillStyle = "rgba(24,28,48,0.82)";
    ctx.fillRect(0, y0, w, 16);
  }

  // Crisp aluminum mullions
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 4;
  for (let col = 0; col <= cols; col++) {
    ctx.beginPath();
    ctx.moveTo(col * fw, 0);
    ctx.lineTo(col * fw, h);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Realistic textured meadow & organic soil ground */
function createFarmGroundTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#4f6d3f";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5000; i++) {
    ctx.fillStyle =
      Math.random() > 0.5 ? "rgba(128,158,92,0.22)" : "rgba(44,60,32,0.24)";
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft golden-hour sky dome texture */
function createSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "#c4b5fd");
  grad.addColorStop(0.45, "#e9d5ff");
  grad.addColorStop(0.78, "#fde6d8");
  grad.addColorStop(1, "#fff1db");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Soft wispy sunset clouds
  for (let i = 0; i < 18; i++) {
    const cx = Math.random() * 512;
    const cy = 120 + Math.random() * 200;
    const rx = 50 + Math.random() * 90;
    const ry = 10 + Math.random() * 18;
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    cg.addColorStop(0, "rgba(255,250,245,0.45)");
    cg.addColorStop(1, "rgba(255,250,245,0)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function LavenderScene3D() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xede2ff, 0.02);

    const skyTex = createSkyTexture();
    scene.background = skyTex;

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 160);
    camera.position.set(1.2, 2.7, 13.8);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.appendChild(renderer.domElement);

    // Golden-hour sunlight + cool sky hemisphere fill
    const hemiLight = new THREE.HemisphereLight(0xfff5eb, 0x3e5430, 1.2);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffe4bd, 1.85);
    sunLight.position.set(14, 15, 10);
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0xc4b5fd, 0.7);
    rimLight.position.set(-12, 8, -8);
    scene.add(rimLight);

    // Rolling valley height function
    const hillHeight = (x: number, z: number) =>
      Math.sin(x * 0.13) * 0.45 + Math.cos(z * 0.16) * 0.38 - Math.abs(x) * 0.015;

    // 1. Textured Farm Ground
    const groundTex = createFarmGroundTexture();
    const groundGeo = new THREE.PlaneGeometry(80, 64, 44, 36);
    groundGeo.rotateX(-Math.PI / 2);
    const gPos = groundGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < gPos.count; i++) {
      gPos.setY(i, hillHeight(gPos.getX(i), gPos.getZ(i)));
    }
    groundGeo.computeVertexNormals();
    const ground = new THREE.Mesh(
      groundGeo,
      new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.94 })
    );
    scene.add(ground);

    // Layered distant mountains with atmospheric depth
    const mtFarMat = new THREE.MeshStandardMaterial({ color: 0x9b8db8, roughness: 0.96 });
    const mtNearMat = new THREE.MeshStandardMaterial({ color: 0x73638f, roughness: 0.95 });
    for (let i = -4; i <= 4; i++) {
      const mtFar = new THREE.Mesh(
        new THREE.ConeGeometry(13 + Math.abs(i) * 2, 9 + (i % 2) * 2, 8),
        mtFarMat
      );
      mtFar.position.set(i * 14, 1.8, -36 - Math.abs(i) * 2);
      mtFar.scale.set(1.7, 1, 0.75);
      scene.add(mtFar);

      const mtNear = new THREE.Mesh(
        new THREE.ConeGeometry(9 + Math.abs(i), 5.5 + ((i + 1) % 2) * 1.5, 7),
        mtNearMat
      );
      mtNear.position.set(i * 11 + 4, 0.8, -25 - Math.abs(i));
      mtNear.scale.set(1.5, 1, 0.7);
      scene.add(mtNear);
    }

    // 2. Real-Life Dense Lavender Crops (InstancedMesh)
    const bushCenters: { x: number; z: number; scale: number }[] = [];
    for (let rowIdx = -9; rowIdx <= 9; rowIdx++) {
      const baseX = rowIdx * 1.32;
      for (let z = -15; z <= 9.5; z += 0.56) {
        // Clear courtyard cleanly around Nexton International Glass HQ (-3.5, -2.6)
        if (baseX > -7.8 && baseX < 0.8 && z > -5.8 && z < 1.2) continue;
        // Clear cobblestone walkway in front of entrance
        if (baseX > -4.3 && baseX < -2.4 && z >= 1.2 && z < 8.5) continue;
        const curveX = baseX + Math.sin(z * 0.16) * 0.45;
        bushCenters.push({
          x: curveX + (Math.random() - 0.5) * 0.12,
          z: z + (Math.random() - 0.5) * 0.1,
          scale: 0.82 + Math.random() * 0.4,
        });
      }
    }

    const dummy = new THREE.Object3D();

    // Plowed soil ridges under lavender rows
    const soilGeo = new THREE.BoxGeometry(0.54, 0.12, 24);
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x453224, roughness: 0.96 });
    const soilMesh = new THREE.InstancedMesh(soilGeo, soilMat, 19);
    for (let r = -9; r <= 9; r++) {
      const rx = r * 1.32;
      dummy.position.set(rx, hillHeight(rx, -3) - 0.03, -3);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      soilMesh.setMatrixAt(r + 9, dummy.matrix);
    }
    soilMesh.instanceMatrix.needsUpdate = true;
    scene.add(soilMesh);

    // Silvery-green foliage mounds
    const foliageGeo = new THREE.IcosahedronGeometry(0.36, 1);
    foliageGeo.scale(1.18, 0.62, 1.18);
    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0x567854,
      roughness: 0.88,
    });
    const foliageMesh = new THREE.InstancedMesh(
      foliageGeo,
      foliageMat,
      bushCenters.length
    );

    // 8 slender flower spikes per bush (~4,400 spikes in 1 draw call!)
    const spikesPerBush = 8;
    const totalSpikes = bushCenters.length * spikesPerBush;
    const spikeGeo = new THREE.CylinderGeometry(0.022, 0.04, 0.46, 5);
    spikeGeo.translate(0, 0.45, 0);
    const spikeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.6,
    });
    const spikeMesh = new THREE.InstancedMesh(spikeGeo, spikeMat, totalSpikes);

    const lavenderColors = [
      new THREE.Color(0x4c1d95),
      new THREE.Color(0x6d28d9),
      new THREE.Color(0x7c3aed),
      new THREE.Color(0x8b5cf6),
      new THREE.Color(0xa78bfa),
    ];

    let spikeIdx = 0;
    bushCenters.forEach((b, i) => {
      const y = hillHeight(b.x, b.z);
      dummy.position.set(b.x, y + 0.15, b.z);
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      dummy.scale.setScalar(b.scale);
      dummy.updateMatrix();
      foliageMesh.setMatrixAt(i, dummy.matrix);

      for (let s = 0; s < spikesPerBush; s++) {
        const angle = (s / spikesPerBush) * Math.PI * 2 + Math.random() * 0.4;
        const rad = s === 0 ? 0 : 0.11 + Math.random() * 0.15;
        dummy.position.set(
          b.x + Math.cos(angle) * rad,
          y + 0.1,
          b.z + Math.sin(angle) * rad
        );
        dummy.rotation.set(
          Math.sin(angle) * 0.28 + (Math.random() - 0.5) * 0.12,
          angle,
          -Math.cos(angle) * 0.28 + (Math.random() - 0.5) * 0.12
        );
        dummy.scale.setScalar(b.scale * (0.85 + Math.random() * 0.32));
        dummy.updateMatrix();
        spikeMesh.setMatrixAt(spikeIdx, dummy.matrix);
        spikeMesh.setColorAt(
          spikeIdx,
          lavenderColors[(i + s) % lavenderColors.length]
        );
        spikeIdx++;
      }
    });
    foliageMesh.instanceMatrix.needsUpdate = true;
    spikeMesh.instanceMatrix.needsUpdate = true;
    if (spikeMesh.instanceColor) spikeMesh.instanceColor.needsUpdate = true;
    scene.add(foliageMesh);
    scene.add(spikeMesh);

    // 3. Stone Walkway & Bollard Garden Lights leading to Glass HQ
    const paverGeo = new THREE.BoxGeometry(1.15, 0.08, 0.65);
    const paverMat = new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.88 });
    const paverMesh = new THREE.InstancedMesh(paverGeo, paverMat, 10);
    for (let p = 0; p < 10; p++) {
      const pz = 1.4 + p * 0.74;
      const px = -3.35 + Math.sin(p * 0.3) * 0.08;
      dummy.position.set(px, hillHeight(px, pz) + 0.02, pz);
      dummy.rotation.set(0, 0.12, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      paverMesh.setMatrixAt(p, dummy.matrix);
    }
    paverMesh.instanceMatrix.needsUpdate = true;
    scene.add(paverMesh);

    // Warm pathway bollard lights along walkway
    const bollardPostMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.4 });
    const bollardGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    for (let b = 0; b < 4; b++) {
      const bz = 1.6 + b * 1.85;
      for (const side of [-0.85, 0.85]) {
        const bx = -3.35 + side;
        const by = hillHeight(bx, bz);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.55, 8), bollardPostMat);
        post.position.set(bx, by + 0.27, bz);
        const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), bollardGlowMat);
        bulb.position.set(bx, by + 0.56, bz);
        scene.add(post, bulb);
      }
    }

    // 4. REALISTIC MODERN GLASS CORPORATE BUILDING ("NEXTON INTERNATIONAL")
    const hqX = -3.5;
    const hqZ = -2.6;
    const hqY = hillHeight(hqX, hqZ);
    const { map: stoneMap, bumpMap: stoneBump } = createCarvedStoneTextures();
    const glassTex = createGlassCurtainTexture();

    const hqGroup = new THREE.Group();
    hqGroup.position.set(hqX, hqY, hqZ);
    hqGroup.rotation.y = 0.25;

    // Concrete architectural podium & entrance steps
    const podium = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.42, 4.8),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 })
    );
    podium.position.y = 0.21;
    hqGroup.add(podium);

    const steps = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.22, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.75 })
    );
    steps.position.set(0, 0.11, 2.65);
    hqGroup.add(steps);

    // Core dark interior volume behind glass
    const interiorCore = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 4.1, 3.4),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
    );
    interiorCore.position.y = 2.45;
    hqGroup.add(interiorCore);

    // Realistic Multi-Floor Glass Curtain Wall (front + sides)
    const glassWallMat = new THREE.MeshPhysicalMaterial({
      map: glassTex,
      roughness: 0.08,
      metalness: 0.45,
      reflectivity: 0.9,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const frontGlass = new THREE.Mesh(
      new THREE.BoxGeometry(5.88, 3.85, 3.48),
      glassWallMat
    );
    frontGlass.position.y = 2.45;
    hqGroup.add(frontGlass);

    // Sleek lower architectural stone & aluminum side wing
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 2.35, 3.0),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.15 })
    );
    wing.position.set(-3.4, 1.55, -0.2);
    hqGroup.add(wing);

    const wingGlass = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 1.5, 3.06),
      glassWallMat
    );
    wingGlass.position.set(-3.4, 1.6, -0.2);
    hqGroup.add(wingGlass);

    // Cantilevered steel/glass roof fins & top architectural crown
    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 0.28, 3.9),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.6 })
    );
    crown.position.y = 4.52;
    hqGroup.add(crown);

    // Recessed glowing double glass lobby doors
    const lobbyMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const lobby = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.35, 0.15), lobbyMat);
    lobby.position.set(0, 1.08, 1.76);
    hqGroup.add(lobby);

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.1, 1.25),
      new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.3, metalness: 0.65 })
    );
    canopy.position.set(0, 1.85, 2.25);
    hqGroup.add(canopy);

    // Carved Stone "NEXTON INTERNATIONAL" Monument Plaque at the building's front podium!
    const slabSideMat = new THREE.MeshStandardMaterial({ color: 0xb0a89b, roughness: 0.9 });
    const slabFrontMat = new THREE.MeshStandardMaterial({
      map: stoneMap,
      bumpMap: stoneBump,
      bumpScale: 0.05,
      roughness: 0.84,
    });
    const stoneBanner = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 1.15, 0.38),
      [slabSideMat, slabSideMat, slabSideMat, slabSideMat, slabFrontMat, slabSideMat]
    );
    stoneBanner.position.set(2.35, 1.0, 2.22);
    hqGroup.add(stoneBanner);

    scene.add(hqGroup);

    // Mediterranean Cypress Trees framing the glass campus
    const cypressPositions = [
      [-8.6, -6.5, 1.35],
      [-7.8, -8.8, 1.55],
      [1.8, -6.2, 1.3],
      [5.5, -13.5, 1.5],
      [-11.8, -11.0, 1.4],
    ];
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4f3522, roughness: 0.9 });
    const cyMat = new THREE.MeshStandardMaterial({ color: 0x2b4a2e, roughness: 0.86 });
    for (const [tx, tz, ts] of cypressPositions) {
      const ty = hillHeight(tx, tz);
      const tree = new THREE.Group();
      tree.position.set(tx, ty, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.9, 6), trunkMat);
      trunk.position.y = 0.45;
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.62, 3.6, 8), cyMat);
      crown.position.y = 2.4;
      tree.add(trunk, crown);
      tree.scale.setScalar(ts);
      scene.add(tree);
    }

    // 5. Lightweight Drifting Lavender Petals (70 points)
    const petalCount = 70;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(petalCount * 3);
    for (let i = 0; i < petalCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 24;
      pPos[i * 3 + 1] = Math.random() * 6 + 0.4;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 18;
    }
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xa78bfa,
      size: 0.11,
      transparent: true,
      opacity: 0.65,
    });
    const petals = new THREE.Points(pGeo, pMat);
    scene.add(petals);

    let mouseX = 0;
    let mouseY = 0;
    const onMouseMove = (e: MouseEvent) => {
      mouseX = (e.clientX / window.innerWidth - 0.5) * 1.1;
      mouseY = (e.clientY / window.innerHeight - 0.5) * 0.5;
    };
    window.addEventListener("mousemove", onMouseMove);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    let frameId = 0;
    let t = 0;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      t += 0.014;

      spikeMesh.rotation.z = Math.sin(t * 1.3) * 0.011;
      spikeMesh.rotation.x = Math.cos(t * 0.9) * 0.007;

      const arr = pGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < petalCount; i++) {
        let py = arr.getY(i) - 0.005;
        let px = arr.getX(i) + Math.sin(t + i) * 0.003;
        if (py < 0.2) py = 6.5;
        if (px > 12) px = -12;
        arr.setY(i, py);
        arr.setX(i, px);
      }
      arr.needsUpdate = true;

      camera.position.x += (1.2 + mouseX - camera.position.x) * 0.03;
      camera.position.y += (2.7 - mouseY - camera.position.y) * 0.03;
      camera.lookAt(-1.2, 1.55, -1.8);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("resize", onResize);
      skyTex.dispose();
      stoneMap.dispose();
      stoneBump.dispose();
      glassTex.dispose();
      groundTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={mountRef} className="fixed inset-0 -z-10" />;
}
