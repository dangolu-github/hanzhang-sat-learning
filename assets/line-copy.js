(function () {
  'use strict';
  if (document.getElementById('line-copy-style')) return;
  window.__lineCopy = 1;
  var NUM = '.ln,.lnm,.lnum,.line-number,.ann-tag,sup,script,style,[data-nocopy],[aria-hidden="true"]';
  var ROW = '.line,.poem-line,.pl,.lr';
  var LN = '.ln,.lnm,.lnum,.line-number';
  var css = document.createElement('style');
  css.id = 'line-copy-style';
  css.textContent = '.ln,.lnm,.lnum,.line-number{-webkit-user-select:none;user-select:none}' +
    '.lc-fit>.poem-line{align-items:baseline}.lc-fit>.poem-line>span:last-child{padding-left:.7em;text-indent:-.7em}' +
    '.lc-measure>.poem-line,.lc-measure .lined>.line{white-space:nowrap!important}' +
    '@media screen{.lc-fit.lc-sized:not(.print-lines-measure)>.poem-line,.lc-fit.lc-sized .lined{font-size:var(--lc-fs)!important}}';
  (document.head || document.documentElement).appendChild(css);

  function verse(container) {
    if (container.__lcVerse != null) return container.__lcVerse;
    var v = !!(container.closest && container.closest('.poem,[data-verse]'));
    if (!v) {
      var rows = [].filter.call(container.children, function (n) { return n.matches && n.matches(ROW); });
      var caps = rows.filter(function (r) { var t = text(r).replace(/^[\s"“‘'(\[]+/, ''); return /^[A-Z]/.test(t); }).length;
      v = rows.length >= 4 && caps / rows.length >= 0.75;
    }
    container.__lcVerse = v;
    return v;
  }
  function text(el) {
    var out = '';
    (function walk(n) {
      for (var c = n.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) out += c.data;
        else if (c.nodeType === 1 && !c.matches(NUM)) walk(c);
      }
    })(el);
    return out;
  }
  function sameParagraph(a, b) {
    if (a.parentNode !== b.parentNode) return false;
    for (var n = b.previousSibling; n && n !== a; n = n.previousSibling) {
      if (n.nodeType === 1 && !(n.matches(ROW))) return false;
      if (n.nodeType === 3 && /\S/.test(n.data)) return false;
    }
    return n === a;
  }
  var blockCache;
  function blockOf(el, root) {
    for (var n = el; n && n !== root.parentNode; n = n.parentNode) {
      if (n.nodeType !== 1) continue;
      if (blockCache.has(n)) return blockCache.get(n);
      var d = getComputedStyle(n).display;
      if (d !== 'inline' && d !== 'inline-block' && d !== 'contents') { blockCache.set(n, n); return n; }
    }
    return root;
  }
  function plain(range) {
    var root = range.commonAncestorContainer;
    if (root.nodeType !== 1) root = root.parentNode;
    var touches = root.closest(ROW) || root.closest(LN) || [].some.call(root.querySelectorAll(ROW + ',' + LN), function (r) { return range.intersectsNode(r); });
    if (!touches) return null;
    blockCache = new Map();
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), node, out = '', prev = null;
    while ((node = walker.nextNode())) {
      if (!range.intersectsNode(node)) continue;
      var host = node.parentNode;
      if (host.closest(NUM) || !host.getClientRects().length) continue;
      var t = node.data;
      if (node === range.endContainer) t = t.slice(0, range.endOffset);
      if (node === range.startContainer) t = t.slice(range.startOffset);
      t = t.replace(/\s+/g, ' ');
      if (!t) continue;
      var row = host.closest(ROW), unit = row && root.contains(row) ? row : blockOf(host, root);
      if (!/\S/.test(t) && (!prev || unit !== prev.unit)) continue;
      if (prev && unit !== prev.unit) {
        out = out.replace(/ +$/, '');
        t = t.replace(/^ +/, '');
        var sep;
        if (prev.row && row && sameParagraph(prev.unit, unit)) sep = verse(unit.parentNode) ? '\n' : (/[A-Za-z]-$/.test(out) && /^[a-z]/.test(t) ? '' : ' ');
        else sep = prev.row || row || (prev.unit.tagName === 'P' && unit.tagName === 'P') ? '\n\n' : '\n';
        if (out) out += sep;
      }
      out += t;
      prev = { unit: unit, row: !!(row && root.contains(row)) };
    }
    return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  document.addEventListener('copy', function (ev) {
    var sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount || !ev.clipboardData) return;
    var t = plain(sel.getRangeAt(0));
    if (t == null) return;
    ev.clipboardData.setData('text/plain', t);
    ev.preventDefault();
  });

  function rowsOf(box) { return [].slice.call(box.querySelectorAll(':scope>.poem-line,.lined>.line')); }
  function fit(box) {
    var w = box.clientWidth;
    if (!w || box.__lcW === w) return;
    box.__lcW = w;
    var rows = rowsOf(box);
    if (!rows.length) return;
    box.classList.remove('lc-sized');
    box.style.removeProperty('--lc-fs');
    box.classList.add('lc-measure');
    var size = parseFloat(getComputedStyle(rows[0]).fontSize) || 15;
    function need() { return Math.max.apply(null, rows.map(function (r) { return r.scrollWidth / Math.max(1, r.clientWidth); })); }
    var n = need(), fs = size;
    if (n > 1.001) {
      fs = Math.floor(size / n * 10) / 10;
      for (var i = 0; i < 6 && fs >= 13; i++) {
        box.style.setProperty('--lc-fs', fs + 'px');
        box.classList.add('lc-sized');
        if (need() <= 1.001) break;
        fs = Math.round((fs - 0.3) * 10) / 10;
      }
      if (fs < 13 || need() > 1.001) { box.classList.remove('lc-sized'); box.style.removeProperty('--lc-fs'); }
    }
    box.classList.remove('lc-measure');
  }
  var ro = window.ResizeObserver ? new ResizeObserver(function (es) { es.forEach(function (e) { fit(e.target); }); }) : null;
  function inked() {
    return !!document.querySelector('#ink-stage,#readonly-ink,#html-ink-data-v2,script[data-paper-launch],.ink-layer') ||
      [].some.call(document.querySelectorAll('style'), function (s) { return s.textContent.indexOf('.ink-layer{') >= 0; });
  }
  function scan() {
    if (inked()) return;
    document.querySelectorAll('.reading-passage.lined,.reading-passage.poem,.source-reading,.punit,.passage').forEach(function (box) {
      if (box.__lcOn || !rowsOf(box).length) return;
      box.__lcOn = 1;
      box.classList.add('lc-fit');
      if (ro) ro.observe(box); else fit(box);
    });
  }
  function start() {
    scan();
    if (window.MutationObserver) new MutationObserver(function () { scan(); }).observe(document.body, { childList: true, subtree: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { document.querySelectorAll('.lc-fit').forEach(function (b) { b.__lcW = 0; fit(b); }); });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
