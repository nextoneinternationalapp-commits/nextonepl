"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

export function AmbientMesh3D() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = window.innerWidth;
    const height = window.innerHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.z = 10;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // 3 Subtle Floating Wireframe Lavender Crystals
    const shapes: THREE.LineSegments[] = [];
    const configs = [
      { pos: [-5.5, 2.8, -2], scale: 1.5, color: 0xc4b5fd },
      { pos: [5.8, -2.2, -3], scale: 1.8, color: 0xddd6fe },
      { pos: [0.8, 3.6, -4], scale: 1.2, color: 0xa78bfa },
    ];

    for (const c of configs) {
      const geo = new THREE.OctahedronGeometry(c.scale, 0);
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({
          color: c.color,
          transparent: true,
          opacity: 0.32,
        })
      );
      wire.position.set(c.pos[0], c.pos[1], c.pos[2]);
      scene.add(wire);
      shapes.push(wire);
    }

    // Soft Lavender Dust
    const count = 42;
    const pGeo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 18;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 11;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 6 - 2;
    }
    pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const points = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: 0x8b5cf6,
        size: 0.06,
        transparent: true,
        opacity: 0.28,
      })
    );
    scene.add(points);

    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    let frameId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      shapes.forEach((s, idx) => {
        s.rotation.x = t * 0.12 * (idx % 2 === 0 ? 1 : -1);
        s.rotation.y = t * 0.18;
        s.position.y += Math.sin(t * 0.6 + idx) * 0.002;
      });
      points.rotation.y = t * 0.025;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    />
  );
}
