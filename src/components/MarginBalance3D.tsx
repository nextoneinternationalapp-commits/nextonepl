"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

export function MarginBalance3D({
  profit,
  rtoDrag,
}: {
  profit: number;
  rtoDrag: number;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const targetProfitRef = useRef(profit);
  const targetRtoRef = useRef(rtoDrag);

  useEffect(() => {
    targetProfitRef.current = profit;
    targetRtoRef.current = rtoDrag;
  }, [profit, rtoDrag]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 320;
    const height = container.clientHeight || 190;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 1.4, 5.2);
    camera.lookAt(0, 0.3, 0);

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 1.4));
    const dir = new THREE.DirectionalLight(0xffffff, 1.6);
    dir.position.set(3, 5, 4);
    scene.add(dir);

    // Base Pedestal
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.2, 0.12, 48),
      new THREE.MeshPhysicalMaterial({
        color: 0xede9fe,
        transparent: true,
        opacity: 0.75,
        roughness: 0.25,
      })
    );
    base.position.y = -0.6;
    scene.add(base);

    // Left Pillar: Net Profit
    const profitGeo = new THREE.BoxGeometry(0.9, 1, 0.9);
    const profitMat = new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.88,
      roughness: 0.18,
      clearcoat: 0.9,
    });
    const profitMesh = new THREE.Mesh(profitGeo, profitMat);
    profitMesh.position.x = -0.85;
    scene.add(profitMesh);

    // Right Pillar: RTO + Loss Drag
    const rtoGeo = new THREE.BoxGeometry(0.9, 1, 0.9);
    const rtoMat = new THREE.MeshPhysicalMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.82,
      roughness: 0.22,
      clearcoat: 0.8,
    });
    const rtoMesh = new THREE.Mesh(rtoGeo, rtoMat);
    rtoMesh.position.x = 0.85;
    scene.add(rtoMesh);

    const observer = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 190;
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

      const pVal = targetProfitRef.current;
      const rVal = targetRtoRef.current;

      const pScale = Math.max(0.2, Math.min(2.2, Math.abs(pVal) / 140));
      const rScale = Math.max(0.2, Math.min(2.2, Math.abs(rVal) / 60));

      profitMesh.scale.y += (pScale - profitMesh.scale.y) * 0.12;
      profitMesh.position.y = -0.54 + profitMesh.scale.y * 0.5;
      profitMat.color.setHex(pVal >= 0 ? 0x10b981 : 0xf43f5e);

      rtoMesh.scale.y += (rScale - rtoMesh.scale.y) * 0.12;
      rtoMesh.position.y = -0.54 + rtoMesh.scale.y * 0.5;

      profitMesh.rotation.y = Math.sin(t * 0.7) * 0.25;
      rtoMesh.rotation.y = -Math.sin(t * 0.7) * 0.25;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative h-48 w-full">
      <div ref={mountRef} className="h-full w-full" />
      <div className="pointer-events-none absolute bottom-1 inset-x-4 flex justify-between text-[11px] font-bold">
        <span className="text-emerald-700 bg-emerald-50/90 px-2 py-0.5 rounded-full">
          Net Profit Pillar
        </span>
        <span className="text-rose-700 bg-rose-50/90 px-2 py-0.5 rounded-full">
          RTO Drag Pillar
        </span>
      </div>
    </div>
  );
}
