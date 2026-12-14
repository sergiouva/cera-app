// Genera el JavaScript que se inyecta en la web. Es JS normal (ES5), así que
// sirve igual para el WebView de Android y el de iOS.
//
// Tres capas, de más suave a más brusca:
//  1. CSS: oculta los elementos (se vuelve a poner si la web lo quita).
//  2. Clics: cancela los clics en enlaces a rutas bloqueadas.
//  3. Navegación SPA: si aun así la URL cambia a una ruta bloqueada
//     (pushState, botón atrás...), vuelve a la portada.

import { Filter, Site } from './filters';

export type InjectionMessage =
  | { type: 'blocked'; filterId: string; path: string }
  /** Solo con debug: la web ha cambiado de URL sin recargar. */
  | { type: 'nav'; url: string }
  /** Solo con debug: resumen de los enlaces a publicaciones de la página. */
  | { type: 'tiles'; path: string; tiles: string[] }
  /** Solo con debug: capas que tapan la pantalla. */
  | { type: 'overlays'; path: string; overlays: string[] };

export function buildInjection(site: Site, filters: Filter[], debug = false): string {
  const config = {
    debug,
    domain: site.domain,
    homeUrl: site.homeUrl,
    css: filters.length
      ? filters.flatMap((f) => f.hideSelectors).join(',\n') + ' { display: none !important; }'
      : '',
    rules: filters.map((f) => ({ id: f.id, paths: f.blockedPaths })),
    textRules: filters.flatMap((f) => f.hideByText ?? []),
    overlayRules: filters.flatMap((f) => (f.blockOverlays ?? []).map((selector) => ({ id: f.id, selector }))),
    pageRules: filters.flatMap((f) => (f.blockPageIf ?? []).map((r) => ({ id: f.id, ...r }))),
  };

  return `(function () {
  var CONFIG = ${JSON.stringify(config)};

  // Si el script ya está cargado, solo actualiza la configuración.
  if (window.__cera) { window.__cera.setConfig(CONFIG); return; }

  var STYLE_ID = 'cera-filters';
  var cfg = CONFIG;
  var rules = [];

  function compile() {
    rules = [];
    for (var i = 0; i < cfg.rules.length; i++) {
      for (var j = 0; j < cfg.rules[i].paths.length; j++) {
        rules.push({ id: cfg.rules[i].id, re: new RegExp(cfg.rules[i].paths[j]) });
      }
    }
  }

  function notify(filterId, path) {
    try {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'blocked', filterId: filterId, path: path }));
      }
    } catch (e) {}
  }

  function isOwnHost(host) {
    return host === cfg.domain || host.slice(-(cfg.domain.length + 1)) === '.' + cfg.domain;
  }

  // Devuelve el id del filtro que bloquea la URL, o null.
  function blockedBy(href) {
    var url;
    try { url = new URL(href, location.href); } catch (e) { return null; }
    if (!isOwnHost(url.hostname)) return null;
    for (var i = 0; i < rules.length; i++) {
      if (rules[i].re.test(url.pathname)) return rules[i].id;
    }
    return null;
  }

  function ensureStyle() {
    var root = document.head || document.documentElement;
    if (!root) return;
    var el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement('style');
      el.id = STYLE_ID;
      root.appendChild(el);
    }
    if (el.textContent !== cfg.css) el.textContent = cfg.css;
  }

  function hideByText() {
    for (var i = 0; i < cfg.textRules.length; i++) {
      var rule = cfg.textRules[i];
      var els = document.querySelectorAll(rule.selector);
      for (var j = 0; j < els.length; j++) {
        var text = (els[j].textContent || '').trim();
        if (rule.texts.indexOf(text) !== -1) {
          els[j].style.setProperty('display', 'none', 'important');
        }
      }
    }
  }

  // Capas superpuestas (visores): se ocultan una vez y se avisa.
  function blockOverlays() {
    for (var i = 0; i < cfg.overlayRules.length; i++) {
      var rule = cfg.overlayRules[i];
      var els;
      try { els = document.querySelectorAll(rule.selector); } catch (e) { continue; }
      for (var j = 0; j < els.length; j++) {
        var el = els[j];
        // Pausa los vídeos para que no siga sonando debajo.
        var videos = el.querySelectorAll('video');
        for (var k = 0; k < videos.length; k++) { try { videos[k].pause(); videos[k].muted = true; } catch (e) {} }
        if (el.getAttribute('data-cera-blocked')) continue;
        el.setAttribute('data-cera-blocked', '1');
        el.style.setProperty('display', 'none', 'important');
        notify(rule.id, location.pathname + ' (capa)');
      }
    }
  }

  // ¿Bloquea alguna regla de contenido la página actual?
  function blockedByContent() {
    for (var i = 0; i < cfg.pageRules.length; i++) {
      var rule = cfg.pageRules[i];
      var m = new RegExp(rule.path).exec(location.pathname);
      if (!m) continue;
      var selector = rule.selector.replace('$1', m[1] || '');
      try { if (document.querySelector(selector)) return rule.id; } catch (e) {}
    }
    return null;
  }

  // Sale de una página bloqueada: primero hacia atrás (para volver, por
  // ejemplo, a la lupa); si sigue bloqueada, a la portada.
  var redirecting = false;
  function checkLocation() {
    if (redirecting || !isOwnHost(location.hostname)) return;
    var id = blockedBy(location.href) || blockedByContent();
    if (!id) return;
    redirecting = true;
    notify(id, location.pathname);
    var from = location.href;
    if (history.length > 1) {
      history.back();
      setTimeout(function () {
        redirecting = false;
        if (location.href === from || blockedBy(location.href)) {
          redirecting = true;
          location.replace(cfg.homeUrl);
        }
      }, 800);
    } else {
      location.replace(cfg.homeUrl);
    }
  }

  // 2. Cancela clics en enlaces bloqueados (fase de captura, antes que la web).
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a) return;
    var id = blockedBy(a.getAttribute('href'));
    if (id) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      notify(id, a.getAttribute('href'));
    }
  }, true);

  // 3. Navegación SPA.
  ['pushState', 'replaceState'].forEach(function (name) {
    var original = history[name];
    history[name] = function () {
      var result = original.apply(this, arguments);
      onUrlChange();
      return result;
    };
  });
  window.addEventListener('popstate', onUrlChange);

  function onUrlChange() {
    if (cfg.debug && window.ReactNativeWebView) {
      try {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'nav', url: location.href }));
      } catch (e) {}
    }
    checkLocation();
  }

  // Solo con debug: describe los enlaces a publicaciones (href, etiquetas
  // aria, si llevan vídeo) para ver cómo distinguir un reel de una foto.
  var lastTiles = '';
  function dumpTiles() {
    if (!cfg.debug || !window.ReactNativeWebView) return;
    var links = document.querySelectorAll('a[href^="/p/"], a[href*="/reel/"]');
    var tiles = [];
    for (var i = 0; i < links.length && i < 15; i++) {
      var a = links[i];
      var labels = [];
      var labelled = a.querySelectorAll('[aria-label]');
      for (var j = 0; j < labelled.length; j++) labels.push(labelled[j].getAttribute('aria-label'));
      var titles = a.querySelectorAll('svg title');
      for (var k = 0; k < titles.length; k++) labels.push('title:' + titles[k].textContent);
      tiles.push(a.getAttribute('href') + ' | labels=' + JSON.stringify(labels) +
        ' | video=' + !!a.querySelector('video') + ' | svgs=' + a.querySelectorAll('svg').length);
    }
    var key = location.pathname + tiles.join();
    if (key === lastTiles || !tiles.length) return;
    lastTiles = key;
    try {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'tiles', path: location.pathname, tiles: tiles }));
    } catch (e) {}
  }

  // Solo con debug: describe las capas que tapan la pantalla (diálogos,
  // elementos fijos grandes) para saber cómo es el visor de reels.
  var lastOverlays = null; // null: registra también la primera comprobación
  function dumpOverlays() {
    if (!cfg.debug || !window.ReactNativeWebView) return;
    var found = [];
    var all = document.querySelectorAll('body *');
    var minW = window.innerWidth * 0.8, minH = window.innerHeight * 0.6;
    for (var i = 0; i < all.length && found.length < 8; i++) {
      var el = all[i];
      var isDialog = el.getAttribute('role') === 'dialog' || el.getAttribute('aria-modal') === 'true';
      var pos = isDialog ? '' : getComputedStyle(el).position;
      if (!isDialog && pos !== 'fixed') continue;
      var r = el.getBoundingClientRect();
      if (r.width < minW || r.height < minH) continue;
      if (el.parentElement && el.parentElement.closest('[data-cera-dump]')) continue;
      el.setAttribute('data-cera-dump', '1');
      found.push(el.tagName.toLowerCase() +
        ' role=' + el.getAttribute('role') +
        ' aria-modal=' + el.getAttribute('aria-modal') +
        ' aria-label=' + el.getAttribute('aria-label') +
        ' pos=' + (pos || getComputedStyle(el).position) +
        ' video=' + el.querySelectorAll('video').length +
        ' iframe=' + el.querySelectorAll('iframe').length +
        ' blocked=' + !!el.getAttribute('data-cera-blocked'));
    }
    var marks = document.querySelectorAll('[data-cera-dump]');
    for (var m = 0; m < marks.length; m++) marks[m].removeAttribute('data-cera-dump');
    var key = found.join();
    if (key === lastOverlays) return;
    lastOverlays = key;
    try {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'overlays', path: location.pathname, overlays: found }));
    } catch (e) {}
  }

  var ticks = 0;
  function tick() {
    ensureStyle(); hideByText(); blockOverlays(); checkLocation();
    if (++ticks % 6 === 0) { dumpTiles(); dumpOverlays(); } // cada ~3 s
  }

  window.__cera = {
    setConfig: function (next) { cfg = next; compile(); tick(); }
  };

  compile();
  tick();
  document.addEventListener('DOMContentLoaded', tick);
  // Red de seguridad: la web puede rehacer el <head> o cambiar la URL sin avisar.
  setInterval(tick, 500);
})();
true;`;
}
