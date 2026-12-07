"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

export function ProfitSphere3D({
  healthScore,
  marginPct,
  deliveryPct,
  costCoveragePct,
}: {
  healthScore: number;
  marginPct: number;
  deliveryPct: number;
  costCoveragePct: number;
}) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 220;
    const height = container.clientHeight || 200;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0, 5.2);

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 1.4);
    scene.add(ambient);
    const point = new THREE.PointLight(0xa78bfa, 2.6, 15);
    point.position.set(3, 3, 4);
    scene.add(point);

    const group = new THREE.Group();
    scene.add(group);

    // Core Crystal (color reflects Store Health Score)
    const coreColor =
      healthScore >= 75 ? 0x10b981 : healthScore >= 50 ? 0x7c3aed : 0xf43f5e;
    const coreGeo = new THREE.IcosahedronGeometry(0.95, 1);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: coreColor,
      transparent: true,
      opacity: 0.85,
      roughness: 0.15,
      metalness: 0.2,
      clearcoat: 1,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    const coreEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(coreGeo),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 })
    );
    core.add(coreEdges);
    group.add(core);

    // 3 Gyroscope Orbital Rings (Margin, Delivery, Cost Coverage)
    const ringConfigs = [
      { r: 1.45, color: 0x7c3aed, tiltX: 0.9, tiltY: 0.3, speed: 0.55 },
      { r: 1.72, color: 0x10b981, tiltX: -0.7, tiltY: 0.8, speed: -0.42 },
      { r: 1.98, color: 0x6366f1, tiltX: 0.4, tiltY: -0.9, speed: 0.32 },
    ];

    const rings: { mesh: THREE.Mesh; speed: number }[] = [];
    for (const rc of ringConfigs) {
      const rGeo = new THREE.TorusGeometry(rc.r, 0.035, 16, 64);
      const rMat = new THREE.MeshStandardMaterial({
        color: rc.color,
        emissive: rc.color,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      });
      const ring = new THREE.Mesh(rGeo, rMat);
      ring.rotation.x = rc.tiltX;
      ring.rotation.y = rc.tiltY;
      group.add(ring);
      rings.push({ mesh: ring, speed: rc.speed });
    }

    let targetX = 0;
    let targetY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      targetY = (((e.clientX - rect.left) / rect.width) * 2 - 1) * 0.5;
      targetX = (((e.clientY - rect.top) / rect.height) * 2 - 1) * 0.4;
    };
    container.addEventListener("pointermove", onPointerMove);

    const observer = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 220;
      const h = container.clientHeight || 200;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    observer.observe(container);

    let frameId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      group.rotation.x += (targetX - group.rotation.x) * 0.06;
      group.rotation.y += (targetY - group.rotation.y) * 0.06;

      core.rotation.y = t * 0.45;
      core.rotation.x = Math.sin(t * 0.6) * 0.2;
      const pulse = 1 + Math.sin(t * 2) * 0.03;
      core.scale.set(pulse, pulse, pulse);

      rings.forEach((r) => {
        r.mesh.rotation.z += r.speed * 0.015;
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      container.removeEventListener("pointermove", onPointerMove);
      renderer.dispose();
    };
  }, [healthScore, marginPct, deliveryPct, costCoveragePct]);

  return (
    <div className="relative h-44 w-full">
      <div
        ref={mountRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        title="Move cursor to rotate 3D Store Health Core"
      />
      <div className="pointer-events-none absolute bottom-1 right-1 rounded-xl glass-panel px-2.5 py-1 text-center">
        <span className="text-lg font-extrabold text-slate-900">
          {healthScore}
        </span>
        <span className="text-[10px] font-bold text-slate-400"> / 100</span>
      </div>
    </div>
  );
}
