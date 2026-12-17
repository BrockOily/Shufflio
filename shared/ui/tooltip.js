import { $, clamp } from '../core/utils.js';

/** Hover descriptions: any element with data-tip="text" gets a tooltip (mouse only). */
export function initTooltips() {
  const tooltip = $('#tooltip');
  const hide = () => (tooltip.style.display = 'none');

  document.addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'mouse') return;
    const target = event.target.closest('[data-tip]');
    if (!target) return hide();

    tooltip.textContent = target.dataset.tip;
    tooltip.style.display = 'block';
    const box = target.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = tooltip;
    const fitsBelow = box.bottom + 8 + height <= innerHeight;
    tooltip.style.left = `${clamp(box.left + box.width / 2 - width / 2, 8, innerWidth - width - 8)}px`;
    tooltip.style.top = `${fitsBelow ? box.bottom + 8 : box.top - height - 8}px`;
  });
  document.addEventListener('pointerdown', hide);
}
