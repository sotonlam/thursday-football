(function () {
  'use strict';

  var BASE_TEAMS = [
    { key: 'PINK', label: 'Pink', bg: '#ff4fa3' },
    { key: 'WHITE', label: 'White', bg: '#ffffff' },
    { key: 'BLACK', label: 'Black', bg: '#000000' },
    { key: 'BLUE', label: 'Blue', bg: '#2563eb' }
  ];

  var DEFAULT_CUSTOM_PALETTE = [
    { label: 'Green', bg: '#16a34a' },
    { label: 'Yellow', bg: '#facc15' },
    { label: 'Red', bg: '#dc2626' },
    { label: 'Orange', bg: '#f97316' },
    { label: 'Purple', bg: '#7c3aed' },
    { label: 'Cyan', bg: '#06b6d4' },
    { label: 'Gray', bg: '#6b7280' },
    { label: 'Gold', bg: '#d97706' }
  ];

  var customTeamsState = [];
  var lastResult = null;

  var teamCountEl = document.getElementById('teamCount');
  var subtitleEl = document.getElementById('subtitle');
  var customTeamsWrapEl = document.getElementById('customTeamsWrap');
  var customTeamsListEl = document.getElementById('customTeamsList');
  var namesEl = document.getElementById('names');
  var rulesEl = document.getElementById('rules');
  var countEl = document.getElementById('count');
  var drawBtn = document.getElementById('draw');
  var copyBtn = document.getElementById('copy');
  var clearBtn = document.getElementById('clear');
  var pngBtn = document.getElementById('png');
  var errorEl = document.getElementById('error');
  var resultsEl = document.getElementById('results');

  // ---------- Color helpers ----------

  function hexToRgb(hex) {
    var clean = String(hex || '#000000').replace('#', '');
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    var n = parseInt(clean, 16);
    if (isNaN(n)) return { r: 0, g: 0, b: 0 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgbString(hex) {
    var c = hexToRgb(hex);
    return 'rgb(' + c.r + ', ' + c.g + ', ' + c.b + ')';
  }

  function getContrastColors(hex) {
    var c = hexToRgb(hex);
    var lum = (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
    var isLight = lum > 0.62;
    return {
      bg: hex,
      fg: isLight ? '#101010' : '#ffffff',
      line: isLight ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.35)',
      border: lum > 0.88 ? 'rgba(0,0,0,0.25)' : null
    };
  }

  // ---------- Team configuration ----------

  function getTeamCount() {
    var n = parseInt(teamCountEl.value, 10);
    if (isNaN(n)) n = 3;
    return Math.max(2, Math.min(12, n));
  }

  function ensureCustomTeams(extraCount) {
    while (customTeamsState.length < extraCount) {
      var idx = customTeamsState.length;
      var preset = DEFAULT_CUSTOM_PALETTE[idx % DEFAULT_CUSTOM_PALETTE.length];
      customTeamsState.push({
        label: preset.label,
        bg: preset.bg
      });
    }
  }

  function getActiveTeams() {
    var count = getTeamCount();
    var list = [];
    for (var i = 0; i < Math.min(count, BASE_TEAMS.length); i++) {
      var b = BASE_TEAMS[i];
      list.push({
        key: b.key,
        label: b.label,
        style: getContrastColors(b.bg)
      });
    }
    if (count > BASE_TEAMS.length) {
      var extra = count - BASE_TEAMS.length;
      ensureCustomTeams(extra);
      for (var j = 0; j < extra; j++) {
        var ct = customTeamsState[j];
        var label = (ct.label || '').trim() || ('Team ' + (BASE_TEAMS.length + j + 1));
        list.push({
          key: 'CUSTOM_' + (j + 1),
          label: label,
          style: getContrastColors(ct.bg)
        });
      }
    }
    return list;
  }

  function updateSubtitle() {
    var teams = getActiveTeams();
    subtitleEl.textContent =
      'Paste your list of names, then press Draw. Teams: ' +
      teams.map(function (t) { return t.label; }).join(', ') + '.';
  }

  function renderCustomTeamInputs() {
    var count = getTeamCount();
    var extra = count - BASE_TEAMS.length;
    customTeamsListEl.innerHTML = '';

    if (extra <= 0) {
      customTeamsWrapEl.hidden = true;
      updateSubtitle();
      return;
    }

    ensureCustomTeams(extra);
    customTeamsWrapEl.hidden = false;

    for (var i = 0; i < extra; i++) {
      (function (idx) {
        var row = document.createElement('div');
        row.className = 'custom-team-row';

        var title = document.createElement('span');
        title.textContent = 'Team ' + (BASE_TEAMS.length + idx + 1);

        var nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.value = customTeamsState[idx].label;
        nameInput.placeholder = 'Color name (e.g. Green)';
        nameInput.addEventListener('input', function () {
          customTeamsState[idx].label = nameInput.value;
          updateSubtitle();
        });

        var colorInput = document.createElement('input');
        colorInput.type = 'color';
        colorInput.value = customTeamsState[idx].bg;

        var rgbEl = document.createElement('span');
        rgbEl.className = 'rgb-readout';
        rgbEl.textContent = rgbString(customTeamsState[idx].bg);

        colorInput.addEventListener('input', function () {
          customTeamsState[idx].bg = colorInput.value;
          rgbEl.textContent = rgbString(colorInput.value);
        });

        row.appendChild(title);
        row.appendChild(nameInput);
        row.appendChild(colorInput);
        row.appendChild(rgbEl);
        customTeamsListEl.appendChild(row);
      })(i);
    }

    updateSubtitle();
  }

  teamCountEl.addEventListener('input', renderCustomTeamInputs);
  teamCountEl.addEventListener('change', function () {
    teamCountEl.value = String(getTeamCount());
    renderCustomTeamInputs();
  });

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
  // so team sizes differ by at most 1 and extra players don't always land in Team 1.
  function drawTeams(rawText) {
    var activeTeams = getActiveTeams();
    var names = parseNames(rawText);
    if (names.length < activeTeams.length) {
      throw new Error('Add at least ' + activeTeams.length + ' names.');
    }

    for (var i = names.length - 1; i > 0; i--) {
      var j = randInt(i + 1);
      var tmp = names[i];
      names[i] = names[j];
      names[j] = tmp;
    }

    var teams = {};
    activeTeams.forEach(function (t) { teams[t.key] = []; });

    var offset = randInt(activeTeams.length);
    names.forEach(function (name, idx) {
      teams[activeTeams[(idx + offset) % activeTeams.length].key].push(name);
    });

    return { activeTeams: activeTeams, teams: teams, total: names.length };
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

    var activeTeams = res.activeTeams;
    var gridCols = activeTeams.length <= 4 ? activeTeams.length : Math.min(4, Math.ceil(activeTeams.length / 2));

    var grid = document.createElement('div');
    grid.className = 'teams';
    grid.style.setProperty('--cols', String(gridCols));

    activeTeams.forEach(function (team) {
      var members = res.teams[team.key] || [];
      var card = document.createElement('section');
      card.className = 'team';
      card.style.background = team.style.bg;
      card.style.color = team.style.fg;
      card.style.setProperty('--team-line', team.style.line);
      if (team.style.border) {
        card.style.border = '2px solid ' + team.style.border;
      }

      var head = document.createElement('div');
      head.className = 'team-head';
      var nameSpan = document.createElement('span');
      nameSpan.className = 'team-name';
      nameSpan.textContent = team.label;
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
    var rows = Math.max.apply(null, activeTeams.map(function (t) { return res.teams[t.key].length; }));
    var ordered = [];
    for (var r = 0; r < rows; r++) {
      activeTeams.forEach(function (t, ci) {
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
    var text = lastResult.activeTeams.map(function (t) {
      return t.label.toUpperCase() + ' (' + lastResult.teams[t.key].length + ')\n' +
             lastResult.teams[t.key].join('\n');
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

  var FONT = "'Archivo', Arial, Helvetica, sans-serif";

  // Truncate long names with an ellipsis so they stay inside the card
  function fit(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    var t = text;
    while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }

  // Word-wrap ground rules lines to fit within maxW
  function wrapText(ctx, text, maxW) {
    var words = text.split(/\s+/);
    var lines = [];
    var line = '';
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line);
        line = words[i];
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function buildPng(res, done) {
    var activeTeams = res.activeTeams;
    var count = activeTeams.length;
    var cols = count <= 4 ? count : Math.min(4, Math.ceil(count / 2));
    var teamRows = Math.ceil(count / cols);

    var scale = 2; // 2x for sharp output
    var W = cols >= 4 ? 1200 : 1000;
    var pad = 16, gap = 12;
    var colW = (W - pad * 2 - gap * (cols - 1)) / cols;
    var cardHead = 90, rowH = 44, cardPad = 24;

    // Measure ground rules header
    var measureCanvas = document.createElement('canvas');
    var mCtx = measureCanvas.getContext('2d');
    var rawRules = (rulesEl.value || '').split(/\r?\n/).map(function (l) {
      return l.trim();
    }).filter(Boolean);

    mCtx.font = '600 20px ' + FONT;
    var wrappedRuleLines = [];
    var rulesInnerW = W - pad * 2 - 40;
    rawRules.forEach(function (r) {
      wrapText(mCtx, r, rulesInnerW).forEach(function (wl) {
        wrappedRuleLines.push(wl);
      });
    });

    var rulesH = wrappedRuleLines.length ? (56 + wrappedRuleLines.length * 28 + 18) : 0;
    var gridStartY = pad + (rulesH ? rulesH + gap : 0);

    var maxMembers = Math.max.apply(null, activeTeams.map(function (t) { return res.teams[t.key].length; }));
    var cardH = cardHead + maxMembers * rowH + cardPad;
    var H = gridStartY + teamRows * cardH + (teamRows - 1) * gap + pad;

    var c = document.createElement('canvas');
    c.width = W * scale;
    c.height = H * scale;
    var ctx = c.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Draw ground rules box at the top
    if (wrappedRuleLines.length) {
      ctx.fillStyle = '#f6f6f7';
      ctx.fillRect(pad, pad, W - pad * 2, rulesH);
      ctx.strokeStyle = '#101010';
      ctx.lineWidth = 2;
      ctx.strokeRect(pad + 1, pad + 1, W - pad * 2 - 2, rulesH - 2);

      ctx.fillStyle = '#101010';
      ctx.font = '900 24px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText('GROUND RULES', pad + 20, pad + 36);

      ctx.font = '600 20px ' + FONT;
      wrappedRuleLines.forEach(function (line, idx) {
        ctx.fillText(line, pad + 20, pad + 66 + idx * 28);
      });
    }

    // Draw team cards
    activeTeams.forEach(function (team, i) {
      var colIdx = i % cols;
      var rowIdx = Math.floor(i / cols);
      var x = pad + colIdx * (colW + gap);
      var y = gridStartY + rowIdx * (cardH + gap);
      var col = team.style;
      var members = res.teams[team.key];

      ctx.fillStyle = col.bg;
      ctx.fillRect(x, y, colW, cardH);
      if (col.border) {
        ctx.strokeStyle = col.border;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, colW - 2, cardH - 2);
      }

      ctx.fillStyle = col.fg;
      ctx.font = '900 40px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText(fit(ctx, team.label.toUpperCase(), colW - cardPad * 2 - 50), x + cardPad, y + 56);

      ctx.font = '700 32px ' + FONT;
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
          window.open(canvas.toDataURL('image/png'), '_blank');
        }
      });
    });
  });

  renderCustomTeamInputs();
  updateCount();
})();