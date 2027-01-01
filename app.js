(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const random = (min, max) => min + Math.random() * (max - min);
  const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const canvas = $('#sky');
  const ctx = canvas?.getContext('2d', { alpha: true, desynchronized: true });
  const scenes = [1, 2, 3, 4, 5].map((n) => $(`#scene${n}`)).filter(Boolean);
  const companion = $('#companion');
  const STORAGE_KEY = 'wishing-sky-2027-wishes-v1';
  const ARCHIVE_PASSCODE = '20272027';
  const MAX_WISH = 220;
  const wishes = [
    'May I find the courage to begin the thing I have been dreaming about.',
    'I wish for more quiet mornings, good conversations, and time with my family.',
    'May the people I love feel safe, healthy, and hopeful this year.',
    'I hope to grow through every challenge and celebrate the small wins.',
    'May kindness find its way into the places that need it most.',
  ];

  let reducedMotion = prefersReduced;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let frameId = 0;
  let lastFrame = 0;
  let elapsed = 0;
  let measuredFrames = 0;
  let measuredSeconds = 0;
  let slowWindows = 0;
  let fastWindows = 0;
  let quality = 'high';
  let sceneIndex = 0;
  let finaleTime = -1;
  let wishFlight = null;
  let submitted = false;
  let recentSubmission = '';
  let recentSubmissionAt = 0;
  let pointer = { x: -1000, y: -1000, active: false, down: false };
  let targetParallax = { x: 0, y: 0 };
  let parallax = { x: 0, y: 0 };
  let isSoundEnabled = false;

  const particles = [];
  const particlePool = [];
  const shells = [];
  const delayedBursts = [];
  const lanterns = [];
  const stars = [];
  const constellationEdges = [];
  const shootingStars = [];
  const lanternSprites = new Map();
  let lastManualFireworkAt = 0;
  let lastCompanionReactionAt = 0;
  const sceneFireworkTimes = [0.65, 1.55, 2.55, 3.55, 4.55, 5.45, 6.35, 7.25, 8.15, 9.05, 10.0, 10.9, 11.8];
  let nextSceneFirework = 0;

  const qualityLimits = {
    eco: Object.freeze({ stars: 72, dust: 24, maxParticles: 160, burst: 28, lanterns: 12 }),
    balanced: Object.freeze({ stars: 124, dust: 50, maxParticles: 340, burst: 48, lanterns: 20 }),
    high: Object.freeze({ stars: 180, dust: 76, maxParticles: 560, burst: 72, lanterns: 32 }),
  };

  const getTier = () => {
    const memory = navigator.deviceMemory || 4;
    const cores = navigator.hardwareConcurrency || 4;
    if (reducedMotion || coarsePointer || memory <= 2 || cores <= 2) return 'eco';
    if (memory >= 8 && cores >= 8) return 'high';
    return 'balanced';
  };
  quality = getTier();

  const limits = () => qualityLimits[quality];

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width || window.innerWidth);
    height = Math.max(1, rect.height || window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, coarsePointer ? 1.25 : 1.65);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    createStars();
  }

  function createStars() {
    const count = limits().stars;
    stars.length = 0;
    for (let i = 0; i < count; i += 1) {
      stars.push({ x: Math.random() * width, y: Math.random() * height, size: random(0.35, 1.35), phase: random(0, Math.PI * 2), speed: random(0.3, 1.1), depth: random(0.12, 0.85), hue: Math.random() < 0.18 ? 39 : 210 });
    }
    constellationEdges.length = 0;
    const constellationCount = Math.min(quality === 'eco' ? 4 : 9, Math.floor(stars.length / 4));
    for (let group = 0; group < constellationCount; group += 1) {
      const anchor = stars[(group * 17 + 3) % stars.length];
      const nearby = stars.map((star, index) => ({ star, index, distance: Math.hypot(star.x - anchor.x, star.y - anchor.y) }))
        .filter((item) => item.distance > 8 && item.distance < Math.min(width, height) * 0.34)
        .sort((a, b) => a.distance - b.distance).slice(0, 3);
      let previous = anchor;
      nearby.forEach(({ star }) => { constellationEdges.push({ from: previous, to: star, phase: random(0, Math.PI * 2) }); previous = star; });
      if (nearby.length > 1) constellationEdges.push({ from: nearby[nearby.length - 1].star, to: anchor, phase: random(0, Math.PI * 2) });
    }
    const dustCount = limits().dust;
    while (particles.length < dustCount) {
      const p = takeParticle();
      p.type = 'dust'; p.x = Math.random() * width; p.y = Math.random() * height;
      p.vx = random(-5, 5); p.vy = random(-10, -1); p.ax = 0; p.ay = -0.5;
      p.mass = random(0.65, 1.5); p.radius = random(0.6, 1.7); p.opacity = random(0.08, 0.34); p.life = random(8, 18); p.age = random(0, 8);
      p.drag = 0.993; p.rotation = 0; p.spin = 0; p.color = '255, 203, 112'; p.glow = false;
      particles.push(p);
    }
    while (particles.filter((p) => p.type === 'dust').length > dustCount) {
      const index = particles.findIndex((p) => p.type === 'dust');
      if (index < 0) break;
      recycleParticle(index);
    }
  }

  function takeParticle() { return particlePool.pop() || {}; }
  function recycleParticle(index) {
    const removed = particles[index];
    const last = particles.pop();
    if (index < particles.length) particles[index] = last;
    if (removed && particlePool.length < 700) particlePool.push(removed);
  }

  function emitParticle(x, y, options = {}) {
    if (particles.length >= limits().maxParticles) return;
    const p = takeParticle();
    const angle = options.angle ?? random(0, Math.PI * 2);
    const speed = options.speed ?? random(20, 90);
    p.type = options.type || 'spark'; p.x = x; p.y = y;
    p.vx = options.vx ?? Math.cos(angle) * speed; p.vy = options.vy ?? Math.sin(angle) * speed;
    p.ax = options.ax ?? 0; p.ay = options.ay ?? (options.type === 'ember' ? 42 : 14); p.mass = options.mass ?? random(0.55, 1.45);
    p.radius = options.radius ?? random(0.7, 2.2); p.opacity = options.opacity ?? 0.92;
    p.life = options.life ?? random(0.45, 1.25); p.age = 0; p.drag = options.drag ?? 0.985;
    p.rotation = options.rotation ?? angle; p.spin = options.spin ?? random(-2, 2);
    p.color = options.color || '255, 195, 91'; p.glow = options.glow ?? false; p.shape = options.shape || 'dot';
    particles.push(p);
    return p;
  }

  function spawnAmbientLantern(x = random(width * 0.18, width * 0.86), y = height + random(12, 80), size = random(5, 10)) {
    const cap = limits().lanterns;
    if (lanterns.length >= cap) lanterns.shift();
    lanterns.push({ x, y, startY: y, size, vx: random(-5, 5), vy: random(-16, -7), sway: random(0, 6.28), age: 0, life: random(26, 48), opacity: random(0.3, 0.68), focal: false });
  }

  function drawLantern(x, y, size, opacity = 1, focal = false) {
    const bucket = Math.max(6, Math.round(size / 2) * 2);
    const key = `${bucket}:${focal ? 1 : 0}`;
    let sprite = lanternSprites.get(key);
    if (!sprite) {
      const glow = focal ? Math.max(24, bucket * 1.15) : Math.max(7, bucket * 0.9);
      const extent = Math.ceil(glow + bucket * 1.1 + 2);
      const canvasSprite = document.createElement('canvas');
      canvasSprite.width = extent * 2; canvasSprite.height = extent * 2;
      const paint = canvasSprite.getContext('2d');
      if (!paint) return;
      paint.translate(extent, extent);
      paint.globalCompositeOperation = 'lighter';
      const halo = paint.createRadialGradient(0, 0, 0, 0, 0, glow);
      halo.addColorStop(0, 'rgba(255, 198, 107, .27)'); halo.addColorStop(1, 'rgba(255, 174, 70, 0)');
      paint.fillStyle = halo; paint.beginPath(); paint.arc(0, 0, glow, 0, Math.PI * 2); paint.fill();
      paint.globalCompositeOperation = 'source-over';
      const w = bucket * 0.85; const h = bucket * 1.12;
      paint.beginPath(); paint.moveTo(-w * 0.54, -h * 0.56); paint.quadraticCurveTo(0, -h * 0.72, w * 0.54, -h * 0.56);
      paint.lineTo(w * 0.42, h * 0.48); paint.quadraticCurveTo(0, h * 0.65, -w * 0.42, h * 0.48); paint.closePath();
      const silk = paint.createLinearGradient(-w * 0.5, 0, w * 0.5, 0);
      silk.addColorStop(0, 'rgba(255, 157, 54, .68)'); silk.addColorStop(0.34, 'rgba(255, 236, 177, .96)'); silk.addColorStop(0.68, 'rgba(255, 188, 78, .88)'); silk.addColorStop(1, 'rgba(190, 104, 34, .64)');
      paint.fillStyle = silk; paint.fill(); paint.strokeStyle = 'rgba(255, 235, 186, .72)'; paint.lineWidth = 0.8; paint.stroke();
      paint.beginPath(); paint.moveTo(-w * 0.48, -h * 0.42); paint.lineTo(-w * 0.38, h * 0.43); paint.moveTo(0, -h * 0.55); paint.lineTo(0, h * 0.52); paint.moveTo(w * 0.48, -h * 0.42); paint.lineTo(w * 0.38, h * 0.43); paint.strokeStyle = 'rgba(255, 244, 211, .24)'; paint.lineWidth = Math.max(0.45, bucket * 0.025); paint.stroke();
      const flame = paint.createRadialGradient(0, h * 0.18, 0, 0, h * 0.18, h * 0.34); flame.addColorStop(0, 'rgba(255, 255, 226, .95)'); flame.addColorStop(0.28, 'rgba(255, 220, 132, .55)'); flame.addColorStop(1, 'rgba(255, 170, 65, 0)');
      paint.fillStyle = flame; paint.beginPath(); paint.ellipse(0, h * 0.18, w * 0.27, h * 0.3, 0, 0, Math.PI * 2); paint.fill();
      paint.beginPath(); paint.moveTo(-w * 0.36, h * 0.48); paint.lineTo(0, h * 0.72); paint.lineTo(w * 0.36, h * 0.48);
      paint.strokeStyle = 'rgba(255, 211, 137, .58)'; paint.stroke();
      paint.beginPath(); paint.ellipse(0, h * 0.34, w * 0.15, h * 0.1, 0, 0, Math.PI * 2);
      paint.fillStyle = 'rgba(255, 245, 202, .86)'; paint.fill();
      sprite = { canvas: canvasSprite, extent };
      lanternSprites.set(key, sprite);
    }
    ctx.save(); ctx.globalAlpha = opacity; ctx.drawImage(sprite.canvas, x - sprite.extent, y - sprite.extent); ctx.restore();
  }

  function drawParticle(p) {
    const fadeIn = Math.min(1, p.age / 0.12);
    const fadeOut = clamp((p.life - p.age) / Math.min(0.5, p.life * 0.4), 0, 1);
    const alpha = p.opacity * fadeIn * fadeOut;
    if (alpha <= 0.008) return;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = `rgba(${p.color}, ${alpha})`;
    ctx.strokeStyle = `rgba(${p.color}, ${alpha})`;
    if (p.glow && quality !== 'eco') {
      ctx.shadowBlur = Math.min(5, p.radius * 2.2);
      ctx.shadowColor = `rgba(${p.color}, ${alpha})`;
    }
    if (p.type === 'ember' || p.shape === 'streak') {
      ctx.lineWidth = Math.max(0.5, p.radius * 0.68);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); ctx.stroke();
    } else if (p.shape === 'star') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rotation);
      const r = p.radius * 2.2;
      ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
      ctx.restore();
    } else if (p.shape === 'diamond') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rotation); ctx.fillRect(-p.radius, -p.radius, p.radius * 2, p.radius * 2); ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
  }

  function drawSky(now) {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    const haze = ctx.createRadialGradient(width * 0.5 + parallax.x * 0.22, height * 0.58 + parallax.y * 0.22, 0, width * 0.5, height * 0.7, Math.max(width, height) * 0.72);
    haze.addColorStop(0, sceneIndex >= 2 ? 'rgba(92, 58, 34, .09)' : 'rgba(30, 63, 96, .12)');
    haze.addColorStop(1, 'rgba(3, 9, 20, 0)');
    ctx.fillStyle = haze; ctx.fillRect(0, 0, width, height);

    for (const star of stars) {
      const pulse = reducedMotion ? 0.62 : 0.52 + Math.sin(now * star.speed + star.phase) * 0.24;
      const sx = star.x + parallax.x * star.depth;
      const sy = star.y + parallax.y * star.depth;
      ctx.globalAlpha = pulse;
      ctx.fillStyle = star.hue === 39 ? '#ffd995' : '#c6d8ed';
      ctx.beginPath(); ctx.arc(sx, sy, star.size, 0, Math.PI * 2); ctx.fill();
      if (star.size > 1.15 && pulse > 0.68) {
        ctx.strokeStyle = `rgba(255, 224, 160, ${pulse * 0.35})`; ctx.lineWidth = 0.45;
        ctx.beginPath(); ctx.moveTo(sx - 3, sy); ctx.lineTo(sx + 3, sy); ctx.moveTo(sx, sy - 3); ctx.lineTo(sx, sy + 3); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    if (!reducedMotion && quality !== 'eco') {
      ctx.save(); ctx.lineWidth = 0.7;
      for (const edge of constellationEdges) {
        const pulse = 0.045 + (Math.sin(now * 0.42 + edge.phase) + 1) * 0.035;
        ctx.strokeStyle = `rgba(174, 205, 238, ${pulse})`;
        ctx.beginPath(); ctx.moveTo(edge.from.x + parallax.x * edge.from.depth, edge.from.y + parallax.y * edge.from.depth);
        ctx.lineTo(edge.to.x + parallax.x * edge.to.depth, edge.to.y + parallax.y * edge.to.depth); ctx.stroke();
      }
      ctx.restore();
    }

    for (let i = shootingStars.length - 1; i >= 0; i -= 1) {
      const s = shootingStars[i];
      s.age += frameDelta;
      s.x += s.vx * frameDelta; s.y += s.vy * frameDelta;
      const fade = clamp(1 - s.age / s.life, 0, 1);
      const length = s.length * fade;
      const gradient = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 0.07, s.y - s.vy * 0.07);
      gradient.addColorStop(0, `rgba(255, 230, 172, ${fade})`);
      gradient.addColorStop(1, 'rgba(255, 195, 95, 0)');
      ctx.strokeStyle = gradient; ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - length, s.y - length * 0.52); ctx.stroke();
      if (s.age >= s.life) shootingStars.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      if (p.type !== 'dust') {
        p.age += frameDelta;
        if (p.age >= p.life) { recycleParticle(i); continue; }
        p.vx = (p.vx + p.ax / p.mass * frameDelta) * p.drag;
        p.vy = (p.vy + p.ay / p.mass * frameDelta) * p.drag;
        p.x += p.vx * frameDelta; p.y += p.vy * frameDelta;
        p.rotation += p.spin * frameDelta;
      } else {
        if (reducedMotion) { drawParticle(p); continue; }
        p.age += frameDelta;
        let repulsionX = 0;
        let repulsionY = 0;
        if (pointer.active && !coarsePointer) {
          const dx = p.x - pointer.x; const dy = p.y - pointer.y; const distance = Math.hypot(dx, dy);
          if (distance > 0 && distance < 76) { const force = (1 - distance / 76) * 34 / p.mass; repulsionX = dx / distance * force; repulsionY = dy / distance * force; }
        }
        p.vx += (Math.sin(now * 0.22 + p.y) * 1.2 + repulsionX) * frameDelta;
        p.vy += (-0.5 + repulsionY) * frameDelta;
        p.x += p.vx * frameDelta; p.y += p.vy * frameDelta;
        if (p.x < -8) p.x = width + 8; if (p.x > width + 8) p.x = -8;
        if (p.y < -8) { p.y = height + 8; p.x = Math.random() * width; }
      }
      drawParticle(p);
    }

    for (let i = lanterns.length - 1; i >= 0; i -= 1) {
      const lantern = lanterns[i]; lantern.age += frameDelta;
      if (!reducedMotion) {
        lantern.x += (lantern.vx + Math.sin(now * 0.42 + lantern.sway) * 3.5) * frameDelta;
        lantern.y += lantern.vy * frameDelta;
      }
      const alpha = lantern.opacity * clamp((lantern.life - lantern.age) / 8, 0, 1);
      drawLantern(lantern.x + parallax.x * 0.35, lantern.y + parallax.y * 0.3, lantern.size, alpha, lantern.focal);
      if (lantern.age > lantern.life || lantern.y < -40) lanterns.splice(i, 1);
    }

    drawShells(now);
    drawWishFlight(now);
    if (!reducedMotion && sceneIndex === 0 && Math.random() < frameDelta * 0.055 && shootingStars.length < 2) {
      shootingStars.push({ x: random(width * 0.25, width * 1.05), y: random(height * 0.04, height * 0.44), vx: random(-470, -290), vy: random(120, 205), life: random(0.75, 1.35), age: 0, length: random(45, 115) });
    }
  }

  let frameDelta = 1 / 60;
  function updateShells() {
    for (let i = shells.length - 1; i >= 0; i -= 1) {
      const shell = shells[i]; shell.age += frameDelta;
      shell.x += shell.vx * frameDelta; shell.y += shell.vy * frameDelta;
      shell.vy += 38 * frameDelta;
      shell.trailAge -= frameDelta;
      if (shell.trailAge <= 0) {
        shell.trailAge = 0.028;
        emitParticle(shell.x, shell.y, { type: 'spark', vx: random(-12, 12), vy: random(42, 96), color: shell.color, radius: random(0.85, 1.85), life: random(0.24, 0.52), drag: 0.978, opacity: 0.9, shape: 'streak', glow: true });
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const headGlow = ctx.createRadialGradient(shell.x, shell.y, 0, shell.x, shell.y, 8);
      headGlow.addColorStop(0, 'rgba(255, 250, 226, .98)');
      headGlow.addColorStop(0.24, `rgba(${shell.color}, .72)`);
      headGlow.addColorStop(1, `rgba(${shell.color}, 0)`);
      ctx.fillStyle = headGlow; ctx.beginPath(); ctx.arc(shell.x, shell.y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff8df'; ctx.beginPath(); ctx.arc(shell.x, shell.y, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (shell.y <= shell.targetY || shell.age > shell.maxLife) {
        burst(shell.x, shell.y, shell.kind, shell.color);
        shells.splice(i, 1);
      }
    }
  }

  function drawShells() { updateShells(); }

  function burst(x, y, kind = 'peony', color = '255, 202, 119') {
    const count = Math.min(Math.round(limits().burst * (kind === 'finale' ? 1.72 : kind === 'willow' ? 1.48 : 1.32)), limits().maxParticles - particles.length);
    if (count <= 0) return;
    const palette = kind === 'blue' ? ['112, 190, 255', '183, 220, 255', '232, 245, 255', '255, 255, 255'] : kind === 'silver' ? ['190, 211, 255', '226, 235, 255', '255, 255, 255', '255, 219, 143'] : kind === 'willow' ? ['255, 207, 121', '255, 229, 174', '255, 246, 216'] : [color, '255, 228, 176', '255, 243, 220', '255, 255, 239'];
    const rings = kind === 'ring';
    const chrysanthemum = kind === 'finale';
    const phase = random(0, Math.PI * 2);
    for (let i = 0; i < count; i += 1) {
      const angle = (rings || chrysanthemum) ? phase + (i / count) * Math.PI * 2 : random(0, Math.PI * 2);
      const speed = rings ? random(94, 122) : chrysanthemum ? random(74, 194) : random(kind === 'willow' ? 72 : 48, kind === 'willow' ? 185 : 156);
      const shade = palette[(Math.random() * palette.length) | 0];
      emitParticle(x, y, {
        type: kind === 'willow' ? 'ember' : 'spark', angle, speed,
        ay: kind === 'willow' ? 76 : random(34, 58), drag: kind === 'willow' ? 0.994 : 0.989,
        radius: random(1.05, kind === 'crackle' ? 3.1 : chrysanthemum ? 3.05 : 2.65), color: shade,
        life: random(kind === 'willow' ? 2.15 : chrysanthemum ? 1.35 : 1.0, kind === 'willow' ? 3.8 : chrysanthemum ? 2.55 : 2.05),
        opacity: random(0.72, 1), shape: Math.random() < (chrysanthemum ? 0.34 : 0.2) ? 'star' : 'dot', spin: random(-2.5, 2.5), glow: true,
      });
    }
    flash(x, y, kind === 'finale' ? 60 : 34);
    audio.explosion(kind === 'crackle');
    if (kind !== 'crackle') {
      if (delayedBursts.length < 72) delayedBursts.push({ x: x + random(-25, 25), y: y + random(-22, 22), due: elapsed + 0.24, color: palette[0], kind: 'crackle' });
      if ((kind === 'finale' || kind === 'willow') && delayedBursts.length < 72) delayedBursts.push({ x: x + random(-36, 36), y: y - 26, due: elapsed + 0.53, color: palette[1], kind: 'peony' });
      if (kind === 'finale' && delayedBursts.length < 72) delayedBursts.push({ x: x + random(-58, 58), y: y + random(-42, 42), due: elapsed + 0.82, color: palette[2], kind: 'willow' });
      delayedBursts.sort((a, b) => a.due - b.due);
    }
  }

  function flash(x, y, radius) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(255, 229, 177, .42)'); gradient.addColorStop(1, 'rgba(255, 188, 83, 0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gradient;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
  }

  function launchFirework(kind = 'peony', targetX = random(width * 0.14, width * 0.86), targetY = random(height * 0.16, height * 0.47)) {
    if (shells.length >= 14) return;
    const color = kind === 'blue' ? '183, 220, 255' : kind === 'silver' ? '232, 239, 255' : kind === 'willow' ? '255, 207, 121' : '255, 198, 107';
    const startX = clamp(targetX + random(-width * 0.2, width * 0.2), 24, width - 24);
    const startY = height + 12;
    const distance = startY - targetY;
    const duration = clamp(distance / random(320, 390), 0.95, 1.8);
    shells.push({ x: startX, y: startY, vx: (targetX - startX) / duration, vy: -distance / duration - 19 * duration, targetY, age: 0, maxLife: duration + 0.55, trailAge: 0, kind, color });
    audio.launch();
  }

  function drawWishFlight(now) {
    if (!wishFlight) return;
    const f = wishFlight; f.age += frameDelta;
    const t = clamp(f.age / f.duration, 0, 1);
    const one = 1 - t;
    const x = one * one * f.startX + 2 * one * t * f.controlX + t * t * f.endX;
    const y = one * one * f.startY + 2 * one * t * f.controlY + t * t * f.endY;
    const travelX = (2 * one * (f.controlX - f.startX) + 2 * t * (f.endX - f.controlX)) / f.duration;
    const travelY = (2 * one * (f.controlY - f.startY) + 2 * t * (f.endY - f.controlY)) / f.duration;
    if (Math.random() < 0.88) {
      emitParticle(x + random(-3, 3), y + random(8, 18), { type: 'spark', vx: travelX * 0.09 + random(-24, 24), vy: travelY * 0.08 + random(30, 112), radius: random(0.8, 2.4), life: random(0.45, 1.1), color: '255, 194, 87', opacity: 0.95, glow: true, shape: Math.random() < 0.25 ? 'star' : 'dot' });
    }
    const climbEase = 1 - Math.pow(1 - t, 3);
    const growth = 0.72 + climbEase * 1.55;
    drawLantern(x, y, f.size * growth * (0.985 + Math.sin(now * 2.2) * 0.02), 1, true);
    if (f.text && t < 0.7) {
      ctx.save(); ctx.font = '500 13px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(255, 235, 194, ${Math.min(0.8, (1 - t) * 1.4)})`;
      const text = f.text.length > 70 ? `${f.text.slice(0, 67)}…` : f.text;
      ctx.fillText(text, x, y + 42, Math.min(width * 0.72, 430)); ctx.restore();
    }
    if (t >= 1) {
      spawnAmbientLantern(x, y, f.size * 2.02);
      spawnAmbientLantern(x - random(28, 54), y + random(8, 20), f.size * 0.42);
      spawnAmbientLantern(x + random(28, 54), y + random(8, 20), f.size * 0.38);
      burst(x, y, 'ring', '255, 215, 140');
      wishFlight = null;
    }
  }

  function updateFinale(dt) {
    let dueIndex = delayedBursts.findIndex((item) => item.due <= elapsed);
    while (dueIndex !== -1) {
      const next = delayedBursts.splice(dueIndex, 1)[0];
      burst(next.x, next.y, next.kind, next.color);
      dueIndex = delayedBursts.findIndex((item) => item.due <= elapsed);
    }
    if (sceneIndex === 4) {
      if (reducedMotion) return;
      if (finaleTime < 0) { finaleTime = 0; nextSceneFirework = 0; }
      finaleTime += dt;
      while (nextSceneFirework < sceneFireworkTimes.length && finaleTime >= sceneFireworkTimes[nextSceneFirework]) {
        const index = nextSceneFirework;
        const kinds = ['peony', 'willow', 'blue', 'silver', 'ring', 'willow', 'peony', 'finale', 'finale'];
        launchFirework(kinds[index], random(width * 0.17, width * 0.84), random(height * (index > 5 ? 0.12 : 0.18), height * 0.46));
        if (index > 3 && Math.random() > 0.24) launchFirework(index % 2 ? 'silver' : 'blue', random(width * 0.12, width * 0.88), random(height * 0.16, height * 0.52));
        if (index > 6 && Math.random() > 0.62) launchFirework('ring', random(width * 0.18, width * 0.82), random(height * 0.14, height * 0.42));
        nextSceneFirework += 1;
      }
      if (finaleTime > 13 && nextSceneFirework >= sceneFireworkTimes.length && Math.random() < dt * 0.55) {
        launchFirework(Math.random() > 0.5 ? 'willow' : 'peony');
      }
    } else {
      finaleTime = -1; nextSceneFirework = 0;
    }
  }

  function animate(now) {
    if (document.hidden) { frameId = 0; return; }
    if (reducedMotion && lastFrame && now - lastFrame < 32) { frameId = requestAnimationFrame(animate); return; }
    frameDelta = lastFrame ? clamp((now - lastFrame) / 1000, 0, 0.05) : 1 / 60;
    lastFrame = now; elapsed += frameDelta;
    measuredFrames += 1; measuredSeconds += frameDelta;
    if (measuredSeconds >= 2) {
      const fps = measuredFrames / measuredSeconds;
      measuredFrames = 0; measuredSeconds = 0;
      slowWindows = fps < 42 ? slowWindows + 1 : 0;
      fastWindows = fps > 56 ? fastWindows + 1 : 0;
      if (slowWindows >= 2 && quality === 'high') { quality = 'balanced'; createStars(); slowWindows = 0; }
      else if (slowWindows >= 2 && quality === 'balanced') { quality = 'eco'; createStars(); slowWindows = 0; }
      else if (fastWindows >= 4 && quality === 'eco' && getTier() !== 'eco') { quality = 'balanced'; createStars(); fastWindows = 0; }
      else if (fastWindows >= 4 && quality === 'balanced' && getTier() === 'high') { quality = 'high'; createStars(); fastWindows = 0; }
    }
    if (!reducedMotion && !coarsePointer) {
      parallax.x += (targetParallax.x - parallax.x) * Math.min(1, frameDelta * 2.5);
      parallax.y += (targetParallax.y - parallax.y) * Math.min(1, frameDelta * 2.5);
    } else { parallax.x *= 0.96; parallax.y *= 0.96; }
    updateFinale(frameDelta);
    drawSky(now / 1000);
    frameId = requestAnimationFrame(animate);
  }

  if (canvas && ctx) {
    resizeCanvas();
    frameId = requestAnimationFrame(animate);
    window.addEventListener('resize', resizeCanvas, { passive: true });
    window.addEventListener('orientationchange', resizeCanvas, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && frameId) { cancelAnimationFrame(frameId); frameId = 0; lastFrame = 0; }
      else if (!document.hidden && !frameId) frameId = requestAnimationFrame(animate);
      if (document.hidden) audio.suspend(); else audio.resume();
    });
    const onMove = (event) => {
      pointer.x = event.clientX; pointer.y = event.clientY; pointer.active = true;
      if (!coarsePointer && !reducedMotion) {
        targetParallax.x = (event.clientX / Math.max(1, width) - 0.5) * 18;
        targetParallax.y = (event.clientY / Math.max(1, height) - 0.5) * 14;
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', () => { pointer.active = false; targetParallax.x = 0; targetParallax.y = 0; }, { passive: true });
    window.addEventListener('pointerdown', (event) => { pointer.down = true; pointer.x = event.clientX; pointer.y = event.clientY; }, { passive: true });
    window.addEventListener('pointerup', () => { pointer.down = false; }, { passive: true });
    window.addEventListener('click', (event) => {
      if (event.target.closest('button, a, input, textarea, select, dialog')) return;
      if (event.target.closest('.scene-content, .site-header, .archive-open, .archive-dialog')) return;
      const x = event.clientX; const y = event.clientY;
      for (let i = 0; i < 9; i += 1) emitParticle(x, y, { type: 'spark', angle: (i / 9) * Math.PI * 2, speed: random(18, 76), radius: random(0.8, 2.1), life: random(0.35, 0.72), color: '255, 224, 160', shape: 'star' });
      audio.chime();
    }, { passive: true });
  }

  function setScene(index) {
    if (sceneIndex === index) return;
    sceneIndex = index;
    audio.setScene(index);
    if (index === 1) audio.chime();
    if (index === 4) { finaleTime = 0; nextSceneFirework = 0; }
    else { finaleTime = -1; nextSceneFirework = 0; }
    document.documentElement.dataset.scene = String(index + 1);
    $$('.story-nav a').forEach((link, linkIndex) => {
      if (linkIndex === index) link.setAttribute('aria-current', 'step');
      else link.removeAttribute('aria-current');
    });
    if (index === 1) {
      companion?.classList.add('is-waving');
      window.setTimeout(() => companion?.classList.remove('is-waving'), 3600);
    }
    if (index < 3) companion?.classList.remove('is-looking-up');
  }

  if ('IntersectionObserver' in window && scenes.length) {
    const sceneObserver = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setScene(Math.max(0, scenes.indexOf(visible.target)));
    }, { threshold: [0.25, 0.45, 0.65, 0.82] });
    scenes.forEach((scene) => sceneObserver.observe(scene));
  } else {
    window.addEventListener('scroll', () => {
      const center = window.innerHeight * 0.5;
      let best = 0; let distance = Infinity;
      scenes.forEach((scene, index) => { const rect = scene.getBoundingClientRect(); const d = Math.abs((rect.top + rect.height / 2) - center); if (d < distance) { distance = d; best = index; } });
      setScene(best);
    }, { passive: true });
  }

  const audio = (() => {
    let audioContext = null;
    let master = null;
    let musicBus = null;
    let fxBus = null;
    let padOscillators = [];
    let padGain = null;
    let noiseBuffer = null;
    let windSource = null;
    let windGain = null;
    let fxEcho = null;
    let echoFeedback = null;
    let echoGain = null;
    let lastEffectAt = 0;
    let lastRecordedBurstAt = 0;
    let mozartAudio = null;
    let recordedFireworkAudio = null;
    const mozartRecordingUrl = 'https://upload.wikimedia.org/wikipedia/commons/5/55/File-PDP-CH_-_Artur_Schnabel_with_the_London_Symphony_Orchestra_-_Malcolm_Sargent_-_Piano_Concerto_No._21_-_Part_5_-_2nd_Movement_-_Mozart_-_Hmv-db3101-2ea4608.flac';
    const mozartFallbackUrl = 'https://upload.wikimedia.org/wikipedia/commons/d/dc/W._A._Mozart_-_Andante_from_Piano_Concerto_K_467_b._1-23_fading.ogg';
    const recordedFireworkUrl = 'https://upload.wikimedia.org/wikipedia/commons/e/e9/Explosions-LS100152.ogg';
    let masterLevel = 0.74;
    let musicLevel = 0.16;
    let sfxLevel = 0.55;
    let muted = false;
    const padChords = [
      [65.41, 98, 130.81, 196], [73.42, 110, 146.83, 220], [82.41, 123.47, 164.81, 246.94],
      [87.31, 130.81, 174.61, 261.63], [98, 146.83, 196, 293.66],
    ];

    function build() {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      try {
        audioContext = new AudioContextClass();
        mozartAudio = new Audio(mozartRecordingUrl);
        mozartAudio.preload = 'none';
        mozartAudio.loop = true;
        mozartAudio.volume = clamp(masterLevel * musicLevel * 0.42, 0, 1);
        mozartAudio.addEventListener('error', () => {
          if (mozartAudio && mozartAudio.src !== mozartFallbackUrl) {
            mozartAudio.src = mozartFallbackUrl;
            if (isSoundEnabled) mozartAudio.play().catch(() => {});
          }
        }, { once: true });
        recordedFireworkAudio = new Audio(recordedFireworkUrl);
        recordedFireworkAudio.preload = 'auto';
        master = audioContext.createGain(); musicBus = audioContext.createGain(); fxBus = audioContext.createGain();
        master.gain.value = isSoundEnabled && !muted ? masterLevel : 0;
        musicBus.gain.value = musicLevel; fxBus.gain.value = sfxLevel;
        musicBus.connect(master); fxBus.connect(master); master.connect(audioContext.destination);
        fxEcho = audioContext.createDelay(0.8); fxEcho.delayTime.value = 0.24;
        echoFeedback = audioContext.createGain(); echoFeedback.gain.value = 0.12;
        echoGain = audioContext.createGain(); echoGain.gain.value = 0.16;
        fxBus.connect(fxEcho); fxEcho.connect(echoGain); echoGain.connect(master);
        fxEcho.connect(echoFeedback); echoFeedback.connect(fxEcho);
        padGain = audioContext.createGain(); padGain.gain.value = 0.0001; padGain.connect(musicBus);
        const chord = padChords[sceneIndex] || padChords[0];
        chord.forEach((frequency, index) => {
          const osc = audioContext.createOscillator(); const gain = audioContext.createGain();
          osc.type = index === 0 ? 'sine' : 'triangle'; osc.frequency.value = frequency;
          gain.gain.value = index === 0 ? 0.34 : index === 3 ? 0.065 : 0.13; osc.connect(gain); gain.connect(padGain); osc.start();
          padOscillators.push(osc);
        });
        const length = Math.floor(audioContext.sampleRate * 0.5);
        noiseBuffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
        const channel = noiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) channel[i] = (Math.random() * 2 - 1) * (1 - i / length);
        const ambienceLength = Math.floor(audioContext.sampleRate * 2);
        const ambienceBuffer = audioContext.createBuffer(1, ambienceLength, audioContext.sampleRate);
        const ambience = ambienceBuffer.getChannelData(0);
        for (let i = 0; i < ambienceLength; i += 1) {
          const phase = i / ambienceLength;
          const fade = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
          ambience[i] = (Math.random() * 2 - 1) * fade * 0.12;
        }
        windSource = audioContext.createBufferSource();
        windSource.buffer = ambienceBuffer;
        windSource.loop = true;
        const windFilter = audioContext.createBiquadFilter();
        windFilter.type = 'lowpass'; windFilter.frequency.value = 520; windFilter.Q.value = 0.45;
        windGain = audioContext.createGain(); windGain.gain.value = 0.08;
        windSource.connect(windFilter); windFilter.connect(windGain); windGain.connect(musicBus);
        windSource.start();
        return true;
      } catch (error) {
        console.warn('Sound could not be started.', error);
        return false;
      }
    }

    function ensure() {
      if (!audioContext && !build()) return false;
      if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
      return true;
    }

    function tone(frequency, duration = 0.28, options = {}) {
      if (!isSoundEnabled || !ensure()) return;
      const now = audioContext.currentTime;
      const osc = audioContext.createOscillator(); const gain = audioContext.createGain();
      const panner = audioContext.createStereoPanner ? audioContext.createStereoPanner() : null;
      osc.type = options.type || 'sine'; osc.frequency.setValueAtTime(frequency, now);
      if (options.endFrequency) osc.frequency.exponentialRampToValueAtTime(Math.max(12, options.endFrequency), now + duration);
      gain.gain.setValueAtTime(0.0001, now); gain.gain.exponentialRampToValueAtTime(options.volume || 0.075, now + Math.min(0.035, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      if (panner) { panner.pan.value = options.pan || 0; osc.connect(gain); gain.connect(panner); panner.connect(fxBus); }
      else { osc.connect(gain); gain.connect(fxBus); }
      osc.start(now); osc.stop(now + duration + 0.04);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); panner?.disconnect(); };
    }

    function noise(volume = 0.12, duration = 0.16, cutoff = 1800, filterType = 'highpass') {
      if (!isSoundEnabled || !ensure() || !noiseBuffer) return;
      const now = audioContext.currentTime;
      const source = audioContext.createBufferSource(); source.buffer = noiseBuffer;
      const filter = audioContext.createBiquadFilter(); filter.type = filterType; filter.frequency.value = cutoff;
      const gain = audioContext.createGain(); gain.gain.setValueAtTime(volume, now); gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      source.connect(filter); filter.connect(gain); gain.connect(fxBus); source.start(now); source.stop(now + duration);
      source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    }

    function setLevel(bus, rawValue) {
      const parsed = Number.parseFloat(rawValue);
      if (!Number.isFinite(parsed)) return;
      const value = clamp(parsed > 1 ? parsed / 100 : parsed, 0, 1);
      const now = audioContext?.currentTime || 0;
      if (bus === 'master') {
        masterLevel = value;
        if (master && audioContext) master.gain.setTargetAtTime(isSoundEnabled && !muted ? value : 0, now, 0.12);
        if (mozartAudio) mozartAudio.volume = clamp(masterLevel * musicLevel * 0.42, 0, 1);
      } else if (bus === 'music') {
        musicLevel = value;
        if (musicBus && audioContext) musicBus.gain.setTargetAtTime(value, now, 0.12);
        if (mozartAudio) mozartAudio.volume = clamp(masterLevel * musicLevel * 0.42, 0, 1);
      } else {
        sfxLevel = value;
        if (fxBus && audioContext) fxBus.gain.setTargetAtTime(value, now, 0.12);
      }
    }

    return {
      toggle(on) {
        if (on && !ensure()) return false;
        isSoundEnabled = on;
        if (master && audioContext) {
          const now = audioContext.currentTime;
          master.gain.cancelScheduledValues(now); master.gain.setTargetAtTime(on && !muted ? masterLevel : 0, now, 0.16);
          if (!on) window.setTimeout(() => { if (!isSoundEnabled) audioContext?.suspend().catch(() => {}); }, 450);
          else {
            this.setScene(sceneIndex);
            if (mozartAudio) {
              mozartAudio.volume = clamp(masterLevel * musicLevel * 0.42, 0, 1);
              mozartAudio.play().catch(() => {});
            }
          }
        }
        if (!on) mozartAudio?.pause();
        return true;
      },
      setScene(index) {
        if (!isSoundEnabled || !ensure() || !padOscillators.length) return;
        const chord = padChords[index] || padChords[0]; const now = audioContext.currentTime;
        padOscillators.forEach((osc, i) => osc.frequency.setTargetAtTime(chord[i], now, 1.8));
        padGain.gain.setTargetAtTime(index === 4 ? 0.07 : index === 3 ? 0.046 : 0.028, now, 2.4);
        windGain?.gain.setTargetAtTime(index === 4 ? 0.045 : index === 2 ? 0.085 : 0.12, now, 2.5);
        musicBus.gain.setTargetAtTime(musicLevel * (index === 4 ? 1.28 : 1), now, 2);
      },
      chime() {
        const now = performance.now(); if (now - lastEffectAt < 110) return; lastEffectAt = now;
        tone(523.25, 0.62, { volume: 0.045, type: 'sine', pan: random(-0.25, 0.25) });
        window.setTimeout(() => tone(783.99, 0.52, { volume: 0.025, type: 'sine', pan: random(-0.25, 0.25) }), 85);
      },
      ignition() { tone(145, 0.72, { endFrequency: 430, volume: 0.05, type: 'sine' }); noise(0.035, 0.2, 1750); },
      launch() { noise(0.055, 0.78, 680, 'lowpass'); noise(0.018, 0.42, 1500, 'highpass'); tone(62, 0.92, { endFrequency: 210, volume: 0.044, type: 'sine' }); },
      explosion(crackle = false) {
        if (!isSoundEnabled || !ensure()) return;
        const burstNow = performance.now();
        if (!crackle && burstNow - lastRecordedBurstAt > 240 && recordedFireworkAudio) {
          lastRecordedBurstAt = burstNow;
          const clip = recordedFireworkAudio.cloneNode();
          clip.volume = clamp(masterLevel * sfxLevel * 0.3, 0, 1);
          clip.play().catch(() => {});
          clip.addEventListener('ended', () => clip.remove(), { once: true });
        }
        if (crackle) { noise(0.034, 0.075, 2200); tone(780 + random(0, 700), 0.11, { volume: 0.018, type: 'square', pan: random(-0.75, 0.75) }); return; }
        noise(0.09, 0.52, 860, 'lowpass');
        noise(0.026, 0.19, 2600, 'highpass');
        tone(48 + random(0, 12), 0.62, { endFrequency: 28, volume: 0.048, type: 'sine' });
      },
      wishMade() { if (!isSoundEnabled || !ensure()) return; tone(392, 1.15, { endFrequency: 523.25, volume: 0.024, type: 'sine', pan: -0.12 }); window.setTimeout(() => tone(587.33, 1.35, { endFrequency: 783.99, volume: 0.018, type: 'sine', pan: 0.12 }), 180); },
      release() { tone(174.61, 1.45, { endFrequency: 698.46, volume: 0.045, type: 'sine' }); window.setTimeout(() => tone(523.25, 0.9, { volume: 0.022 }), 280); },
      volume(bus, value) { setLevel(bus, value); },
      mute(on) {
        muted = on;
        if (master && audioContext) master.gain.setTargetAtTime(isSoundEnabled && !muted ? masterLevel : 0, audioContext.currentTime, 0.12);
        if (mozartAudio) mozartAudio.volume = isSoundEnabled && !muted ? clamp(masterLevel * musicLevel * 0.42, 0, 1) : 0;
      },
      suspend() { if (audioContext?.state === 'running') audioContext.suspend().catch(() => {}); },
      resume() {
        if (isSoundEnabled && audioContext?.state === 'suspended') audioContext.resume().catch(() => {});
        if (isSoundEnabled && !muted && mozartAudio?.paused) mozartAudio.play().catch(() => {});
      },
      close() { mozartAudio?.pause(); recordedFireworkAudio = null; mozartAudio = null; windSource?.stop(); audioContext?.close().catch(() => {}); audioContext = null; master = null; musicBus = null; fxBus = null; padOscillators = []; padGain = null; windSource = null; windGain = null; fxEcho = null; echoFeedback = null; echoGain = null; isSoundEnabled = false; },
    };
  })();

  const soundToggle = $('#soundToggle');
  const soundStatus = $('#soundStatus');
  if (soundToggle) {
    soundToggle.setAttribute('aria-pressed', 'false');
    soundToggle.addEventListener('click', () => {
      const turnOn = !isSoundEnabled;
      const ok = audio.toggle(turnOn);
      if (!ok && turnOn) {
        if (soundStatus) soundStatus.textContent = 'Sound is unavailable in this browser.';
        return;
      }
      soundToggle.setAttribute('aria-pressed', String(turnOn));
      soundToggle.classList.toggle('is-on', turnOn);
      const soundLabel = $('.sound-label', soundToggle);
      const muted = $('#muteToggle')?.getAttribute('aria-pressed') === 'true';
      if (soundLabel) soundLabel.textContent = turnOn ? (muted ? 'Sound muted' : 'Sound on') : 'Sound off';
      soundToggle.setAttribute('aria-label', turnOn ? (muted ? 'Enable sound (currently muted)' : 'Disable sound') : 'Enable sound');
      if (soundStatus) soundStatus.textContent = turnOn ? (muted ? 'Sound is muted.' : 'Sound is on.') : 'Sound is off.';
    });
  }

  // Browsers block audible autoplay. Start the soundtrack on the visitor's first real interaction.
  function startSoundtrackFromGesture() {
    if (isSoundEnabled) return;
    if (!audio.toggle(true)) return;
    if (soundToggle) {
      soundToggle.setAttribute('aria-pressed', 'true');
      soundToggle.classList.add('is-on');
      const label = $('.sound-label', soundToggle);
      if (label) label.textContent = 'Sound on';
      soundToggle.setAttribute('aria-label', 'Disable sound');
    }
    if (soundStatus) soundStatus.textContent = 'Music is playing.';
  }
  document.addEventListener('click', (event) => {
    if (event.target.closest('#soundToggle')) return;
    startSoundtrackFromGesture();
  });
  document.addEventListener('keydown', (event) => {
    if (event.repeat || ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(event.key)) return;
    startSoundtrackFromGesture();
  });

  [['masterVolume', 'master'], ['musicVolume', 'music'], ['sfxVolume', 'sfx']].forEach(([id, bus]) => {
    const control = $(`#${id}`);
    if (!control) return;
    const initial = Number.parseFloat(control.value);
    if (Number.isFinite(initial)) audio.volume(bus, initial);
    control.addEventListener('input', () => audio.volume(bus, control.value));
    control.addEventListener('change', () => audio.volume(bus, control.value));
  });
  const muteToggle = $('#muteToggle');
  muteToggle?.addEventListener('click', () => {
    const muted = muteToggle.getAttribute('aria-pressed') !== 'true';
    muteToggle.setAttribute('aria-pressed', String(muted));
    audio.mute(muted);
    const status = $('#soundStatus');
    if (status) status.textContent = muted ? 'Sound is muted.' : isSoundEnabled ? 'Sound is on.' : 'Sound is off.';
    const label = soundToggle ? $('.sound-label', soundToggle) : null;
    if (label) label.textContent = muted ? 'Sound muted' : isSoundEnabled ? 'Sound on' : 'Sound off';
    soundToggle?.setAttribute('aria-label', muted ? 'Enable sound (currently muted)' : isSoundEnabled ? 'Disable sound' : 'Enable sound');
  });

  const motionToggle = $('#motionToggle');
  if (motionToggle) {
    motionToggle.setAttribute('aria-pressed', String(reducedMotion));
    motionToggle.classList.toggle('is-on', reducedMotion);
    motionToggle.addEventListener('click', () => {
      reducedMotion = !reducedMotion;
      motionToggle.setAttribute('aria-pressed', String(reducedMotion));
      motionToggle.classList.toggle('is-on', reducedMotion);
      motionToggle.setAttribute('aria-label', reducedMotion ? 'Enable decorative motion' : 'Reduce decorative motion');
      targetParallax = { x: 0, y: 0 };
      if (reducedMotion) { shootingStars.length = 0; quality = 'eco'; }
      else quality = getTier();
      createStars();
      const motionLabel = $('.motion-label', motionToggle);
      if (motionLabel) motionLabel.textContent = reducedMotion ? 'Motion reduced' : 'Motion';
      const status = $('#experienceStatus');
      if (status) status.textContent = reducedMotion ? 'Decorative motion reduced.' : 'Decorative motion restored.';
    });
  }

  const wishForm = $('#wishForm');
  const wishText = $('#wishText');
  const wishCount = $('#wishCount');
  const wishCategory = $('#wishCategory');
  const previewLantern = $('#previewLantern');
  const releaseButton = $('#releaseWish');
  const feedback = $('#wishFeedback');
  const wishSubmit = $('#wishForm button[type="submit"]') || releaseButton;

  function updateWishPreview() {
    if (!wishText) return;
    const value = wishText.value.slice(0, MAX_WISH);
    if (wishText.value !== value) wishText.value = value;
    if (wishCount) { wishCount.textContent = `${value.length} / ${MAX_WISH}`; wishCount.classList.toggle('is-near-limit', value.length >= MAX_WISH - 20); }
    const hasText = value.trim().length > 0;
    const reactionTime = performance.now();
    if (hasText && reactionTime - lastCompanionReactionAt > 520) {
      lastCompanionReactionAt = reactionTime;
      companion?.classList.add('is-excited');
      window.setTimeout(() => companion?.classList.remove('is-excited'), 1350);
    }
    const reaction = $('#companionReaction');
    if (reaction) {
      const length = value.trim().length;
      reaction.textContent = !length ? 'I’ll keep your wish safe until it’s ready to fly.' : length < 35 ? 'A lovely beginning. I’m listening.' : length < 115 ? 'Your wish is taking shape. It has a little more light now.' : 'That is a beautiful wish. Let’s send it gently into the sky.';
    }
    previewLantern?.classList.toggle('is-lit', hasText);
    previewLantern?.setAttribute('aria-label', hasText ? 'Your lantern is glowing with your wish' : 'Lantern preview, waiting for a wish');
    if (hasText && Math.random() < 0.16) {
      const rect = previewLantern?.getBoundingClientRect();
      if (rect) emitParticle(rect.left + rect.width * random(0.34, 0.66), rect.top + rect.height * 0.45, { type: 'spark', vx: random(-8, 8), vy: random(-34, -10), radius: random(0.6, 1.4), life: 0.8, opacity: 0.68, color: '255, 200, 103', shape: 'star' });
    }
  }

  wishText?.addEventListener('input', updateWishPreview);
  $('#randomWish')?.addEventListener('click', () => {
    if (!wishText) return;
    const next = wishes[(Math.random() * wishes.length) | 0];
    wishText.value = next; updateWishPreview(); wishText.focus();
  });

  function readSavedWishes() {
    try {
      archiveStorageError = '';
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const data = JSON.parse(raw);
      return Array.isArray(data) ? data.filter((item) => item && typeof item.id === 'string' && typeof item.text === 'string') : [];
    } catch (error) {
      archiveStorageError = 'This browser could not read its local wish archive.';
      console.warn('Could not read the local wish archive.', error);
      return [];
    }
  }

  function persistWishes(list) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); archiveStorageError = ''; return true; }
    catch (error) { archiveStorageError = 'This browser could not update its local wish archive.'; console.warn('Could not save the local wish archive.', error); return false; }
  }

  function beginFlight(text) {
    const rect = previewLantern?.getBoundingClientRect();
    const startX = rect ? rect.left + rect.width / 2 : width * 0.5;
    const startY = rect ? rect.top + rect.height / 2 : height * 0.62;
    wishFlight = { startX, startY, controlX: startX + random(-70, 70), controlY: height * 0.42, endX: clamp(startX + random(-width * 0.2, width * 0.2), 30, width - 30), endY: height * 0.1, duration: reducedMotion ? 2.1 : 5.1, age: 0, size: Math.max(18, Math.min(34, width * 0.045)), text };
    for (let i = 0; i < 24; i += 1) emitParticle(startX, startY, { type: 'spark', angle: random(0, Math.PI * 2), speed: random(16, 110), life: random(0.3, 1.1), radius: random(0.8, 2.1), color: '255, 210, 123', shape: Math.random() < 0.5 ? 'star' : 'dot' });
    audio.wishMade(); audio.ignition(); audio.release();
  }

  function onWishSubmit(event) {
    event.preventDefault();
    if (submitted || !wishText) return;
    const text = wishText.value.trim();
    if (!text) { if (feedback) feedback.textContent = 'Write a wish before you send it into the sky.'; wishText.focus(); return; }
    if (text.length > MAX_WISH) { if (feedback) feedback.textContent = `Keep your wish to ${MAX_WISH} characters or fewer.`; return; }
    const now = Date.now();
    const signature = `${text.toLocaleLowerCase()}|${wishCategory?.value || 'other'}`;
    if (signature === recentSubmission && now - recentSubmissionAt < 30000) {
      if (feedback) feedback.textContent = 'That wish has just been released. Give it a moment to rise.';
      return;
    }
    submitted = true; recentSubmission = signature; recentSubmissionAt = now;
    if (wishSubmit) wishSubmit.disabled = true;
    if (feedback) feedback.textContent = 'Your wish is now part of the sky. May 2027 bring it to life.';
    const experienceStatus = $('#experienceStatus');
    if (experienceStatus) experienceStatus.textContent = 'Your wish is rising into the sky.';
    const wishEcho = $('#wishEcho');
    if (wishEcho) wishEcho.textContent = `“${text}”`;
    const reaction = $('#companionReaction');
    if (reaction) reaction.textContent = 'There it goes. I’ll keep a little light on for it.';
    companion?.classList.add('is-excited', 'is-looking-up');
    previewLantern?.classList.add('is-releasing');
    const item = { id: (window.crypto?.randomUUID?.() || `${now}-${Math.random().toString(36).slice(2)}`), text, category: wishCategory?.value || 'other', createdAt: new Date(now).toISOString() };
    const saved = readSavedWishes();
    const alreadyPresent = saved.some((wish) => wish.text.trim().toLocaleLowerCase() === text.toLocaleLowerCase() && wish.category === item.category && now - Date.parse(wish.createdAt) < 30000);
    const stored = alreadyPresent || persistWishes([item, ...saved]);
    if (!stored && feedback) feedback.textContent = 'Your wish is rising. This browser could not save a local copy.';
    startSoundtrackFromGesture();
    beginFlight(text);
    window.setTimeout(() => { previewLantern?.classList.remove('is-releasing'); }, 900);
    window.setTimeout(() => { $('#scene4')?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' }); }, reducedMotion ? 350 : 500);
    window.setTimeout(() => { $('#scene5')?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' }); }, reducedMotion ? 2300 : 3500);
    window.setTimeout(() => { submitted = false; if (wishSubmit) wishSubmit.disabled = false; }, 2300);
  }
  wishForm?.addEventListener('submit', onWishSubmit);
  releaseButton?.addEventListener('click', () => {
    if (wishForm) return;
    onWishSubmit({ preventDefault() {} });
  });
  updateWishPreview();

  $('#fireworkButton')?.addEventListener('click', () => {
    const now = performance.now();
    if (now - lastManualFireworkAt < 420) return;
    lastManualFireworkAt = now;
    const kinds = ['peony', 'willow', 'silver', 'blue', 'ring'];
    launchFirework(kinds[(Math.random() * kinds.length) | 0], random(width * 0.16, width * 0.84), random(height * 0.14, height * 0.46));
    if (Math.random() > 0.52) window.setTimeout(() => launchFirework('crackle', random(width * 0.2, width * 0.82), random(height * 0.18, height * 0.42)), 280);
  });
  $('#replayButton')?.addEventListener('click', () => {
    wishFlight = null; finaleTime = -1; nextSceneFirework = 0; shells.length = 0; delayedBursts.length = 0;
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    const first = scenes[0]; if (first) setScene(0);
  });

  const archiveDialog = $('#archiveDialog');
  const archivePass = $('#archivePass');
  const gateStatus = $('#archiveGateStatus');
  const archiveContent = $('#archiveContent');
  const archiveSearch = $('#archiveSearch');
  const archiveList = $('#archiveList');
  const archiveCount = $('#archiveCount');
  let archiveUnlocked = false;
  let archiveStorageError = '';

  function showDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else { dialog.setAttribute('open', ''); dialog.setAttribute('aria-modal', 'true'); }
  }
  function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
  }

  $('#archiveOpen')?.addEventListener('click', () => {
    showDialog(archiveDialog);
    if (archiveUnlocked) renderArchive();
    else window.setTimeout(() => archivePass?.focus(), 40);
  });
  $('#archiveClose')?.addEventListener('click', () => closeDialog(archiveDialog));
  archiveDialog?.addEventListener('click', (event) => { if (event.target === archiveDialog) closeDialog(archiveDialog); });
  archiveDialog?.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeDialog(archiveDialog); });
  $('#archivePassToggle')?.addEventListener('click', (event) => {
    if (!archivePass) return;
    const reveal = archivePass.type === 'password'; archivePass.type = reveal ? 'text' : 'password';
    event.currentTarget.setAttribute('aria-pressed', String(reveal));
    event.currentTarget.setAttribute('aria-label', reveal ? 'Hide passcode' : 'Show passcode');
  });
  function unlockArchive() {
    if (!archivePass) return;
    if (archivePass.value === ARCHIVE_PASSCODE) {
      archiveUnlocked = true;
      if (gateStatus) gateStatus.textContent = '';
      const gate = $('#archiveGate'); if (gate) gate.hidden = true;
      if (archiveContent) archiveContent.hidden = false;
      renderArchive(); archiveSearch?.focus();
    } else {
      if (gateStatus) gateStatus.textContent = 'That passcode did not match. Try again.';
      archivePass.setAttribute('aria-invalid', 'true'); archivePass.select();
    }
  }
  $('#archiveUnlock')?.addEventListener('click', unlockArchive);
  $('#archiveRefresh')?.addEventListener('click', () => { if (archiveUnlocked) renderArchive(); });
  archivePass?.addEventListener('input', () => { archivePass.removeAttribute('aria-invalid'); if (gateStatus) gateStatus.textContent = ''; });
  archivePass?.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); unlockArchive(); } });

  function makeArchiveRow(item) {
    const listItem = document.createElement('li');
    const row = document.createElement('article'); row.className = 'archive-entry';
    const body = document.createElement('p'); body.className = 'archive-entry-text'; body.textContent = item.text;
    const meta = document.createElement('div'); meta.className = 'archive-entry-meta';
    const category = document.createElement('span'); category.textContent = String(item.category || 'other').replace(/^./, (letter) => letter.toUpperCase());
    const time = document.createElement('time');
    const date = new Date(item.createdAt);
    if (!Number.isNaN(date.getTime())) { time.dateTime = date.toISOString(); time.textContent = date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); }
    else time.textContent = 'Date unavailable';
    meta.append(category, time);
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'archive-delete'; remove.textContent = 'Delete'; remove.setAttribute('aria-label', 'Delete this wish');
    remove.addEventListener('click', () => {
      const next = readSavedWishes().filter((wish) => wish.id !== item.id);
      if (persistWishes(next)) renderArchive();
      else if (gateStatus) gateStatus.textContent = 'Could not update this browser’s local archive.';
    });
    row.append(body, meta, remove);
    listItem.append(row);
    return listItem;
  }

  function archiveMessage(message) {
    const item = document.createElement('li');
    item.className = 'archive-empty-row';
    const text = document.createElement('p'); text.className = 'archive-empty'; text.textContent = message;
    item.append(text);
    return item;
  }

  function renderArchive() {
    if (!archiveList || !archiveUnlocked) return;
    const query = (archiveSearch?.value || '').trim().toLocaleLowerCase();
    const all = readSavedWishes().sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));
    const matched = all.filter((item) => `${item.text} ${item.category}`.toLocaleLowerCase().includes(query));
    archiveList.replaceChildren();
    if (archiveStorageError) {
      if (archiveCount) archiveCount.textContent = 'Archive unavailable';
      archiveList.append(archiveMessage(archiveStorageError));
      return;
    }
    if (archiveCount) archiveCount.textContent = query ? `${matched.length} of ${all.length} wishes` : `${all.length} ${all.length === 1 ? 'wish' : 'wishes'}`;
    if (!all.length) {
      archiveList.append(archiveMessage('No wishes are saved on this device yet.')); return;
    }
    if (!matched.length) {
      archiveList.append(archiveMessage('No wishes match that search.')); return;
    }
    matched.forEach((item) => archiveList.append(makeArchiveRow(item)));
  }
  archiveSearch?.addEventListener('input', renderArchive);
  $('#archiveClear')?.addEventListener('click', () => {
    if (!archiveUnlocked) return;
    const all = readSavedWishes();
    if (!all.length) return;
    if (window.confirm('Clear every wish saved on this device? This cannot be undone.')) {
      if (persistWishes([])) renderArchive();
      else if (gateStatus) gateStatus.textContent = 'Could not clear this browser’s local archive.';
    }
  });

  document.querySelectorAll('a[href^="#scene"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const target = $(link.getAttribute('href'));
      if (target) { event.preventDefault(); target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' }); }
    });
  });

  window.addEventListener('pagehide', () => {
    if (frameId) cancelAnimationFrame(frameId);
    audio.close();
  }, { once: true });
})();


