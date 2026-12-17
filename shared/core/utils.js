/** Small DOM and formatting helpers shared by every game. */

export const $ = (selector, root = document) => root.querySelector(selector);

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** "83" -> "1:23" */
export const formatTime = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function escapeHtml(text) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  return String(text).replace(/[&<>"]/g, (char) => entities[char]);
}

export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
