(function () {
  'use strict';
  if (window.top !== window || window.__miseFrenezeLabelPrint) return;
  window.__miseFrenezeLabelPrint = true;

  const hidden = new Map();
  let queued = false;

  function refresh() {
    queued = false;
    const labelsPage = /^\/(etiquetas|validades)(\/|$)/.test(location.pathname);
    const controls = [...document.querySelectorAll('button, a, [role="button"]')];
    const bluetooth = controls.some(node =>
      node.getAttribute('data-mise-print') === 'bluetooth' ||
      node.querySelector('svg.lucide-bluetooth') ||
      /bluetooth/i.test(node.textContent ?? '')
    );

    for (const [node, display] of hidden) {
      if (labelsPage && bluetooth && node.isConnected) continue;
      node.style.setProperty('display', display.value, display.priority);
      hidden.delete(node);
    }
    if (!labelsPage || !bluetooth) return;

    for (const node of controls) {
      const text = (node.textContent ?? '').trim().replace(/\s+/g, ' ');
      const browserPrint = node.getAttribute('data-mise-print') === 'browser' ||
        (!node.querySelector('svg.lucide-bluetooth') &&
          /^(imprimir(?: etiqueta| tudo)?|imprimir (?:no |pelo )?navegador|imprimir \(navegador\))$/i.test(text));
      if (!browserPrint || hidden.has(node)) continue;
      hidden.set(node, { value: node.style.getPropertyValue('display'), priority: node.style.getPropertyPriority('display') });
      node.style.setProperty('display', 'none', 'important');
    }
  }

  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(refresh);
  }

  new MutationObserver(schedule).observe(document, { childList: true, subtree: true, characterData: true });
  window.addEventListener('popstate', schedule);
  refresh();
})();
