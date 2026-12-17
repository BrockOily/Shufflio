import { $ } from '../core/utils.js';

/** One modal dialog that games fill with HTML. */
export class PanelHost {
  constructor(modalSelector = '#modal', panelSelector = '#panel') {
    this.modal = $(modalSelector);
    this.panel = $(panelSelector);
    this.dismissible = true;
    this.modal.addEventListener('click', (event) => {
      if (event.target === this.modal && this.dismissible) this.close();
    });
  }

  get isOpen() {
    return this.modal.classList.contains('show');
  }

  /** `transparent` lets the board show through (used by the win panel). */
  open(html, { transparent = false, dismissible = true } = {}) {
    this.panel.innerHTML = html;
    this.modal.className = `modal show${transparent ? ' clear' : ''}`;
    this.dismissible = dismissible;
  }

  close() {
    this.modal.className = 'modal';
  }
}
