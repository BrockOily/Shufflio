/**
 * Quiet animated background: dim card suits drifting down and a few gold sparkles.
 * Tune counts, opacity and speed in the CONFIG block.
 */
import { SUITS } from '../cards/deck.js';

const CONFIG = {
  suit: { size: [18, 42], speed: [9, 20], alpha: [0.09, 0.17], sway: [8, 24], perScreenArea: 45000, min: 12, max: 30 },
  spark: { size: [1.2, 2.6], speed: [5, 14], perScreenArea: 55000, min: 12, max: 28 },
};

const rand = (min, max) => min + Math.random() * (max - min);
const count = (settings) =>
  Math.max(settings.min, Math.min(settings.max, Math.floor((innerWidth * innerHeight) / settings.perScreenArea)));

/**
 * @param canvas       the <canvas> element
 * @param isAnimated   function returning false when motion should be reduced (draws one still frame)
 * @returns { redraw() } to force a still frame after settings change
 */
export function startBackground(canvas, isAnimated = () => true) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let suits = [];
  let sparks = [];
  let lastTime = 0;
  let needsStill = true;

  const makeSuit = (anywhere) => ({
    x: rand(0, width),
    y: anywhere ? rand(-60, height) : rand(-80, -30),
    size: rand(...CONFIG.suit.size),
    speed: rand(...CONFIG.suit.speed),
    phase: rand(0, 6.28),
    sway: rand(...CONFIG.suit.sway),
    angle: rand(-0.4, 0.4),
    spin: rand(-0.08, 0.08),
    glyph: SUITS[Math.floor(Math.random() * 4)],
    alpha: rand(...CONFIG.suit.alpha),
  });
  const makeSpark = (anywhere) => ({
    x: rand(0, width),
    y: anywhere ? rand(0, height) : rand(-20, 0),
    size: rand(...CONFIG.spark.size),
    speed: rand(...CONFIG.spark.speed),
    phase: rand(0, 6.28),
    twinkle: rand(0.6, 1.5),
  });

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    width = innerWidth;
    height = innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    suits = Array.from({ length: count(CONFIG.suit) }, () => makeSuit(true));
    sparks = Array.from({ length: count(CONFIG.spark) }, () => makeSpark(true));
    needsStill = true;
  }

  function drawSuits(time) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const suit of suits) {
      ctx.save();
      ctx.translate(suit.x + Math.sin(time * 0.0003 + suit.phase) * suit.sway, suit.y);
      ctx.rotate(suit.angle);
      ctx.font = `${suit.size}px Georgia, serif`;
      ctx.fillStyle = `rgba(201,162,74,${suit.alpha})`;
      ctx.fillText(suit.glyph, 0, 0);
      ctx.restore();
    }
  }

  function drawSparks(time) {
    for (const spark of sparks) {
      const x = spark.x + Math.sin(time * 0.0004 + spark.phase) * 6;
      const glow = 0.08 + 0.28 * (0.5 + 0.5 * Math.sin(time * 0.001 * spark.twinkle + spark.phase));
      ctx.fillStyle = `rgba(240,217,138,${glow * 0.1})`;
      ctx.beginPath();
      ctx.arc(x, spark.y, spark.size * 3.2, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = `rgba(240,217,138,${glow})`;
      ctx.beginPath();
      ctx.arc(x, spark.y, spark.size * 0.6, 0, 6.283);
      ctx.fill();
      ctx.strokeStyle = `rgba(240,217,138,${glow * 0.6})`;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(x - spark.size * 2, spark.y);
      ctx.lineTo(x + spark.size * 2, spark.y);
      ctx.moveTo(x, spark.y - spark.size * 2);
      ctx.lineTo(x, spark.y + spark.size * 2);
      ctx.stroke();
    }
  }

  function draw(time) {
    ctx.clearRect(0, 0, width, height);
    drawSuits(time);
    drawSparks(time);
  }

  function frame(time) {
    requestAnimationFrame(frame);
    const dt = Math.min((time - lastTime) / 1000, 0.1);
    lastTime = time;
    if (document.hidden) return;

    if (!isAnimated()) {
      if (needsStill) draw(0);
      needsStill = false;
      return;
    }
    needsStill = true;
    for (const suit of suits) {
      suit.y += suit.speed * dt;
      suit.angle += suit.spin * dt;
      if (suit.y > height + 60) Object.assign(suit, makeSuit(false));
    }
    for (const spark of sparks) {
      spark.y += spark.speed * dt;
      if (spark.y > height + 10) Object.assign(spark, makeSpark(false));
    }
    draw(time);
  }

  addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
  return { redraw: () => (needsStill = true) };
}
