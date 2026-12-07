"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

export function LavenderScene3D() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xf3edff, 0.032);

    const camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 100);
    camera.position.set(0, 3.6, 12);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Soft natural lavender & warm sunlight
    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambient);

    const sunLight = new THREE.DirectionalLight(0xf5e9ff, 1.3);
    sunLight.position.set(6, 10, 8);
    scene.add(sunLight);

    const lilacLight = new THREE.PointLight(0xa78bfa, 2.2, 30);
    lilacLight.position.set(-6, 4, 4);
    scene.add(lilacLight);

    // Flowing 3D natural lavender hills mesh (optimized 36x26 for silky 60fps)
    const planeGeo = new THREE.PlaneGeometry(38, 28, 36, 26);
    planeGeo.rotateX(-Math.PI / 2.2);
    const posAttr = planeGeo.attributes.position as THREE.BufferAttribute;
    const baseY = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) {
      baseY[i] = posAttr.getY(i);
    }

    const planeMat = new THREE.MeshStandardMaterial({
      color: 0xc4b5fd,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.12,
      roughness: 0.68,
      metalness: 0.08,
      flatShading: false,
      side: THREE.DoubleSide,
    });
    const terrain = new THREE.Mesh(planeGeo, planeMat);
    terrain.position.y = -2.4;
    scene.add(terrain);

    // Soft wireframe overlay for subtle organic depth
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x8b5cf6,
      wireframe: true,
      transparent: true,
      opacity: 0.14,
    });
    const wireTerrain = new THREE.Mesh(planeGeo, wireMat);
    wireTerrain.position.y = -2.38;
    scene.add(wireTerrain);

    // Floating organic lavender petals / pollen orbs
    const particleCount = 160;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(particleCount * 3);
    const pSpeed = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 26;
      pPos[i * 3 + 1] = Math.random() * 11 - 2;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 16;
      pSpeed[i] = 0.25 + Math.random() * 0.55;
    }
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0x7c3aed,
      size: 0.14,
      transparent: true,
      opacity: 0.55,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    // Translucent floating lavender crystal spheres
    const orbs: THREE.Mesh[] = [];
    const orbGeo = new THREE.IcosahedronGeometry(0.65, 2);
    const orbMat = new THREE.MeshPhysicalMaterial({
      color: 0xd8b4fe,
      roughness: 0.15,
      metalness: 0.05,
      transparent: true,
      opacity: 0.45,
    });
    const orbCoords = [
      [-6.5, 2.5, -2],
      [6.8, 3.1, -3],
      [-3.5, 4.4, -5],
      [4.2, 1.4, 1.5],
    ];
    for (const [ox, oy, oz] of orbCoords) {
      const m = new THREE.Mesh(orbGeo, orbMat);
      m.position.set(ox, oy, oz);
      scene.add(m);
      orbs.push(m);
    }

    let mouseX = 0;
    let mouseY = 0;
    const onMouseMove = (e: MouseEvent) => {
      mouseX = (e.clientX / window.innerWidth - 0.5) * 1.6;
      mouseY = (e.clientY / window.innerHeight - 0.5) * 1.0;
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
      t += 0.012;

      // Gentle wind waves across lavender hills
      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const z = posAttr.getZ(i);
        const wave =
          Math.sin(x * 0.28 + t) * 0.65 +
          Math.cos(z * 0.34 + t * 0.8) * 0.55;
        posAttr.setY(i, baseY[i] + wave);
      }
      posAttr.needsUpdate = true;
      planeGeo.computeVertexNormals();

      // Drift lavender pollen upward gently
      const pArr = pGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < particleCount; i++) {
        let py = pArr.getY(i) + 0.006 * pSpeed[i];
        const px = pArr.getX(i) + Math.sin(t + i) * 0.003;
        if (py > 8.5) py = -2;
        pArr.setY(i, py);
        pArr.setX(i, px);
      }
      pArr.needsUpdate = true;

      orbs.forEach((orb, idx) => {
        orb.rotation.y += 0.005 + idx * 0.001;
        orb.rotation.x += 0.003;
        orb.position.y += Math.sin(t * 1.2 + idx) * 0.004;
      });

      camera.position.x += (mouseX - camera.position.x) * 0.03;
      camera.position.y += (3.6 - mouseY - camera.position.y) * 0.03;
      camera.lookAt(0, 0.5, 0);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 -z-10 bg-gradient-to-br from-[#faf7ff] via-[#ede4ff] to-[#dfd0ff]"
    />
  );
}
