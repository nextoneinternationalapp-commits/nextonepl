"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

function createSignTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    // Rich dark walnut wood background with warm gold border
    ctx.fillStyle = "#2e1a47";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "#d8b4fe";
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 36px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 - 6);

    ctx.fillStyle = "#c4b5fd";
    ctx.font = "600 15px Segoe UI, sans-serif";
    ctx.fillText("LAVENDER ESTATE • EST. 2026", canvas.width / 2, canvas.height / 2 + 28);
  }
  const tex = new THREE.CanvasTexture(canvas);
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
    scene.fog = new THREE.FogExp2(0xf3ebff, 0.026);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 120);
    camera.position.set(0.5, 3.2, 13.5);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    container.appendChild(renderer.domElement);

    // Warm golden-hour sunlight + soft lavender sky fill
    const hemiLight = new THREE.HemisphereLight(0xfaf5ff, 0x6b7f5e, 1.05);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff4e0, 1.45);
    sunLight.position.set(10, 14, 9);
    scene.add(sunLight);

    const lavenderGlow = new THREE.PointLight(0xa78bfa, 1.6, 28);
    lavenderGlow.position.set(-6, 4, 2);
    scene.add(lavenderGlow);

    // Terrain helper function so farm rows & farmhouse sit flush on the rolling hill
    const hillHeight = (x: number, z: number) =>
      Math.sin(x * 0.16) * 0.55 + Math.cos(z * 0.22) * 0.45 - Math.abs(x) * 0.02;

    // 1. Static sculpted meadow ground (no per-frame normal recomputation = 0 CPU lag!)
    const groundGeo = new THREE.PlaneGeometry(54, 42, 40, 32);
    groundGeo.rotateX(-Math.PI / 2);
    const gPos = groundGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < gPos.count; i++) {
      const gx = gPos.getX(i);
      const gz = gPos.getZ(i);
      gPos.setY(i, hillHeight(gx, gz));
    }
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x6f8f65,
      roughness: 0.92,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    scene.add(ground);

    // 2. Instanced Lavender Farm Rows (1 draw call for stems + 1 draw call for blooms!)
    const rows: { x: number; z: number; scale: number; swayOffset: number }[] = [];
    for (let rowIdx = -7; rowIdx <= 7; rowIdx++) {
      const baseX = rowIdx * 1.45;
      for (let z = -14; z <= 8; z += 0.68) {
        // Leave a neat clearing around the farmhouse (-6.5..-2.0, -7.5..-3.5)
        if (baseX > -7.2 && baseX < -1.8 && z > -8.2 && z < -3.0) continue;
        const curveX = baseX + Math.sin(z * 0.18) * 0.55;
        rows.push({
          x: curveX + (Math.random() - 0.5) * 0.18,
          z: z + (Math.random() - 0.5) * 0.15,
          scale: 0.8 + Math.random() * 0.45,
          swayOffset: Math.random() * Math.PI * 2,
        });
      }
    }

    const stemCount = rows.length;
    const stemGeo = new THREE.CylinderGeometry(0.022, 0.036, 0.72, 5);
    stemGeo.translate(0, 0.36, 0);
    const stemMat = new THREE.MeshStandardMaterial({
      color: 0x5c7c4e,
      roughness: 0.85,
    });
    const stemMesh = new THREE.InstancedMesh(stemGeo, stemMat, stemCount);

    const bloomGeo = new THREE.ConeGeometry(0.11, 0.42, 6);
    bloomGeo.translate(0, 0.76, 0);
    const bloomMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.6,
    });
    const bloomMesh = new THREE.InstancedMesh(bloomGeo, bloomMat, stemCount);

    const dummy = new THREE.Object3D();
    const lavenderPalette = [
      new THREE.Color(0x7c3aed),
      new THREE.Color(0x8b5cf6),
      new THREE.Color(0x9333ea),
      new THREE.Color(0xa78bfa),
    ];

    rows.forEach((r, i) => {
      const y = hillHeight(r.x, r.z);
      dummy.position.set(r.x, y, r.z);
      dummy.rotation.set(
        (Math.random() - 0.5) * 0.18,
        Math.random() * Math.PI,
        (Math.random() - 0.5) * 0.18
      );
      dummy.scale.setScalar(r.scale);
      dummy.updateMatrix();
      stemMesh.setMatrixAt(i, dummy.matrix);
      bloomMesh.setMatrixAt(i, dummy.matrix);
      bloomMesh.setColorAt(
        i,
        lavenderPalette[i % lavenderPalette.length]
      );
    });
    stemMesh.instanceMatrix.needsUpdate = true;
    bloomMesh.instanceMatrix.needsUpdate = true;
    if (bloomMesh.instanceColor) bloomMesh.instanceColor.needsUpdate = true;
    scene.add(stemMesh);
    scene.add(bloomMesh);

    // 3. Charming Small Farmhouse with "NEXTON INTERNATIONAL" Sign
    const farmX = -4.6;
    const farmZ = -5.8;
    const farmY = hillHeight(farmX, farmZ);
    const farmhouse = new THREE.Group();
    farmhouse.position.set(farmX, farmY, farmZ);
    farmhouse.rotation.y = 0.42;

    // Cottage main body (warm cream plaster)
    const bodyMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.9, 2.4),
      new THREE.MeshStandardMaterial({ color: 0xfef9ef, roughness: 0.85 })
    );
    bodyMesh.position.y = 0.95;
    farmhouse.add(bodyMesh);

    // Sloped pitched roof (rustic lavender-slate)
    const roofMesh = new THREE.Mesh(
      new THREE.ConeGeometry(2.55, 1.35, 4),
      new THREE.MeshStandardMaterial({ color: 0x4c1d95, roughness: 0.75 })
    );
    roofMesh.position.y = 2.55;
    roofMesh.rotation.y = Math.PI / 4;
    farmhouse.add(roofMesh);

    // Wooden door
    const doorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 1.05, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.8 })
    );
    doorMesh.position.set(0, 0.52, 1.21);
    farmhouse.add(doorMesh);

    // Warm glowing cottage windows
    const winMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    const winL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.08), winMat);
    winL.position.set(-0.92, 1.05, 1.21);
    const winR = winL.clone();
    winR.position.x = 0.92;
    farmhouse.add(winL, winR);

    // "NEXTON INTERNATIONAL" Signboard on front porch / roof fascia
    const signTex = createSignTexture("NEXTON INTERNATIONAL");
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.62, 0.1),
      [
        new THREE.MeshStandardMaterial({ color: 0x3b1f5e }),
        new THREE.MeshStandardMaterial({ color: 0x3b1f5e }),
        new THREE.MeshStandardMaterial({ color: 0x3b1f5e }),
        new THREE.MeshStandardMaterial({ color: 0x3b1f5e }),
        new THREE.MeshBasicMaterial({ map: signTex }),
        new THREE.MeshStandardMaterial({ color: 0x3b1f5e }),
      ]
    );
    signBoard.position.set(0, 2.02, 1.32);
    farmhouse.add(signBoard);

    // Rustic wooden fence posts beside farmhouse
    const postGeo = new THREE.CylinderGeometry(0.05, 0.06, 0.7, 6);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x7c5836 });
    for (let fx = -2.2; fx <= 2.2; fx += 0.73) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(fx, 0.35, 1.85);
      farmhouse.add(post);
    }

    scene.add(farmhouse);

    // 4. Lightweight Drifting Lavender Petals (85 points = near-zero GPU cost)
    const petalCount = 85;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(petalCount * 3);
    for (let i = 0; i < petalCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 24;
      pPos[i * 3 + 1] = Math.random() * 7 + 0.5;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 18;
    }
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xa78bfa,
      size: 0.13,
      transparent: true,
      opacity: 0.65,
    });
    const petals = new THREE.Points(pGeo, pMat);
    scene.add(petals);

    let mouseX = 0;
    let mouseY = 0;
    const onMouseMove = (e: MouseEvent) => {
      mouseX = (e.clientX / window.innerWidth - 0.5) * 1.4;
      mouseY = (e.clientY / window.innerHeight - 0.5) * 0.7;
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

      // Subtle breeze on lavender field (uniform group sway = 0 per-instance CPU cost!)
      bloomMesh.rotation.z = Math.sin(t * 1.3) * 0.012;
      bloomMesh.rotation.x = Math.cos(t * 0.9) * 0.008;

      // Gentle petal drift
      const arr = pGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < petalCount; i++) {
        let py = arr.getY(i) - 0.006;
        let px = arr.getX(i) + Math.sin(t + i) * 0.004;
        if (py < 0.2) py = 7.5;
        if (px > 12) px = -12;
        arr.setY(i, py);
        arr.setX(i, px);
      }
      arr.needsUpdate = true;

      camera.position.x += (0.5 + mouseX - camera.position.x) * 0.03;
      camera.position.y += (3.2 - mouseY - camera.position.y) * 0.03;
      camera.lookAt(-0.8, 1.3, -2.5);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("resize", onResize);
      signTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 -z-10 bg-gradient-to-b from-[#f5edff] via-[#e9dcff] to-[#d8c4ff]"
    />
  );
}
