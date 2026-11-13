(function () {
  'use strict';

  var TEAM_ORDER = ['PINK', 'WHITE', 'BLACK'];
  var LABELS = { PINK: 'Pink', WHITE: 'White', BLACK: 'Black' };
  var lastResult = null;

  var namesEl = document.getElementById('names');
  var countEl = document.getElementById('count');
  var drawBtn = document.getElementById('draw');
  var copyBtn = document.getElementById('copy');
  var clearBtn = document.getElementById('clear');
  var pngBtn = document.getElementById('png');
  var errorEl = document.getElementById('error');
  var resultsEl = document.getElementById('results');

  // ---------- Parsing & drawing (runs fully in the browser) ----------

  // Split by new line, comma, semicolon or tab; trim, collapse spaces, drop case-insensitive duplicates.
  function parseNames(text) {
    var seen = {};
    return String(text || '').split(/[\n\r,;\t]+/).map(function (n) {
      return n.trim().replace(/\s+/g, ' ');
    }).filter(function (n) {
      var k = n.toLowerCase();
      if (!n || seen[k]) return false;
      seen[k] = true;
      return true;
    });
  }

  // Uniform random integer in [0, max) using the Web Crypto API when available.
  function randInt(max) {
    if (window.crypto && window.crypto.getRandomValues) {
      var limit = Math.floor(0x100000000 / max) * max;
      var buf = new Uint32Array(1);
      do { window.crypto.getRandomValues(buf); } while (buf[0] >= limit);
      return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  // Fisher-Yates shuffle, then round-robin from a random starting team
  // so team sizes differ by at most 1 and the extra people don't always land in PINK.
  function drawTeams(rawText) {
    var names = parseNames(rawText);
    if (names.length < TEAM_ORDER.length) {
      throw new Error('Add at least ' + TEAM_ORDER.length + ' names.');
    }

    for (var i = names.length - 1; i > 0; i--) {
      var j = randInt(i + 1);
      var tmp = names[i];
      names[i] = names[j];
      names[j] = tmp;
    }

    var teams = {};
    TEAM_ORDER.forEach(function (t) { teams[t] = []; });

    var offset = randInt(TEAM_ORDER.length);
    names.forEach(function (name, idx) {
      teams[TEAM_ORDER[(idx + offset) % TEAM_ORDER.length]].push(name);
    });

    return { teams: teams, total: names.length };
  }

  // ---------- UI ----------

  function updateCount() {
    var n = parseNames(namesEl.value).length;
    countEl.textContent = n + (n === 1 ? ' name' : ' names');
  }
  namesEl.addEventListener('input', updateCount);

  clearBtn.addEventListener('click', function () {
    namesEl.value = '';
    errorEl.textContent = '';
    resultsEl.innerHTML = '<div class="placeholder">Teams will appear here.</div>';
    copyBtn.hidden = true;
    pngBtn.hidden = true;
    drawBtn.textContent = 'Draw teams';
    lastResult = null;
    updateCount();
    namesEl.focus();
  });

  drawBtn.addEventListener('click', function () {
    errorEl.textContent = '';
    try {
      var res = drawTeams(namesEl.value);
      render(res);
      drawBtn.textContent = 'Redraw';
    } catch (err) {
      errorEl.textContent = (err && err.message ? err.message : String(err)).replace(/^Error:\s*/, '');
    }
  });

  function render(res) {
    lastResult = res;
    copyBtn.hidden = false;
    pngBtn.hidden = false;
    resultsEl.innerHTML = '';

    var grid = document.createElement('div');
    grid.className = 'teams';

    TEAM_ORDER.forEach(function (key) {
      var members = res.teams[key] || [];
      var card = document.createElement('section');
      card.className = 'team ' + key;

      var head = document.createElement('div');
      head.className = 'team-head';
      var nameSpan = document.createElement('span');
      nameSpan.className = 'team-name';
      nameSpan.textContent = LABELS[key];
      var sizeSpan = document.createElement('span');
      sizeSpan.className = 'team-size';
      sizeSpan.textContent = members.length;
      head.appendChild(nameSpan);
      head.appendChild(sizeSpan);
      card.appendChild(head);

      var ul = document.createElement('ul');
      members.forEach(function (m) {
        var li = document.createElement('li');
        li.textContent = m;
        ul.appendChild(li);
      });
      card.appendChild(ul);
      grid.appendChild(card);
    });

    resultsEl.appendChild(grid);

    // Reveal names one by one, row by row
    var rows = Math.max.apply(null, TEAM_ORDER.map(function (k) { return res.teams[k].length; }));
    var ordered = [];
    for (var r = 0; r < rows; r++) {
      TEAM_ORDER.forEach(function (k, ci) {
        var li = grid.children[ci].querySelectorAll('li')[r];
        if (li) ordered.push(li);
      });
    }
    var step = Math.min(120, 2400 / Math.max(ordered.length, 1));
    ordered.forEach(function (li, i) {
      setTimeout(function () { li.classList.add('in'); }, i * step);
    });
  }

  // ---------- Copy ----------

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy') ? resolve() : reject(new Error('copy failed'));
      } catch (e) {
        reject(e);
      }
      document.body.removeChild(ta);
    });
  }

  copyBtn.addEventListener('click', function () {
    if (!lastResult) return;
    var text = TEAM_ORDER.map(function (k) {
      return LABELS[k].toUpperCase() + ' (' + lastResult.teams[k].length + ')\n' +
             lastResult.teams[k].join('\n');
    }).join('\n\n');

    copyText(text).then(function () {
      copyBtn.textContent = 'Copied';
    }, function () {
      copyBtn.textContent = 'Copy failed';
    }).then(function () {
      setTimeout(function () { copyBtn.textContent = 'Copy results'; }, 1500);
    });
  });

  // ---------- PNG export (pure canvas, no external libraries) ----------

  var COLORS = {
    PINK:  { bg: '#ff4fa3', fg: '#101010', line: 'rgba(0,0,0,0.25)', border: null },
    WHITE: { bg: '#ffffff', fg: '#101010', line: 'rgba(0,0,0,0.25)', border: 'rgba(0,0,0,0.25)' },
    BLACK: { bg: '#000000', fg: '#ffffff', line: 'rgba(255,255,255,0.35)', border: null }
  };
  var FONT = "'Archivo', Arial, Helvetica, sans-serif";

  // Truncate long names with an ellipsis so they stay inside the card
  function fit(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    var t = text;
    while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }

  function buildPng(res, done) {
    var scale = 2; // 2x for sharp output
    var W = 1000, pad = 10, gap = 10;
    var colW = (W - pad * 2 - gap * 2) / 3;
    var headH = 10, cardHead = 90, rowH = 44, cardPad = 24;
    var rows = Math.max.apply(null, TEAM_ORDER.map(function (k) { return res.teams[k].length; }));
    var cardH = cardHead + rows * rowH + cardPad;
    var H = headH + cardH + pad;

    var c = document.createElement('canvas');
    c.width = W * scale;
    c.height = H * scale;
    var ctx = c.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    TEAM_ORDER.forEach(function (key, i) {
      var x = pad + i * (colW + gap);
      var y = headH;
      var col = COLORS[key];
      var members = res.teams[key];

      ctx.fillStyle = col.bg;
      ctx.fillRect(x, y, colW, cardH);
      if (col.border) {
        ctx.strokeStyle = col.border;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, colW - 2, cardH - 2);
      }

      ctx.fillStyle = col.fg;
      ctx.font = '900 44px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText(LABELS[key].toUpperCase(), x + cardPad, y + 56);

      ctx.font = '700 35px ' + FONT;
      ctx.textAlign = 'right';
      ctx.fillText(String(members.length), x + colW - cardPad, y + 56);
      ctx.textAlign = 'left';

      members.forEach(function (name, r) {
        var ry = y + cardHead + r * rowH;
        ctx.strokeStyle = col.line;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + cardPad, ry + 0.5);
        ctx.lineTo(x + colW - cardPad, ry + 0.5);
        ctx.stroke();

        ctx.fillStyle = col.fg;
        ctx.font = '600 22px ' + FONT;
        ctx.fillText(fit(ctx, name, colW - cardPad * 2), x + cardPad, ry + 30);
      });
    });

    c.toBlob(function (blob) { done(blob, c); }, 'image/png');
  }

  pngBtn.addEventListener('click', function () {
    if (!lastResult) return;
    errorEl.textContent = '';
    pngBtn.disabled = true;

    var ready = (document.fonts && document.fonts.load)
      ? document.fonts.load('900 44px Archivo').catch(function () {})
      : Promise.resolve();

    ready.then(function () {
      buildPng(lastResult, function (blob, canvas) {
        pngBtn.disabled = false;
        if (!blob) {
          errorEl.textContent = 'Could not create the image.';
          return;
        }
        var stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
        var filename = 'team-draw-' + stamp + '.png';
        try {
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        } catch (e) {
          // Fallback: open image in a new tab so it can be saved manually
          window.open(canvas.toDataURL('image/png'), '_blank');
        }
      });
    });
  });

  updateCount();
})();
