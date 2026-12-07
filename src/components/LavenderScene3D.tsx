"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/** Procedural carved stone texture + bump map so "NEXTON INTERNATIONAL" looks chiseled in rock */
function createCarvedStoneTextures() {
  const w = 1024;
  const h = 512;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d")!;

  // Warm limestone / granite base
  const grad = cCtx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#d6d0c4");
  grad.addColorStop(0.5, "#c4bdb0");
  grad.addColorStop(1, "#aba396");
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = "#b0b0b0";
  bCtx.fillRect(0, 0, w, h);

  // Natural stone speckles & mineral grain
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = 0.6 + Math.random() * 2.2;
    const dark = Math.random() > 0.5;
    cCtx.fillStyle = dark ? "rgba(70,65,58,0.16)" : "rgba(255,250,242,0.18)";
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    bCtx.fillStyle = dark ? "rgba(80,80,80,0.25)" : "rgba(210,210,210,0.25)";
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Subtle chiseled border frame
  cCtx.strokeStyle = "rgba(62,56,50,0.55)";
  cCtx.lineWidth = 10;
  cCtx.strokeRect(36, 36, w - 72, h - 72);
  bCtx.strokeStyle = "#303030";
  bCtx.lineWidth = 10;
  bCtx.strokeRect(36, 36, w - 72, h - 72);

  // Carved lettering helper (highlight below + deep chiseled shadow inside)
  const drawCarved = (
    text: string,
    y: number,
    font: string,
    depthOffset = 3
  ) => {
    cCtx.font = font;
    cCtx.textAlign = "center";
    cCtx.textBaseline = "middle";

    // Bottom-right lit bevel edge
    cCtx.fillStyle = "rgba(255,252,245,0.65)";
    cCtx.fillText(text, w / 2 + depthOffset, y + depthOffset);

    // Deep chiseled groove
    cCtx.fillStyle = "#332d27";
    cCtx.fillText(text, w / 2, y);

    // Bump map indentation
    bCtx.font = font;
    bCtx.textAlign = "center";
    bCtx.textBaseline = "middle";
    bCtx.fillStyle = "#181818";
    bCtx.fillText(text, w / 2, y);
  };

  drawCarved("NEXTON", h / 2 - 58, "900 94px Georgia, serif", 4);
  drawCarved("INTERNATIONAL", h / 2 + 34, "800 66px Georgia, serif", 3);
  drawCarved("— LAVENDER ESTATE —", h / 2 + 115, "700 26px Segoe UI, sans-serif", 2);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  return { map, bumpMap };
}

/** Procedural ground texture with plowed soil rows & sunlit meadow grass */
function createFarmGroundTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;

  // Rich olive-sage grass base
  ctx.fillStyle = "#5b7748";
  ctx.fillRect(0, 0, 512, 512);

  // Subtle organic turf noise
  for (let i = 0; i < 3500; i++) {
    ctx.fillStyle =
      Math.random() > 0.5 ? "rgba(124,152,92,0.22)" : "rgba(56,74,40,0.22)";
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural stone wall texture for farmhouse */
function createStoneWallTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ebe3d5";
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 28) {
    const offset = (y / 28) % 2 === 0 ? 0 : 24;
    for (let x = -24; x < 256; x += 48) {
      const shade = 215 + Math.floor(Math.random() * 25);
      ctx.fillStyle = `rgb(${shade}, ${shade - 8}, ${shade - 18})`;
      ctx.fillRect(x + offset + 2, y + 2, 44, 24);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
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
    scene.fog = new THREE.FogExp2(0xefe6ff, 0.022);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 140);
    camera.position.set(1.2, 2.75, 13.8);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    // Golden-hour Provence lighting
    const hemiLight = new THREE.HemisphereLight(0xfff5eb, 0x4b633c, 1.15);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffe7c2, 1.75);
    sunLight.position.set(12, 14, 10);
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xc4b5fd, 0.55);
    fillLight.position.set(-10, 6, -6);
    scene.add(fillLight);

    // Soft glowing sun disc in sky
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 24),
      new THREE.MeshBasicMaterial({ color: 0xfff3d6, transparent: true, opacity: 0.55 })
    );
    sunDisc.position.set(-16, 12, -38);
    scene.add(sunDisc);

    // Rolling valley height function
    const hillHeight = (x: number, z: number) =>
      Math.sin(x * 0.14) * 0.5 + Math.cos(z * 0.18) * 0.42 - Math.abs(x) * 0.018;

    // 1. Textured Farm Ground
    const groundTex = createFarmGroundTexture();
    const groundGeo = new THREE.PlaneGeometry(70, 56, 44, 36);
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

    // Distant layered lavender-mist mountains along horizon
    const mtMat = new THREE.MeshStandardMaterial({
      color: 0x8b7aa8,
      roughness: 0.95,
    });
    for (let i = -3; i <= 3; i++) {
      const mt = new THREE.Mesh(
        new THREE.ConeGeometry(11 + Math.abs(i) * 2, 7.5 + (i % 2) * 2, 7),
        mtMat
      );
      mt.position.set(i * 13, 1.2, -30 - Math.abs(i) * 2);
      mt.scale.set(1.6, 1, 0.7);
      scene.add(mt);
    }

    // 2. Real-Life Bushy Lavender Crops (InstancedMesh: foliage mounds + dense flower spikes!)
    const bushCenters: { x: number; z: number; scale: number }[] = [];
    for (let rowIdx = -8; rowIdx <= 8; rowIdx++) {
      const baseX = rowIdx * 1.38;
      for (let z = -15; z <= 9.5; z += 0.62) {
        // Clear path & courtyard around the Carved Stone (-1.5, 4.2) and Farmhouse (-5.4, -7.2)
        if (baseX > -8.2 && baseX < -2.6 && z > -10.2 && z < -4.2) continue;
        if (baseX > -3.2 && baseX < 0.4 && z > 2.2 && z < 6.4) continue;
        const curveX = baseX + Math.sin(z * 0.16) * 0.5;
        bushCenters.push({
          x: curveX + (Math.random() - 0.5) * 0.12,
          z: z + (Math.random() - 0.5) * 0.1,
          scale: 0.85 + Math.random() * 0.35,
        });
      }
    }

    // Silvery-green foliage mounds (1 draw call!)
    const foliageGeo = new THREE.IcosahedronGeometry(0.36, 1);
    foliageGeo.scale(1.15, 0.65, 1.15);
    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0x5c7c58,
      roughness: 0.88,
    });
    const foliageMesh = new THREE.InstancedMesh(
      foliageGeo,
      foliageMat,
      bushCenters.length
    );

    // Plowed dark soil ridge strips under each row
    const soilGeo = new THREE.BoxGeometry(0.56, 0.12, 24);
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.96 });
    const soilMesh = new THREE.InstancedMesh(soilGeo, soilMat, 17);
    const dummy = new THREE.Object3D();
    for (let r = -8; r <= 8; r++) {
      const rx = r * 1.38;
      dummy.position.set(rx, hillHeight(rx, -3) - 0.02, -3);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      soilMesh.setMatrixAt(r + 8, dummy.matrix);
    }
    soilMesh.instanceMatrix.needsUpdate = true;
    scene.add(soilMesh);

    // 7 slender flower spikes per bush -> ~3,500 real-life lavender spikes in 1 draw call!
    const spikesPerBush = 7;
    const totalSpikes = bushCenters.length * spikesPerBush;
    const spikeGeo = new THREE.CylinderGeometry(0.024, 0.042, 0.44, 5);
    spikeGeo.translate(0, 0.44, 0);
    const spikeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.65,
    });
    const spikeMesh = new THREE.InstancedMesh(spikeGeo, spikeMat, totalSpikes);

    const lavenderColors = [
      new THREE.Color(0x5b21b6),
      new THREE.Color(0x6d28d9),
      new THREE.Color(0x7c3aed),
      new THREE.Color(0x8b5cf6),
      new THREE.Color(0x9333ea),
    ];

    let spikeIdx = 0;
    bushCenters.forEach((b, i) => {
      const y = hillHeight(b.x, b.z);
      dummy.position.set(b.x, y + 0.16, b.z);
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      dummy.scale.setScalar(b.scale);
      dummy.updateMatrix();
      foliageMesh.setMatrixAt(i, dummy.matrix);

      for (let s = 0; s < spikesPerBush; s++) {
        const angle = (s / spikesPerBush) * Math.PI * 2 + Math.random() * 0.4;
        const rad = s === 0 ? 0 : 0.12 + Math.random() * 0.14;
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
        dummy.scale.setScalar(b.scale * (0.85 + Math.random() * 0.3));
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

    // 3. Cobblestone Garden Stones leading from Carved Monument to Farmhouse
    const cobbleGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.08, 7);
    const cobbleMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 });
    const cobbleMesh = new THREE.InstancedMesh(cobbleGeo, cobbleMat, 14);
    for (let c = 0; c < 14; c++) {
      const t = c / 13;
      const cx = -1.6 - t * 3.4 + Math.sin(t * 4) * 0.25;
      const cz = 3.2 - t * 8.2;
      dummy.position.set(cx, hillHeight(cx, cz) + 0.03, cz);
      dummy.rotation.set(0, c * 0.6, 0);
      dummy.scale.set(1.1, 1, 0.85);
      dummy.updateMatrix();
      cobbleMesh.setMatrixAt(c, dummy.matrix);
    }
    cobbleMesh.instanceMatrix.needsUpdate = true;
    scene.add(cobbleMesh);

    // 4. CARVED STONE MONUMENT ("NEXTON INTERNATIONAL") in crisp clear view!
    const stoneX = -1.65;
    const stoneZ = 4.5;
    const stoneY = hillHeight(stoneX, stoneZ);
    const { map: stoneMap, bumpMap: stoneBump } = createCarvedStoneTextures();

    const monumentGroup = new THREE.Group();
    monumentGroup.position.set(stoneX, stoneY, stoneZ);
    monumentGroup.rotation.y = 0.22;

    // Stepped stone plinth base
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.42, 1.15),
      new THREE.MeshStandardMaterial({ color: 0x9e978b, roughness: 0.92 })
    );
    plinth.position.y = 0.21;
    monumentGroup.add(plinth);

    // Carved granite monolith slab
    const slabMatSide = new THREE.MeshStandardMaterial({
      color: 0xbcb5a8,
      roughness: 0.9,
    });
    const slabMatFront = new THREE.MeshStandardMaterial({
      map: stoneMap,
      bumpMap: stoneBump,
      bumpScale: 0.06,
      roughness: 0.85,
    });
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(2.95, 1.48, 0.56),
      [
        slabMatSide,
        slabMatSide,
        slabMatSide,
        slabMatSide,
        slabMatFront,
        slabMatSide,
      ]
    );
    slab.position.y = 1.15;
    monumentGroup.add(slab);

    // Rounded stone cap
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 0.16, 0.66),
      new THREE.MeshStandardMaterial({ color: 0xa39c90, roughness: 0.9 })
    );
    cap.position.y = 1.94;
    monumentGroup.add(cap);

    scene.add(monumentGroup);

    // 5. Realistic Provence Stone Farmhouse + Cypress Trees in midground
    const farmX = -5.4;
    const farmZ = -7.2;
    const farmY = hillHeight(farmX, farmZ);
    const farmhouse = new THREE.Group();
    farmhouse.position.set(farmX, farmY, farmZ);
    farmhouse.rotation.y = 0.38;

    const wallTex = createStoneWallTexture();
    const cottageBody = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 2.2, 2.8),
      new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88 })
    );
    cottageBody.position.y = 1.1;
    farmhouse.add(cottageBody);

    // Terracotta pitched roof
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(3.05, 1.45, 4),
      new THREE.MeshStandardMaterial({ color: 0x9a4a35, roughness: 0.8 })
    );
    roof.position.y = 2.92;
    roof.rotation.y = Math.PI / 4;
    farmhouse.add(roof);

    // Stone chimney
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 1.1, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x8a8278, roughness: 0.9 })
    );
    chimney.position.set(1.0, 3.1, -0.4);
    farmhouse.add(chimney);

    // Wooden door & warm glowing windows
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 1.25, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.8 })
    );
    door.position.set(0, 0.62, 1.41);
    farmhouse.add(door);

    const winMat = new THREE.MeshBasicMaterial({ color: 0xffebb3 });
    const winL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.6, 0.1), winMat);
    winL.position.set(-1.1, 1.2, 1.41);
    const winR = winL.clone();
    winR.position.x = 1.1;
    farmhouse.add(winL, winR);

    scene.add(farmhouse);

    // Mediterranean Cypress Trees flanking the farmhouse (classic Provence look!)
    const cypressPositions = [
      [-8.3, -8.5, 1.2],
      [-7.6, -9.8, 1.45],
      [-2.8, -9.2, 1.3],
      [4.5, -14.0, 1.5],
      [7.2, -13.2, 1.25],
      [-11.5, -12.0, 1.35],
    ];
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a3d28, roughness: 0.9 });
    const cyMat = new THREE.MeshStandardMaterial({ color: 0x2f4f32, roughness: 0.85 });
    for (const [tx, tz, ts] of cypressPositions) {
      const ty = hillHeight(tx, tz);
      const tree = new THREE.Group();
      tree.position.set(tx, ty, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.9, 6), trunkMat);
      trunk.position.y = 0.45;
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.6, 8), cyMat);
      crown.position.y = 2.4;
      tree.add(trunk, crown);
      tree.scale.setScalar(ts);
      scene.add(tree);
    }

    // 6. Lightweight Drifting Lavender Petals (75 points)
    const petalCount = 75;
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
      mouseY = (e.clientY / window.innerHeight - 0.5) * 0.55;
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

      // Gentle breeze across all 3,500+ lavender spikes in 1 uniform matrix!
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
      camera.position.y += (2.75 - mouseY - camera.position.y) * 0.03;
      camera.lookAt(-1.2, 1.35, -1.5);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("resize", onResize);
      stoneMap.dispose();
      stoneBump.dispose();
      groundTex.dispose();
      wallTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 -z-10 bg-gradient-to-b from-[#fef3e2] via-[#efe5ff] to-[#d8c4ff]"
    />
  );
}
