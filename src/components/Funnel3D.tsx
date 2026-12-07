"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { formatINR } from "@/lib/utils";

interface Funnel3DProps {
  grossSales: number;
  returnSales: number;
  netSales: number;
  mpFees: number;
  netSettlement: number;
  netPnl: number;
}

function createWrappedSegmentTexture(
  label: string,
  priceText: string,
  subText: string,
  colorTop: string,
  colorBottom: string,
  horizScale: number
) {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 360;
  const ctx = canvas.getContext("2d")!;

  // Rich saturated gradient wall
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, colorTop);
  grad.addColorStop(1, colorBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle vertical specular sheen for 3D realism
  const sheen = ctx.createLinearGradient(0, 0, canvas.width, 0);
  sheen.addColorStop(0, "rgba(0,0,0,0.12)");
  sheen.addColorStop(0.5, "rgba(255,255,255,0.12)");
  sheen.addColorStop(1, "rgba(0,0,0,0.12)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Crisp top & bottom edge bands
  ctx.fillStyle = "rgba(255,255,255,0.32)";
  ctx.fillRect(0, 0, canvas.width, 8);
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.fillRect(0, canvas.height - 8, canvas.width, 8);

  // Compensate horizontal UV stretch based on cone radius so curved text looks natural
  const cx = canvas.width * 0.5;
  ctx.save();
  ctx.translate(cx, 0);
  ctx.scale(horizScale, 1);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(15, 23, 42, 0.72)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;

  ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
  ctx.font = "800 40px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(label.toUpperCase(), 0, 92);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 84px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(priceText, 0, 184);

  ctx.fillStyle = "rgba(243, 232, 255, 0.95)";
  ctx.font = "700 32px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(subText, 0, 272);

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function Funnel3D({
  grossSales,
  returnSales,
  netSales,
  mpFees,
  netSettlement,
  netPnl,
}: Funnel3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 320;
    const height = container.clientHeight || 290;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.3, 7.2);

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Balanced 3-point studio lighting (keeps colors rich, never washed out)
    scene.add(new THREE.AmbientLight(0xffffff, 1.05));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(4, 6, 6);
    scene.add(keyLight);
    const rimLeft = new THREE.PointLight(0xc4b5fd, 1.6, 18);
    rimLeft.position.set(-4, 2, 3);
    scene.add(rimLeft);

    const funnelGroup = new THREE.Group();
    scene.add(funnelGroup);

    const stages = [
      {
        label: "Gross Sales",
        price: formatINR(grossSales, 0),
        sub: "100% Top-line",
        topR: 2.35,
        botR: 1.9,
        h: 0.8,
        y: 1.4,
        c1: "#7c3aed",
        c2: "#4c1d95",
        hScale: 0.72,
      },
      {
        label: "Net Sales",
        price: formatINR(netSales, 0),
        sub: `Returns -${formatINR(Math.abs(returnSales), 0)}`,
        topR: 1.84,
        botR: 1.42,
        h: 0.8,
        y: 0.48,
        c1: "#6366f1",
        c2: "#3730a3",
        hScale: 0.9,
      },
      {
        label: "Net Settlement",
        price: formatINR(netSettlement, 0),
        sub: `MP Fees -${formatINR(Math.abs(mpFees), 0)}`,
        topR: 1.36,
        botR: 0.96,
        h: 0.8,
        y: -0.44,
        c1: "#3b82f6",
        c2: "#1d4ed8",
        hScale: 1.15,
      },
      {
        label: "Verified Net P&L",
        price: formatINR(netPnl, 0),
        sub: netPnl >= 0 ? "Net Profit" : "Net Loss",
        topR: 0.9,
        botR: 0.56,
        h: 0.8,
        y: -1.36,
        c1: netPnl >= 0 ? "#10b981" : "#f43f5e",
        c2: netPnl >= 0 ? "#065f46" : "#9f1239",
        hScale: 1.48,
      },
    ];

    const textures: THREE.CanvasTexture[] = [];
    const segmentMeshes: THREE.Mesh[] = [];

    for (const s of stages) {
      const tex = createWrappedSegmentTexture(
        s.label,
        s.price,
        s.sub,
        s.c1,
        s.c2,
        s.hScale
      );
      textures.push(tex);

      const geo = new THREE.CylinderGeometry(s.topR, s.botR, s.h, 64, 1, false);
      const wallMat = new THREE.MeshPhysicalMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.22,
        roughness: 0.28,
        metalness: 0.08,
        clearcoat: 0.65,
        clearcoatRoughness: 0.2,
      });
      const capMat = new THREE.MeshStandardMaterial({
        color: s.c1,
        roughness: 0.35,
      });

      const mesh = new THREE.Mesh(geo, [wallMat, capMat, capMat]);
      mesh.position.y = s.y;
      mesh.rotation.y = Math.PI;

      const ringGeo = new THREE.TorusGeometry(s.topR, 0.02, 12, 64);
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xe9d5ff,
        emissiveIntensity: 0.45,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = s.h / 2;
      mesh.add(ring);

      funnelGroup.add(mesh);
      segmentMeshes.push(mesh);
    }

    // Flowing Lavender Stardust Particles
    const particleCount = 38;
    const pGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.2;
      positions[i * 3] = Math.cos(angle) * r;
      positions[i * 3 + 1] = Math.random() * 4.2 - 2.1;
      positions[i * 3 + 2] = Math.sin(angle) * r + 0.5;
    }
    pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xc4b5fd,
      size: 0.07,
      transparent: true,
      opacity: 0.75,
    });
    scene.add(new THREE.Points(pGeo, pMat));

    let targetRotX = 0.1;
    let targetRotY = 0;

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      targetRotY = nx * 0.32;
      targetRotX = 0.1 + ny * 0.16;
    };
    const onPointerLeave = () => {
      targetRotX = 0.1;
      targetRotY = 0;
    };

    container.addEventListener("pointermove", onPointerMove);
    container.addEventListener("pointerleave", onPointerLeave);

    const observer = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 290;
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

      funnelGroup.rotation.x += (targetRotX - funnelGroup.rotation.x) * 0.07;
      funnelGroup.rotation.y += (targetRotY - funnelGroup.rotation.y) * 0.07;

      segmentMeshes.forEach((m, idx) => {
        m.rotation.y = Math.PI + Math.sin(t * 0.85 + idx * 0.55) * 0.12;
      });

      const posAttr = pGeo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < particleCount; i++) {
        let y = posAttr.getY(i) - 0.016;
        if (y < -2.1) y = 2.1;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      container.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerleave", onPointerLeave);
      textures.forEach((t) => t.dispose());
      renderer.dispose();
    };
  }, [grossSales, returnSales, netSales, mpFees, netSettlement, netPnl]);

  const sideBadges = [
    {
      label: "Gross Sales",
      val: formatINR(grossSales, 0),
      sub: "100% Top-line",
      dot: "bg-violet-600",
      pill: "bg-violet-100 text-violet-800",
    },
    {
      label: "Net Sales",
      val: formatINR(netSales, 0),
      sub: `Returns -${formatINR(Math.abs(returnSales), 0)}`,
      dot: "bg-indigo-500",
      pill: "bg-indigo-100 text-indigo-800",
    },
    {
      label: "Net Settlement",
      val: formatINR(netSettlement, 0),
      sub: `MP Fees -${formatINR(Math.abs(mpFees), 0)}`,
      dot: "bg-blue-500",
      pill: "bg-blue-100 text-blue-800",
    },
    {
      label: "Verified Net P&L",
      val: formatINR(netPnl, 0),
      sub: netPnl >= 0 ? "Profitable" : "Net Loss",
      dot: netPnl >= 0 ? "bg-emerald-500" : "bg-rose-500",
      pill:
        netPnl >= 0
          ? "bg-emerald-100 text-emerald-800"
          : "bg-rose-100 text-rose-800",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
      <div
        ref={mountRef}
        className="sm:col-span-7 h-72 w-full cursor-grab active:cursor-grabbing"
      />
      <div className="sm:col-span-5 space-y-2">
        {sideBadges.map((r) => (
          <div
            key={r.label}
            className="rounded-xl glass-subtle px-3 py-2 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <span className={`h-2 w-2 rounded-full shrink-0 ${r.dot}`} />
                <span className="truncate">{r.label}</span>
              </div>
              <div className="text-[10px] text-slate-500 truncate">{r.sub}</div>
            </div>
            <span
              className={`text-xs font-extrabold px-2 py-0.5 rounded-lg shrink-0 ${r.pill}`}
            >
              {r.val}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
