/* family.js: small helpers shared by the hub and the gift apps. No dependencies. */
(function () {
  'use strict';

  // Saved values. Storage can throw (private browsing, storage full, blocked), so every call is guarded.
  var PREFIX = 'family:';
  var store = {
    get: function (key, fallback) {
      try {
        var raw = window.localStorage.getItem(PREFIX + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { window.localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; }
      catch (e) { return false; }
    },
    remove: function (key) {
      try { window.localStorage.removeItem(PREFIX + key); } catch (e) { /* ignore */ }
    }
  };

  // Run fn once the page is parsed.
  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  // Shorthand for querySelector.
  function $(sel, root) { return (root || document).querySelector(sel); }

  // Build an element: el('p', { className: 'x', text: 'hi' }, [children]).
  function el(tag, props, children) {
    var node = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      if (k === 'text') node.textContent = props[k];
      else if (k === 'attrs') Object.keys(props.attrs).forEach(function (a) { node.setAttribute(a, props.attrs[a]); });
      else node[k] = props[k];
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }

  // Gift card intro. Shows the <dialog> the first time, remembers when it is dismissed,
  // and lets any element with [data-gift-open] show it again.
  function giftCard(opts) {
    opts = opts || {};
    var dialog = typeof opts.dialog === 'string' ? $(opts.dialog) : (opts.dialog || $('.fam-gift'));
    if (!dialog) return;
    var key = 'gift-seen:' + (opts.key || location.pathname);

    // A note that still has [placeholder] text stays hidden, along with its "read again" buttons,
    // until a real message is written in.
    if (/\[[^\]]*\]/.test(dialog.textContent)) {
      document.querySelectorAll('[data-gift-open]').forEach(function (b) { b.hidden = true; b.style.display = 'none'; });
      return;
    }

    function open() {
      if (typeof dialog.showModal === 'function') {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    }
    function close() {
      store.set(key, true);
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }

    dialog.querySelectorAll('[data-gift-close]').forEach(function (b) { b.addEventListener('click', close); });
    dialog.addEventListener('cancel', function () { store.set(key, true); }); // Escape key
    document.querySelectorAll('[data-gift-open]').forEach(function (b) { b.addEventListener('click', open); });

    if (!store.get(key, false) || opts.always) open();
  }

  window.Family = { store: store, ready: ready, $: $, el: el, giftCard: giftCard };
})();
