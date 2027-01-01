import * as THREE from 'three';

const host = document.querySelector('#canvas-container');
if (host) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 0, 13);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !coarsePointer,
      powerPreference: 'low-power',
      stencil: false,
      depth: true,
    });
  } catch (error) {
    host.setAttribute('data-webgl-unavailable', 'true');
    const fallback = document.querySelector('#webgl-unsupported');
    if (fallback) fallback.style.display = 'none';
  }

  if (renderer) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarsePointer ? 1 : 1.5));
    renderer.setSize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(renderer.domElement);

    const world = new THREE.Group();
    scene.add(world);

    const gold = new THREE.MeshBasicMaterial({
      color: 0xffc66b,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const blue = new THREE.MeshBasicMaterial({
      color: 0x6f9fc9,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const orbitGroup = new THREE.Group();
    orbitGroup.rotation.set(0.72, 0.18, -0.24);
    world.add(orbitGroup);
    [3.7, 4.65, 5.6].forEach((radius, index) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, index === 1 ? 0.008 : 0.005, 5, 180),
        index === 1 ? gold : blue,
      );
      ring.scale.y = 0.48;
      ring.rotation.x = index * 0.14;
      orbitGroup.add(ring);
    });

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 24, 18),
      new THREE.MeshBasicMaterial({
        color: 0xffc66b,
        transparent: true,
        opacity: 0.045,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    core.position.set(3.8, 1.45, -1.8);
    world.add(core);

    const count = coarsePointer ? 90 : 170;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      const radius = 4 + Math.random() * 8;
      const angle = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 8;
      positions[i * 3 + 2] = -Math.random() * 7;
      sizes[i] = 0.6 + Math.random() * 1.8;
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const starMaterial = new THREE.PointsMaterial({
      color: 0xd6e7f8,
      size: coarsePointer ? 0.025 : 0.032,
      transparent: true,
      opacity: 0.5,
      sizeAttenuation: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const stars = new THREE.Points(starGeometry, starMaterial);
    world.add(stars);

    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
    const onPointerMove = (event) => {
      if (coarsePointer || reducedMotion.matches) return;
      pointer.targetX = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 0.35;
      pointer.targetY = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 0.22;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let width = host.clientWidth || window.innerWidth;
    let height = host.clientHeight || window.innerHeight;
    const resize = () => {
      width = host.clientWidth || window.innerWidth;
      height = host.clientHeight || window.innerHeight;
      camera.aspect = width / Math.max(1, height);
      camera.position.z = width < 600 ? 15 : 13;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    observer?.observe(host);
    window.addEventListener('resize', resize, { passive: true });
    resize();

    let frame = 0;
    let last = 0;
    let elapsed = 0;
    let active = !document.hidden;
    const render = (now) => {
      if (!active) return;
      frame = requestAnimationFrame(render);
      if (now - last < (coarsePointer ? 40 : 24)) return;
      const delta = Math.min((now - (last || now)) / 1000, 0.05);
      last = now;
      elapsed += delta;
      if (!reducedMotion.matches) {
        pointer.x += (pointer.targetX - pointer.x) * 0.035;
        pointer.y += (pointer.targetY - pointer.y) * 0.035;
        orbitGroup.rotation.z += delta * 0.012;
        stars.rotation.y += delta * 0.004;
        core.scale.setScalar(1 + Math.sin(elapsed * 0.7) * 0.025);
      }
      world.position.x = pointer.x;
      world.position.y = -pointer.y;
      renderer.render(scene, camera);
    };
    const start = () => {
      if (active && !document.hidden && !frame) frame = requestAnimationFrame(render);
    };
    const stop = () => {
      active = false;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
      else { active = true; last = 0; start(); }
    });
    reducedMotion.addEventListener?.('change', () => {
      if (reducedMotion.matches) {
        pointer.targetX = 0;
        pointer.targetY = 0;
        orbitGroup.rotation.z = 0;
      }
    });
    start();

    window.addEventListener('pagehide', () => {
      stop();
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      starGeometry.dispose();
      starMaterial.dispose();
      gold.dispose();
      blue.dispose();
      renderer.dispose();
    }, { once: true });
  }
}
