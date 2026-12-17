/**
 * Click routing by attribute. Any element with data-do="name" runs the action registered
 * under that name, so buttons in HTML (and in generated panel HTML) need no listeners.
 *   <button data-do="undo">Undo</button>   +   actions.register({ undo: () => ... })
 * The handler receives the element's dataset (data-* attributes) as its first argument.
 */
export function createActions(root = document) {
  const registry = new Map();

  root.addEventListener('click', (event) => {
    const element = event.target.closest('[data-do]');
    if (element) registry.get(element.dataset.do)?.(element.dataset, element);
  });

  return {
    register(handlers) {
      for (const [name, handler] of Object.entries(handlers)) registry.set(name, handler);
    },
    run(name, data = {}) {
      registry.get(name)?.(data);
    },
  };
}
