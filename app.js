/* Yönetici Akademi Çalışma Platformu — özet + kısa özet (TTS), 3 turlu iki quiz (zor + orta), akıl kartları */
(function () {
  'use strict';

  var CHAPTERS = window.CHAPTERS || [];
  var QUIZ = window.QUIZ || [];
  var QUIZ2 = window.QUIZ2 || [];
  var CARDS = window.CARDS || [];
  var LETTERS = ['A', 'B', 'C', 'D', 'E'];
  var MAX_ROUND = 3;

  function chapterOf(n) {
    for (var i = 0; i < CHAPTERS.length; i++) if (CHAPTERS[i].n === n) return CHAPTERS[i];
    return null;
  }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ── İçindekiler ──────────────────────────────────────────── */
  function buildToc(rootId, secPrefix) {
    var root = document.getElementById(rootId);
    if (!root) return;
    var sums = root.querySelectorAll(':scope > section');
    if (!sums.length) return;
    var toc = el('div', 'toc', '<h3>İçindekiler</h3>');
    var ol = el('ol');
    sums.forEach(function (s, i) {
      var h2 = s.querySelector('h2');
      if (!h2) return;
      s.id = secPrefix + '-' + i;
      var pages = s.getAttribute('data-pages') || '';
      var title = h2.textContent.replace(/\(s\.[^)]*\)/, '').trim();
      var li = el('li');
      li.innerHTML = '<a href="#' + secPrefix + '-' + i + '">' + esc(title) + '</a> <span class="pg">(s. ' + esc(pages) + ')</span>';
      ol.appendChild(li);
    });
    toc.appendChild(ol);
    root.insertBefore(toc, root.firstChild);
  }

  /* ── Sesli okuma (TTS) — her özet sekmesi için ayrı örnek ── */
  function createTTS(rootId, prefix) {
    var synth = window.speechSynthesis;
    var blocks = [];
    var idx = -1;
    var playing = false;
    var paused = false;
    var rate = 1;
    var voice = null;
    var statusEl, btnPlay, btnPause, btnStop;

    function collectBlocks() {
      blocks = [];
      var root = document.getElementById(rootId);
      if (!root) return;
      var nodes = root.querySelectorAll('h2, h3, h4, p, li, tr');
      nodes.forEach(function (n) {
        if (n.closest('.toc')) return;
        var text;
        if (n.tagName === 'TR') {
          var cells = [];
          n.querySelectorAll('th, td').forEach(function (c) { cells.push(c.textContent.trim()); });
          text = cells.join('. ');
        } else if (n.tagName === 'LI' && n.querySelector('li')) {
          var clone = n.cloneNode(true);
          clone.querySelectorAll('ul, ol').forEach(function (u) { u.remove(); });
          text = clone.textContent;
        } else {
          text = n.textContent;
        }
        text = text.replace(/\s+/g, ' ').trim();
        if (text.length > 1) blocks.push({ node: n, text: text });
      });
    }

    function trVoices() {
      if (!synth || !synth.getVoices) return [];
      return synth.getVoices().filter(function (v) { return /^tr/i.test(v.lang); });
    }

    function populateVoices() {
      var sel = document.getElementById(prefix + '-voice');
      if (!sel) return;
      var vs = trVoices();
      sel.innerHTML = '';
      if (!vs.length) {
        sel.appendChild(new Option('Sistem varsayılanı', ''));
        return;
      }
      vs.forEach(function (v, i) { sel.appendChild(new Option(v.name, String(i))); });
      var def = vs.findIndex(function (v) { return /yelda|google/i.test(v.name); });
      sel.value = String(def >= 0 ? def : 0);
      voice = vs[def >= 0 ? def : 0];
    }

    function highlight(i) {
      blocks.forEach(function (b) { b.node.classList.remove('tts-active'); });
      if (i >= 0 && blocks[i]) {
        blocks[i].node.classList.add('tts-active');
        blocks[i].node.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }

    function speakFrom(i) {
      if (i >= blocks.length) { stop(); return; }
      idx = i;
      highlight(i);
      var u = new SpeechSynthesisUtterance(blocks[i].text);
      u.lang = 'tr-TR';
      u.rate = rate;
      if (voice) u.voice = voice;
      u.onend = function () { if (playing && !paused) speakFrom(idx + 1); };
      u.onerror = function () { if (playing && !paused) speakFrom(idx + 1); };
      synth.speak(u);
      updateUI();
    }

    function play(fromIdx) {
      if (!synth) { alert('Tarayıcınız sesli okumayı desteklemiyor.'); return; }
      stopAllTTS();
      if (!blocks.length) collectBlocks();
      playing = true; paused = false;
      speakFrom(typeof fromIdx === 'number' ? fromIdx : 0);
    }
    function pause() {
      if (!playing) return;
      if (!paused) { paused = true; synth.pause(); }
      else { paused = false; synth.resume(); }
      updateUI();
    }
    function stop(silent) {
      playing = false; paused = false; idx = -1;
      if (synth) synth.cancel();
      blocks.forEach(function (b) { b.node.classList.remove('tts-active'); });
      if (!silent) updateUI();
    }
    function updateUI() {
      if (!statusEl) return;
      if (playing) {
        statusEl.textContent = paused ? 'Duraklatıldı' : ('Okunuyor… (' + (idx + 1) + '/' + blocks.length + ')');
        btnPause.disabled = false; btnStop.disabled = false;
        btnPause.textContent = paused ? '▶ Devam' : '⏸ Duraklat';
        btnPlay.textContent = '⏮ Baştan';
      } else {
        statusEl.textContent = '';
        btnPause.disabled = true; btnStop.disabled = true;
        btnPause.textContent = '⏸ Duraklat';
        btnPlay.textContent = '▶ Sesli Oku';
      }
    }

    function init() {
      statusEl = document.getElementById(prefix + '-status');
      btnPlay = document.getElementById(prefix + '-play');
      btnPause = document.getElementById(prefix + '-pause');
      btnStop = document.getElementById(prefix + '-stop');
      if (!btnPlay) return;
      if (!synth) {
        var bar = btnPlay.closest('.tts-bar');
        if (bar) bar.style.display = 'none';
        return;
      }
      collectBlocks();
      btnPlay.addEventListener('click', function () { play(0); });
      btnPause.addEventListener('click', pause);
      btnStop.addEventListener('click', function () { stop(); });
      document.getElementById(prefix + '-rate').addEventListener('change', function (e) {
        rate = parseFloat(e.target.value);
        if (playing && !paused) { var i = idx; synth.cancel(); speakFrom(i); }
      });
      document.getElementById(prefix + '-voice').addEventListener('change', function (e) {
        var vs = trVoices();
        voice = vs[parseInt(e.target.value, 10)] || null;
        if (playing && !paused) { var i = idx; synth.cancel(); speakFrom(i); }
      });
      populateVoices();
      if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = populateVoices;

      // Başlıklara "buradan oku" düğmesi
      document.querySelectorAll('#' + rootId + ' h2, #' + rootId + ' h3').forEach(function (h) {
        if (h.closest('.toc')) return;
        var b = el('button', 'sec-play', '▶');
        b.title = 'Buradan sesli oku';
        b.addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (!blocks.length) collectBlocks();
          for (var i = 0; i < blocks.length; i++) {
            if (blocks[i].node === h) { play(i); return; }
          }
        });
        h.appendChild(b);
      });
      updateUI();
      window.addEventListener('beforeunload', function () { if (synth) synth.cancel(); });
    }
    return { init: init, stop: stop };
  }

  var ttsInstances = [];
  function stopAllTTS() {
    ttsInstances.forEach(function (t) { try { t.stop(); } catch (e) {} });
    if (window.speechSynthesis) window.speechSynthesis.cancel();
  }

  /* ── Sekmeler ─────────────────────────────────────────────── */
  var tabs = document.querySelectorAll('.tab');
  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      tabs.forEach(function (x) { x.classList.remove('active'); });
      t.classList.add('active');
      document.querySelectorAll('.tabpane').forEach(function (p) { p.classList.remove('active'); });
      document.getElementById('tab-' + t.dataset.tab).classList.add('active');
      stopAllTTS();
      window.scrollTo({ top: 0 });
      document.body.classList.toggle('quiz-open', t.dataset.tab === 'quiz' || t.dataset.tab === 'quiz2');
      syncAllQuizBars();
    });
  });

  /* ── Quiz — fabrika: Quiz 1 (zor) ve Quiz 2 (orta) aynı 3 turlu mantığı paylaşır ── */
  var quizApps = [];
  function syncAllQuizBars() {
    quizApps.forEach(function (a) { a.sync(); });
  }

  function createQuizApp(cfg) {
    var DATA = cfg.data || [];
    var state = null;

    function freshState() {
      return {
        round: 1,
        activeIds: DATA.map(function (q) { return q.id; }),
        answers: {},
        finished: false,
        history: []
      };
    }
    function loadState() {
      try {
        var s = JSON.parse(localStorage.getItem(cfg.lsKey));
        if (s && Array.isArray(s.activeIds) && s.round >= 1) return s;
      } catch (e) {}
      return freshState();
    }
    function saveState() {
      try { localStorage.setItem(cfg.lsKey, JSON.stringify(state)); } catch (e) {}
    }
    function qById(id) {
      for (var i = 0; i < DATA.length; i++) if (DATA[i].id === id) return DATA[i];
      return null;
    }
    function answeredCount() {
      var n = 0;
      state.activeIds.forEach(function (id) {
        if (state.answers[id] !== undefined) n++;
      });
      return n;
    }

    function render() {
      var app = document.getElementById(cfg.appId);
      app.innerHTML = '';
      var st = state;

      // Üst şerit
      var head = el('div', 'quiz-head');
      head.appendChild(el('span', 'chip round', 'Tur <b>&nbsp;' + st.round + ' / ' + MAX_ROUND + '</b>'));
      if (cfg.levelLabel) head.appendChild(el('span', 'chip', cfg.levelLabel));
      head.appendChild(el('span', 'chip', st.activeIds.length + ' soru' +
        (st.round > 1 ? '&nbsp;<span class="muted">(önceki turun yanlışları)</span>' : '')));
      head.appendChild(el('div', 'spacer'));
      var resetBtn = el('button', 'btn danger', '↺ Testi Sıfırla');
      resetBtn.addEventListener('click', function () {
        if (confirm('Test sıfırlansın mı? Tüm cevaplar ve tur geçmişi silinecek, 1. turdan yeniden başlayacaksın.')) {
          state = freshState();
          saveState();
          render();
          window.scrollTo({ top: 0 });
        }
      });
      head.appendChild(resetBtn);
      app.appendChild(head);

      // Sonuç paneli (bitmişse)
      if (st.finished) app.appendChild(buildResultPanel());

      // Sorular
      st.activeIds.forEach(function (id, pos) {
        var q = qById(id);
        if (!q) return;
        var ch = chapterOf(q.chapter);
        var sel = st.answers[id];
        var isWrong = st.finished && sel !== q.correct;
        var isRight = st.finished && sel === q.correct;

        var card = el('div', 'qcard' + (isRight ? ' correct' : '') + (isWrong ? ' wrong' : ''));
        card.id = cfg.prefix + '-' + id;

        var meta = el('div', 'qmeta');
        meta.appendChild(el('span', 'qnum', 'Soru ' + (pos + 1) + ' <span style="color:var(--text-3);font-weight:400">/ ' + st.activeIds.length + '</span>'));
        if (ch) meta.appendChild(el('span', 'qtag', ch.n + '. Bölüm — ' + esc(ch.title)));
        if (st.finished) {
          meta.appendChild(el('span', 'qres ' + (isRight ? 'ok' : 'err'),
            isRight ? '✓ Doğru' : (sel === undefined ? '✗ Boş' : '✗ Yanlış')));
        }
        card.appendChild(meta);
        card.appendChild(el('div', 'qtext', esc(q.q)));

        var opts = el('div', 'opts');
        q.options.forEach(function (opt, oi) {
          var b = el('button', 'opt');
          b.type = 'button';
          b.innerHTML = '<span class="letter">' + LETTERS[oi] + '</span><span>' + esc(opt) + '</span>';
          if (!st.finished) {
            if (sel === oi) b.classList.add('selected');
            b.addEventListener('click', function () {
              st.answers[id] = oi;
              saveState();
              opts.querySelectorAll('.opt').forEach(function (o) { o.classList.remove('selected'); });
              b.classList.add('selected');
              syncBottomBar();
            });
          } else {
            b.disabled = true;
            if (oi === q.correct) b.classList.add('reveal-correct');
            if (sel === oi && oi !== q.correct) b.classList.add('reveal-wrong');
          }
          opts.appendChild(b);
        });
        card.appendChild(opts);

        // Yanlışlarda açıklama + sayfa atfı
        if (isWrong) {
          var ex = el('div', 'explain');
          ex.innerHTML =
            '<span class="ex-title">Doğru cevap: ' + LETTERS[q.correct] + '</span>' +
            esc(q.explanation) +
            '<span class="ex-page">📄 Dokümanda ilgili yer: s. ' + q.page + '</span>';
          card.appendChild(ex);
        }
        app.appendChild(card);
      });

      // Bitir alanı
      if (!st.finished) {
        var wrap = el('div', '', '');
        wrap.style.cssText = 'display:flex;justify-content:center;margin:28px 0 10px';
        var fin = el('button', 'btn primary big', 'Bitir ve Sonuçları Gör');
        fin.addEventListener('click', finishRound);
        wrap.appendChild(fin);
        app.appendChild(wrap);
      }
      syncBottomBar();
    }

    function finishRound() {
      var st = state;
      var un = st.activeIds.length - answeredCount();
      if (un > 0 && !confirm(un + ' soru boş. Boş sorular yanlış sayılacak. Yine de bitirilsin mi?')) return;

      var wrongIds = [];
      var correct = 0;
      st.activeIds.forEach(function (id) {
        var q = qById(id);
        if (st.answers[id] === q.correct) correct++;
        else wrongIds.push(id);
      });
      st.finished = true;
      st.history.push({ round: st.round, total: st.activeIds.length, correct: correct, wrongIds: wrongIds });
      saveState();
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function buildResultPanel() {
      var st = state;
      var h = st.history[st.history.length - 1];
      var pct = h.total ? Math.round(100 * h.correct / h.total) : 0;
      var wrong = h.total - h.correct;

      var panel = el('div', 'result-panel');
      var score = el('div', 'result-score');
      score.appendChild(el('span', 'big-num', '%' + pct));
      score.appendChild(el('span', 'detail',
        '<b class="ok">' + h.correct + ' doğru</b> &nbsp;·&nbsp; <b class="err">' + wrong + ' yanlış</b> &nbsp;·&nbsp; ' +
        h.total + ' soru &nbsp;·&nbsp; ' + h.round + '. tur'));
      panel.appendChild(score);

      if (st.round === 1 && DATA.length) {
        var overall = 'İlk turda ' + DATA.length + ' soru üzerinden puanın: <b>' + h.correct + '</b>.';
        panel.appendChild(el('div', 'result-msg', overall));
      }

      // Konu eksiği analizi
      if (wrong > 0) {
        var byCh = {};
        h.wrongIds.forEach(function (id) {
          var q = qById(id);
          (byCh[q.chapter] = byCh[q.chapter] || []).push(q);
        });
        var items = Object.keys(byCh).map(function (k) {
          return { ch: chapterOf(parseInt(k, 10)), qs: byCh[k] };
        }).sort(function (a, b) { return b.qs.length - a.qs.length; });

        var gap = el('div', 'gap-box');
        gap.innerHTML = '<h4>📚 Eksik olduğun konular ve tekrar çalışman gereken sayfalar</h4>';
        var ul = el('ul');
        items.forEach(function (it) {
          var pages = it.qs.map(function (q) { return q.page; })
            .filter(function (v, i, a) { return a.indexOf(v) === i; })
            .sort(function (a, b) { return a - b; });
          var li = el('li');
          li.innerHTML = '<b>' + it.ch.n + '. Bölüm — ' + esc(it.ch.title) + '</b>: ' +
            it.qs.length + ' yanlış. <span class="pages">Dokümanın <b>s. ' + it.ch.pageStart + '–' + it.ch.pageEnd +
            '</b> aralığını, özellikle <b>s. ' + pages.join(', ') + '</b> sayfalarını tekrar çalışmalısın.</span>';
          ul.appendChild(li);
        });
        gap.appendChild(ul);
        panel.appendChild(gap);
      } else {
        panel.appendChild(el('div', 'result-msg', '🎉 Bu turda hiç yanlışın yok. Harika iş!'));
      }

      // Aksiyonlar
      var actions = el('div', 'result-actions');
      if (wrong > 0 && st.round < MAX_ROUND) {
        var again = el('button', 'btn primary big', '↻ Yanlışları Tekrar Çöz (' + (st.round + 1) + '. Tur)');
        again.addEventListener('click', function () {
          var hh = st.history[st.history.length - 1];
          st.round++;
          st.activeIds = hh.wrongIds.slice();
          st.activeIds.forEach(function (id) { delete st.answers[id]; });
          st.finished = false;
          saveState();
          render();
          window.scrollTo({ top: 0 });
        });
        actions.appendChild(again);
      } else if (wrong > 0 && st.round >= MAX_ROUND) {
        panel.appendChild(el('div', 'result-msg',
          'Bu son turdu (' + MAX_ROUND + '/' + MAX_ROUND + '). Kalan ' + wrong + ' yanlış için yukarıdaki sayfaları çalışıp testi sıfırlayarak baştan deneyebilirsin.'));
      }
      var reset2 = el('button', 'btn danger big', '↺ Testi Sıfırla');
      reset2.addEventListener('click', function () {
        if (confirm('Test sıfırlansın mı? Tüm cevaplar ve tur geçmişi silinecek.')) {
          state = freshState();
          saveState();
          render();
          window.scrollTo({ top: 0 });
        }
      });
      actions.appendChild(reset2);
      panel.appendChild(actions);
      return panel;
    }

    function syncBottomBar() {
      var bar = document.getElementById(cfg.bottomId);
      if (!bar) return;
      var onTab = document.getElementById('tab-' + cfg.tabName).classList.contains('active');
      if (!onTab || state.finished) { bar.style.display = 'none'; return; }
      bar.style.display = 'block';
      var a = answeredCount();
      var t = state.activeIds.length;
      document.getElementById(cfg.prefix + 'prog-text').textContent = a + ' / ' + t + ' soru cevaplandı — Tur ' + state.round;
      document.getElementById(cfg.prefix + 'bar-fill').style.width = (t ? (100 * a / t) : 0) + '%';
      document.getElementById(cfg.prefix + 'bottom-finish').onclick = finishRound;
    }

    function init() {
      state = loadState();
      render();
    }
    return { init: init, sync: syncBottomBar };
  }

  /* ── Akıl Kartları ────────────────────────────────────────── */
  var cardsFiltered = [];
  var cardIdx = 0;
  var cardFlipped = false;

  function renderCardsApp() {
    var app = document.getElementById('cards-app');
    app.innerHTML = '';

    var head = el('div', 'cards-head');
    var sel = document.createElement('select');
    sel.appendChild(new Option('Tüm bölümler (' + CARDS.length + ' kart)', 'all'));
    CHAPTERS.forEach(function (c) {
      var count = CARDS.filter(function (k) { return k.chapter === c.n; }).length;
      sel.appendChild(new Option(c.n + '. ' + c.title + ' (' + count + ')', String(c.n)));
    });
    sel.addEventListener('change', function () { applyCardFilter(sel.value); });
    head.appendChild(sel);
    var shuffleBtn = el('button', 'btn', '🔀 Karıştır');
    shuffleBtn.addEventListener('click', function () {
      for (var i = cardsFiltered.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = cardsFiltered[i]; cardsFiltered[i] = cardsFiltered[j]; cardsFiltered[j] = tmp;
      }
      cardIdx = 0; cardFlipped = false; drawCard();
    });
    head.appendChild(shuffleBtn);
    app.appendChild(head);

    var stage = el('div', 'card-stage');
    stage.innerHTML =
      '<div class="flashcard" id="flashcard">' +
      '  <div class="face front"><span class="card-chip" id="fc-chip"></span><span class="card-page" id="fc-page"></span><div class="card-text" id="fc-front"></div><span class="hint">Çevirmek için tıkla</span></div>' +
      '  <div class="face back"><span class="card-chip" id="fc-chip2"></span><span class="card-page" id="fc-page2"></span><div class="card-text" id="fc-back"></div><span class="hint">Soruya dönmek için tıkla</span></div>' +
      '</div>';
    app.appendChild(stage);

    var nav = el('div', 'cards-nav');
    var prev = el('button', 'btn', '← Önceki');
    var count = el('span', 'cards-count');
    count.id = 'cards-count';
    var next = el('button', 'btn', 'Sonraki →');
    prev.addEventListener('click', function () { moveCard(-1); });
    next.addEventListener('click', function () { moveCard(1); });
    nav.appendChild(prev); nav.appendChild(count); nav.appendChild(next);
    app.appendChild(nav);

    document.getElementById('flashcard').addEventListener('click', function () {
      cardFlipped = !cardFlipped;
      this.classList.toggle('flipped', cardFlipped);
    });
    document.addEventListener('keydown', function (e) {
      if (!document.getElementById('tab-kartlar').classList.contains('active')) return;
      if (e.key === 'ArrowLeft') moveCard(-1);
      else if (e.key === 'ArrowRight') moveCard(1);
      else if (e.key === ' ' || e.key === 'Enter') {
        var fc = document.getElementById('flashcard');
        if (fc && document.activeElement.tagName !== 'SELECT') {
          e.preventDefault();
          cardFlipped = !cardFlipped;
          fc.classList.toggle('flipped', cardFlipped);
        }
      }
    });

    applyCardFilter('all');
  }
  function applyCardFilter(v) {
    cardsFiltered = v === 'all' ? CARDS.slice() : CARDS.filter(function (k) { return k.chapter === parseInt(v, 10); });
    cardIdx = 0; cardFlipped = false;
    drawCard();
  }
  function moveCard(d) {
    if (!cardsFiltered.length) return;
    cardIdx = (cardIdx + d + cardsFiltered.length) % cardsFiltered.length;
    cardFlipped = false;
    drawCard();
  }
  function drawCard() {
    var fc = document.getElementById('flashcard');
    if (!fc) return;
    fc.classList.remove('flipped');
    var c = cardsFiltered[cardIdx];
    if (!c) return;
    var ch = chapterOf(c.chapter);
    var chipText = ch ? (ch.n + '. Bölüm — ' + ch.title) : '';
    document.getElementById('fc-chip').textContent = chipText;
    document.getElementById('fc-chip2').textContent = chipText;
    document.getElementById('fc-page').textContent = 's. ' + c.page;
    document.getElementById('fc-page2').textContent = 's. ' + c.page;
    document.getElementById('fc-front').textContent = c.front;
    document.getElementById('fc-back').textContent = c.back;
    document.getElementById('cards-count').textContent = (cardIdx + 1) + ' / ' + cardsFiltered.length;
  }

  /* ── Başlat ───────────────────────────────────────────────── */
  document.addEventListener('DOMContentLoaded', function () {
    buildToc('summary', 'sec');
    buildToc('summary-short', 'ksec');
    try {
      var t1 = createTTS('summary', 'tts');
      var t2 = createTTS('summary-short', 'tts2');
      ttsInstances.push(t1, t2);
      t1.init();
      t2.init();
    } catch (e) { console.error('TTS init hatası:', e); }

    quizApps.push(createQuizApp({
      data: QUIZ, appId: 'quiz-app', bottomId: 'quiz-bottom',
      lsKey: 'ya_quiz_v1', tabName: 'quiz', prefix: 'q', levelLabel: 'Zor seviye'
    }));
    if (QUIZ2.length) {
      quizApps.push(createQuizApp({
        data: QUIZ2, appId: 'quiz2-app', bottomId: 'quiz2-bottom',
        lsKey: 'ya_quiz2_v1', tabName: 'quiz2', prefix: 'q2', levelLabel: 'Orta seviye'
      }));
    }
    quizApps.forEach(function (a) { a.init(); });

    renderCardsApp();
  });
})();
