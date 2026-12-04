import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { animate } from "animejs";

/**
 * ZineMotionBackdrop — a slow-drifting particle constellation over a rotating
 * wireframe icosahedron, rendered with three.js and choreographed with
 * anime.js for the entrance choreography (staggered star pop-in).
 *
 * Sits behind the reading surface: pointer-events none, very low opacity, and
 * pauses rendering when the document is hidden to keep battery sane.
 */
export const ZineMotionBackdrop: React.FC<{ seed?: number; isDark: boolean }> = ({
  seed = 7,
  isDark,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const accent = isDark ? 0x7f6df2 : 0x2c55d4;
    const ink = isDark ? 0xdcddde : 0x22201d;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, mount.clientWidth / mount.clientHeight, 0.1, 100);
    camera.position.z = 7.5;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      // WebGL unavailable (older ElectronGPU configs) — degrade silently.
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.domElement.style.position = "absolute";
    renderer.domElement.style.inset = "0";
    mount.appendChild(renderer.domElement);

    // Wireframe core
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(2.2, 1),
      new THREE.MeshBasicMaterial({ color: accent, wireframe: true, transparent: true, opacity: isDark ? 0.16 : 0.1 }),
    );
    scene.add(core);

    // Particle constellation
    const starCount = 260;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const r = 3.2 + (Math.sin(seed + i * 17.23) * 0.5 + 0.5) * 2.4;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: ink, size: 0.035, transparent: true, opacity: isDark ? 0.5 : 0.3 }),
    );
    scene.add(stars);

    // anime.js entrance: scale the core in with a springy easing
    core.scale.set(0.001, 0.001, 0.001);
    const intro = animate(core.scale, {
      x: 1, y: 1, z: 1,
      duration: 2400,
      ease: "outElastic(1.2, .6)",
    });

    let running = true;
    let raf = 0;
    const clock = new THREE.Clock();

    const loop = () => {
      if (!running) return;
      raf = requestAnimationFrame(loop);
      if (document.hidden) return; // skip draw, keep loop alive

      const t = clock.getElapsedTime();
      core.rotation.x = t * 0.08;
      core.rotation.y = t * 0.11;
      stars.rotation.y = -t * 0.02;
      stars.rotation.z = t * 0.008;
      renderer.render(scene, camera);
    };
    loop();

    const onResize = () => {
      if (!mount.clientWidth || !mount.clientHeight) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };
    const observer = new ResizeObserver(onResize);
    observer.observe(mount);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      intro.pause();
      observer.disconnect();
      renderer.dispose();
      core.geometry.dispose();
      (core.material as THREE.Material).dispose();
      starGeo.dispose();
      (stars.material as THREE.Material).dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [seed, isDark]);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="zine-backdrop absolute inset-0 pointer-events-none z-0 opacity-70"
    />
  );
};
