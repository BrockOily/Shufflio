import { $ } from '../core/utils.js';

let timer;

/** Brief message at the bottom of the screen. */
export function showToast(text, milliseconds = 2200) {
  const element = $('#toast');
  element.textContent = text;
  element.style.display = 'block';
  clearTimeout(timer);
  timer = setTimeout(hideToast, milliseconds);
}

export function hideToast() {
  $('#toast').style.display = 'none';
}
