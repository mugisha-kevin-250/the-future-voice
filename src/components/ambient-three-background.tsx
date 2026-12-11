'use client';

import { useEffect, useRef } from 'react';

// @ts-ignore Three.js is a runtime dependency; this lightweight scene uses its public JS API.
import * as THREE from 'three';

type OrbitDot = {
  centerX: number;
  centerY: number;
  radiusX: number;
  radiusY: number;
  angle: number;
  speed: number;
  phase: number;
};

export function AmbientThreeBackground() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: any;
    let frameId = 0;
    let lastFrame = 0;
    let disposed = false;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        powerPreference: 'low-power',
        depth: false,
        stencil: false,
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-8, 8, 5, -5, 0.1, 40);
    camera.position.z = 20;

    const dotCount = window.innerWidth < 640 ? 36 : 63;
    const positions = new Float32Array(dotCount * 3);
    const colors = new Float32Array(dotCount * 3);
    const dots: OrbitDot[] = [];
    const palette = [
      new THREE.Color('#c9ff4a'),
      new THREE.Color('#9c8cff'),
      new THREE.Color('#78c9ff'),
    ];

    const ringCount = Math.ceil(dotCount / 9);
    for (let ring = 0; ring < ringCount; ring += 1) {
      const centerX = (Math.random() - 0.5) * 13;
      const centerY = (Math.random() - 0.5) * 7.5;
      const radiusX = 0.34 + Math.random() * 0.92;
      const radiusY = radiusX * (0.55 + Math.random() * 0.65);
      const count = Math.min(9, dotCount - dots.length);

      for (let index = 0; index < count; index += 1) {
        const color = palette[(ring + index) % palette.length];
        const offset = (index / count) * Math.PI * 2 + Math.random() * 0.28;
        dots.push({
          centerX,
          centerY,
          radiusX,
          radiusY,
          angle: offset,
          speed: (0.12 + Math.random() * 0.12) * (ring % 2 ? -1 : 1),
          phase: Math.random() * Math.PI * 2,
        });
        const colorIndex = (dots.length - 1) * 3;
        colors[colorIndex] = color.r;
        colors[colorIndex + 1] = color.g;
        colors[colorIndex + 2] = color.b;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 2.1,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const particles = new THREE.Points(geometry, material);
    scene.add(particles);

    const resize = () => {
      const width = Math.max(window.innerWidth, 320);
      const height = Math.max(window.innerHeight, 320);
      const aspect = width / height;
      const worldHeight = 10;
      camera.left = (-worldHeight * aspect) / 2;
      camera.right = (worldHeight * aspect) / 2;
      camera.top = worldHeight / 2;
      camera.bottom = -worldHeight / 2;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };

    const draw = (time: number) => {
      const positionAttribute = geometry.getAttribute('position');
      for (let index = 0; index < dots.length; index += 1) {
        const dot = dots[index];
        const angle = dot.angle + time * dot.speed;
        const offset = index * 3;
        positionAttribute.array[offset] = dot.centerX + Math.cos(angle) * dot.radiusX;
        positionAttribute.array[offset + 1] = dot.centerY + Math.sin(angle) * dot.radiusY;
        positionAttribute.array[offset + 2] = Math.sin(angle * 1.7 + dot.phase) * 0.12;
      }
      positionAttribute.needsUpdate = true;
      renderer.render(scene, camera);
    };

    const animate = (timestamp: number) => {
      if (disposed) return;
      if (document.hidden) {
        frameId = window.requestAnimationFrame(animate);
        return;
      }
      if (timestamp - lastFrame >= 32) {
        lastFrame = timestamp;
        draw(timestamp * 0.001);
      }
      frameId = window.requestAnimationFrame(animate);
    };

    resize();
    draw(0);
    if (!reducedMotion) frameId = window.requestAnimationFrame(animate);
    window.addEventListener('resize', resize, { passive: true });

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div id="ambient-three-background" ref={hostRef} aria-hidden="true" />;
}
