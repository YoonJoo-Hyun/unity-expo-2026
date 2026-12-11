/* 삼성 인터넷 전용 캔버스 렌더러
   삼성 인터넷 다크 모드는 CSS 색과 이미지를 모두 어둡게 바꾸지만 캔버스 픽셀은 건드리지 않는다.
   그래서 삼성 인터넷에서는 페이지 전체를 캔버스로 직접 그려 항상 아이보리 영수증으로 보이게 한다.
   ?canvas=1 로 다른 브라우저에서도 켜서 확인할 수 있고, ?canvas=0 으로 끌 수 있다.
   내용(GAMES, QUEST, VOTE)은 index.html 의 설정을 그대로 쓴다. */
(function () {
  var q = location.search;
  if (/[?&]canvas=0/.test(q)) return;
  if (!(/SamsungBrowser/i.test(navigator.userAgent) || /[?&]canvas=1/.test(q))) return;
  if (typeof GAMES === 'undefined' || typeof QUEST === 'undefined') return;

  var C = { paper: '#FBFBF7', ground: '#FFFFFF', ink: '#20232A', faint: '#6E737A', rule: '#BFC2BF', stamp: '#D93A2B', mark: '#FFE14D', ph: '#EFF0EB' };
  var F = {
    d: '"Black Han Sans","Apple SD Gothic Neo","Malgun Gothic",sans-serif',
    b: '"IBM Plex Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif',
    m: '"JetBrains Mono","IBM Plex Sans KR",monospace'
  };
  var ADDR = '대전광역시 서구 도안동 1559 목원대학교 VS관 209호';
  var NAVER = 'https://map.naver.com/p/search/' + encodeURIComponent('대전광역시 서구 도안동 1559');
  var KAKAO = 'https://map.kakao.com/link/search/' + encodeURIComponent('대전광역시 서구 도안동 1559');
  var PH = '예: 꼬치왔치 꼬치가 하늘로 날아감. 기능인가요?';
  var LINKED = typeof VOTE !== 'undefined' && !!(VOTE.action && VOTE.game);
  var OPEN_AT = new Date(typeof VOTE_OPEN !== 'undefined' ? VOTE_OPEN : '2026-12-17T15:00:00+09:00').getTime();
  var READY = LINKED && Date.now() >= OPEN_AT;

  /* ---------- 화면 준비 ---------- */
  document.documentElement.classList.add('cvmode');
  var st = document.createElement('style');
  st.textContent =
    'html.cvmode,html.cvmode body{background:#FFFFFF}' +
    'html.cvmode body{padding:0!important;margin:0!important}' +
    'html.cvmode .wrap{display:none!important}' +
    '#cv{position:fixed;left:0;top:0;z-index:2;display:block;-webkit-tap-highlight-color:transparent}' +
    '#cvSp{position:relative;width:100%;overflow:hidden}' +
    '#cvTa{position:absolute;z-index:1;opacity:0;font-size:16px;resize:none;border:0;padding:0;margin:0;color:transparent;background:transparent;caret-color:transparent;outline:none}';
  document.head.appendChild(st);

  var sp = document.createElement('div'); sp.id = 'cvSp';
  var ta = document.createElement('textarea'); ta.id = 'cvTa'; ta.maxLength = 150; ta.setAttribute('aria-label', '개발자에게 한마디');
  sp.appendChild(ta);
  var cv = document.createElement('canvas'); cv.id = 'cv';
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', '널(NULL) 유니티 실습 과제전 2026. 12월 17일 목요일 15시부터 18일 금요일 16시까지, 목원대학교 VS관 209호. 입장료 무료.');
  document.body.appendChild(sp);
  document.body.appendChild(cv);
  var ctx = cv.getContext('2d');

  /* ---------- 상태 ---------- */
  var S = { quest: [], pick: -1, msg: '', focus: false, voted: false, sending: false, note: '', copied: false };
  try { S.quest = JSON.parse(localStorage.getItem('quest') || '[]').filter(function (n) { return n < QUEST.length; }); } catch (e) {}
  try { S.voted = localStorage.getItem('voted') === '1'; } catch (e) {}
  function lockNote() { return LINKED ? '전시가 시작되면 투표 버튼이 열립니다. 미리 게임을 골라 둬도 돼요.' : '전시 기간(12.17–12.18)에 투표가 열립니다.'; }
  if (!READY) S.note = lockNote();

  var IM = GAMES.map(function (g) {
    if (!g.thumb) return null;
    var im = new Image();
    im.onload = function () { relayout(); };
    im.src = g.thumb;
    return im;
  });

  /* ---------- 그리기 도구 ---------- */
  var W, RX, RW, u, CX, CW, ops, late, hits, anchors, total, taBox;
  function setF(sz, fam, wt, ls) {
    ctx.font = (wt || 400) + ' ' + sz + 'px ' + F[fam];
    try { ctx.letterSpacing = (ls ? ls * sz : 0) + 'px'; } catch (e) {}
  }
  function tw(s, sz, fam, wt, ls) { setF(sz, fam, wt, ls); return ctx.measureText(s).width; }
  function T(s, x, y, sz, fam, wt, col, align, ls) {
    setF(sz, fam, wt, ls);
    ctx.fillStyle = col; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y);
  }
  function wrap(s, max, sz, fam, wt, ls) {
    setF(sz, fam, wt, ls);
    var out = [];
    String(s).split('\n').forEach(function (para) {
      var toks = para.match(/\S+\s*/g) || [''];
      var line = '';
      toks.forEach(function (t) {
        if (ctx.measureText((line + t).replace(/\s+$/, '')).width <= max) { line += t; return; }
        if (line) { out.push(line.replace(/\s+$/, '')); line = ''; }
        while (ctx.measureText(t.replace(/\s+$/, '')).width > max && t.length > 1) {
          var k = 1;
          while (k < t.length && ctx.measureText(t.slice(0, k + 1)).width <= max) k++;
          out.push(t.slice(0, k)); t = t.slice(k);
        }
        line = t;
      });
      out.push(line.replace(/\s+$/, ''));
    });
    return out;
  }
  function op(y0, y1, fn) { ops.push({ y0: y0, y1: y1, fn: fn }); }
  function rectStroke(x, y, w, h, lw, col, dash) {
    ctx.save(); ctx.lineWidth = lw; ctx.strokeStyle = col;
    if (dash) ctx.setLineDash(dash);
    ctx.strokeRect(x + lw / 2, y + lw / 2, w - lw, h - lw); ctx.restore();
  }
  function hr(y) {
    var yy = y;
    op(yy, yy + 0.7 * u, function () {
      ctx.save(); ctx.strokeStyle = C.rule; ctx.lineWidth = 0.7 * u; ctx.setLineDash([2.1 * u, 1.4 * u]);
      ctx.beginPath(); ctx.moveTo(CX, yy + 0.35 * u); ctx.lineTo(CX + CW, yy + 0.35 * u); ctx.stroke(); ctx.restore();
    });
    return y + 0.7 * u;
  }
  function eyebrow(s, y) {
    var lh = 3.1 * u * 1.5, yy = y;
    op(yy, yy + lh, function () { T(s, CX, yy + lh / 2, 3.1 * u, 'm', 400, C.faint, 'left', 0.16); });
    return y + lh;
  }
  function h2(lines, y) {
    var sz = 10 * u, lh = sz * 1.1, yy = y;
    op(yy, yy + lh * lines.length, function () {
      lines.forEach(function (s, k) { T(s, CX, yy + lh * k + lh / 2, sz, 'd', 400, C.ink); });
    });
    return y + lh * lines.length;
  }
  function para(s, x, y, max, sz, fam, wt, col, lhm) {
    var ls = wrap(s, max, sz, fam, wt), lh = sz * (lhm || 1.5), yy = y;
    op(yy, yy + lh * ls.length, function () {
      ls.forEach(function (l, k) { T(l, x, yy + lh * k + lh / 2, sz, fam, wt, col); });
    });
    return y + lh * ls.length;
  }
  function legend(t, s, y) {
    var l1 = 4.2 * u * 1.4, l2 = 3.3 * u * 1.4, yy = y;
    op(yy, yy + l1 + 0.6 * u + l2, function () {
      T(t, CX, yy + l1 / 2, 4.2 * u, 'b', 700, C.ink);
      T(s, CX, yy + l1 + 0.6 * u + l2 / 2, 3.3 * u, 'b', 400, C.faint);
    });
    return y + l1 + 0.6 * u + l2 + 2.4 * u;
  }
  function button(x, y, w, h, label, bg, fg, sz, wt, act, dashed) {
    op(y, y + h, function () {
      if (bg) { ctx.fillStyle = bg; ctx.fillRect(x, y, w, h); }
      rectStroke(x, y, w, h, 0.7 * u, dashed ? C.faint : C.ink, dashed ? [1.4 * u, 1 * u] : null);
      T(label, x + w / 2, y + h / 2, sz, 'b', wt, fg, 'center');
    });
    if (act) hits.push({ x: x, y: y, w: w, h: h, a: act });
  }

  /* ---------- 레이아웃 ---------- */
  function layout() {
    W = document.documentElement.clientWidth || window.innerWidth;
    RW = Math.min(W - 32, 520); RX = (W - RW) / 2; u = RW / 100;
    CX = RX + 7.5 * u; CW = RW - 15 * u;
    ops = []; late = []; hits = []; anchors = {}; taBox = null;
    var mid = CX + CW / 2;
    var top = 24, y = top;
    var rec = { y0: top, y1: top, fn: null }; ops.push(rec);
    y += 9 * u;

    /* 머리말 */
    y = (function () {
      var lh = 3.1 * u * 1.5, yy = y;
      op(yy, yy + lh, function () { T('영수증 · RECEIPT · 환불불가', mid, yy + lh / 2, 3.1 * u, 'm', 400, C.faint, 'center', 0.16); });
      return y + lh;
    })();
    y += 8 * u;
    var tsz = 13.2 * u, tlh = tsz * 1.08;
    (function () {
      var lw = tw('널(NULL)', tsz, 'd', 400, -0.02) + 6 * u, lhh = tlh + 1.8 * u, yy = y;
      op(yy - 6 * u, yy + lhh + 3 * u, function () {
        ctx.translate(mid, yy + lhh / 2); ctx.rotate(-2 * Math.PI / 180);
        ctx.fillStyle = C.mark; ctx.fillRect(-lw / 2 + 1.2 * u, -lhh / 2 + 1.2 * u, lw, lhh);
        ctx.fillStyle = C.ink; ctx.fillRect(-lw / 2, -lhh / 2, lw, lhh);
        T('널(NULL)', 0, -lhh / 2 + 0.4 * u + tlh / 2 + tsz * 0.03, tsz, 'd', 400, C.paper, 'center', -0.02);
        ctx.rotate(2 * Math.PI / 180);
        T('TITLE', -lw / 2, -lhh / 2 - 2.6 * u, 2.8 * u, 'm', 400, C.faint, 'left', 0.2);
      });
      y += lhh + 2.4 * u;
    })();
    (function () {
      var yy = y;
      op(yy, yy + tlh, function () { T('만드느라', mid, yy + tlh / 2, tsz, 'd', 400, C.ink, 'center', -0.02); });
      y += tlh;
    })();
    (function () {
      var yy = y, hw = tw('잠도 못 샀어', tsz, 'd', 400, -0.02);
      op(yy, yy + tlh, function () {
        ctx.fillStyle = C.mark; ctx.fillRect(mid - hw / 2, yy + tlh * 0.58, hw, tlh * 0.42);
        T('잠도 못 샀어', mid, yy + tlh / 2, tsz, 'd', 400, C.ink, 'center', -0.02);
      });
      y += tlh;
    })();
    y += 4 * u - 1 * u;
    (function () {
      var lh = 4 * u * 1.5, yy = y;
      op(yy, yy + lh, function () { T('널 기다렸어 :)', mid, yy + lh / 2, 4 * u, 'm', 700, C.ink, 'center'); });
      y += lh + 4.5 * u;
    })();
    (function () {
      var s = '유니티 실습 과제전 2026', sz = 4.4 * u;
      var bw = tw(s, sz, 'm', 700, 0.04) + 9.4 * u, bh = sz * 1.5 + 4.6 * u, yy = y;
      op(yy, yy + bh, function () {
        rectStroke(mid - bw / 2, yy, bw, bh, 0.7 * u, C.ink);
        T(s, mid, yy + bh / 2, sz, 'm', 700, C.ink, 'center', 0.04);
      });
      y += bh;
    })();
    y += 7 * u; y = hr(y); y += 7 * u;

    /* 영수증 항목 */
    var L = [['컵라면', '× 214'], ['아메리카노 샷추가', '× 389'], ['삼각김밥', '× 97'], ['수면', '× 0'], ['"이거 금방 해요"', '× 61'], ['발생한 버그', '× 1,402'], [null, '└ 고친 것 1,365 / 기능이라 우기는 중 37'], ['커밋 "진짜최종"', '× 23']];
    var lsz = 4.5 * u, llh = lsz * 1.45;
    L.forEach(function (r, i) {
      if (i) y += 2.4 * u;
      if (r[0] === null) {
        y -= 1.2 * u;
        var nl = 3.3 * u * 1.45, ny = y;
        op(ny, ny + nl, function () { T(r[1], CX + 4 * u, ny + nl / 2, 3.3 * u, 'm', 400, C.faint); });
        y += nl; return;
      }
      var yy = y;
      op(yy, yy + llh, function () {
        T(r[0], CX, yy + llh / 2, lsz, 'm', 400, C.ink); var aw = ctx.measureText(r[0]).width;
        T(r[1], CX + CW, yy + llh / 2, lsz, 'm', 700, C.ink, 'right'); var bw = ctx.measureText(r[1]).width;
        var x0 = CX + aw + 2 * u, x1 = CX + CW - bw - 2 * u;
        if (x1 > x0) {
          ctx.save(); ctx.strokeStyle = C.rule; ctx.lineWidth = 0.45 * u; ctx.setLineDash([0.45 * u, 0.9 * u]);
          ctx.beginPath(); ctx.moveTo(x0, yy + llh / 2 + lsz * 0.28); ctx.lineTo(x1, yy + llh / 2 + lsz * 0.28); ctx.stroke(); ctx.restore();
        }
      });
      y += llh;
    });

    /* 합계 + 도장 */
    y += 7 * u;
    (function () {
      var ty = y, sz = 7.2 * u, tl = sz * 1.3;
      op(ty, ty + tl, function () {
        T('합계', CX, ty + tl / 2, sz, 'm', 700, C.ink);
        T('게임 8개', CX + CW, ty + tl / 2, sz, 'm', 700, C.ink, 'right');
      });
      y += tl + 1.2 * u;
      var sl = 3.8 * u * 1.4, yy = y;
      op(yy, yy + sl, function () {
        T('결제수단', CX, yy + sl / 2, 3.8 * u, 'm', 400, C.faint);
        T('학점 일시불', CX + CW, yy + sl / 2, 3.8 * u, 'm', 400, C.faint, 'right');
      });
      y += sl;
      var s1 = 6 * u, s2 = 2.4 * u;
      var sw = Math.max(tw('구경 무료', s1, 'd', 400), tw('NO REFUND · NO SLEEP', s2, 'm', 400, 0.1)) + 6 * u + 1.8 * u;
      var sh = s1 * 1.1 + s2 * 1.4 + 2.8 * u + 1.8 * u;
      var sx = CX + CW + 1 * u - sw, sy = ty - 19 * u;
      late.push(function () {
        ctx.globalAlpha = 0.9;
        ctx.translate(sx + sw / 2, sy + sh / 2); ctx.rotate(-12 * Math.PI / 180);
        ctx.lineWidth = 0.9 * u; ctx.strokeStyle = C.stamp;
        roundRect(-sw / 2 + 0.45 * u, -sh / 2 + 0.45 * u, sw - 0.9 * u, sh - 0.9 * u, 1.6 * u); ctx.stroke();
        T('구경 무료', 0, -sh / 2 + 0.9 * u + 1.4 * u + s1 * 0.55, s1, 'd', 400, C.stamp, 'center');
        T('NO REFUND · NO SLEEP', 0, -sh / 2 + 0.9 * u + 1.4 * u + s1 * 1.1 + s2 * 0.7, s2, 'm', 400, C.stamp, 'center', 0.1);
      });
    })();
    y += 7 * u; y = hr(y); y += 7 * u;

    /* 일시·장소 */
    (function () {
      var dtw = Math.max(tw('일시', 3.6 * u, 'm'), tw('장소', 3.6 * u, 'm')), ddx = CX + dtw + 5 * u;
      [['일시', '12.17 – 12.18', '17일(목) 15:00 ~ 18일(금) 16:00'], ['장소', 'VS관 209호', '입장료 0원 · 피땀은 이미 결제됨']].forEach(function (r, i) {
        if (i) y += 2.2 * u;
        var yy = y, dl = 7.4 * u * 1.15, sl = 3.6 * u * 1.5;
        op(yy, yy + dl + 0.6 * u + sl, function () {
          T(r[0], CX, yy + dl * 0.6, 3.6 * u, 'm', 400, C.faint);
          T(r[1], ddx, yy + dl / 2, 7.4 * u, 'd', 400, C.ink);
          T(r[2], ddx, yy + dl + 0.6 * u + sl / 2, 3.6 * u, 'b', 600, C.faint);
        });
        y += dl + 0.6 * u + sl;
      });
    })();
    y += 7 * u;
    (function () {
      var bw = (CW - 2.4 * u) / 2, bh = 4 * u * 1.5 + 7.4 * u;
      button(CX, y, bw, bh, '전공실 찾아가기', C.ink, C.paper, 4 * u, 600, function () { go('way'); });
      button(CX + bw + 2.4 * u, y, bw, bh, '게임 8개 보기', null, C.ink, 4 * u, 600, function () { go('games'); });
      y += bh;
    })();
    y += 7 * u; y = hr(y); y += 7 * u;

    /* 메인 퀘스트 */
    anchors.way = y;
    y = eyebrow('메인 퀘스트', y); y += 1.5 * u;
    y = h2(['전공실을 찾아라'], y); y += 5 * u;
    (function () {
      var al = 3.8 * u * 1.4, bsz = 3.2 * u;
      var bw = tw('주소 복사', bsz, 'm', 400) + 5.8 * u, bh = bsz * 1.4 + 3.4 * u;
      var aw = CW - bw - 3 * u;
      var a1 = wrap('대전광역시 서구 도안동 1559', aw, 3.8 * u, 'b', 600).concat(wrap('목원대학교 VS관 209호', aw, 3.8 * u, 'b', 600));
      var h = Math.max(al * a1.length, bh), yy = y;
      op(yy, yy + h, function () {
        var ty = yy + (h - al * a1.length) / 2;
        a1.forEach(function (s, k) { T(s, CX, ty + al * k + al / 2, 3.8 * u, 'b', 600, C.ink); });
        var bx = CX + CW - bw, by = yy + (h - bh) / 2;
        rectStroke(bx, by, bw, bh, 0.5 * u, C.ink);
        T(S.copied ? '복사됨' : '주소 복사', bx + bw / 2, by + bh / 2, bsz, 'm', 400, C.ink, 'center');
      });
      hits.push({ x: CX + CW - bw, y: yy + (h - bh) / 2, w: bw, h: bh, a: copyAddr });
      y += h + 2.4 * u;
    })();
    (function () {
      var bw = (CW - 2.4 * u) / 2, bh = 3.8 * u * 1.5 + 7.4 * u;
      button(CX, y, bw, bh, '네이버 지도로 열기', '#03C75A', '#FFFFFF', 3.8 * u, 700, function () { openURL(NAVER); });
      button(CX + bw + 2.4 * u, y, bw, bh, '카카오맵으로 열기', '#FEE500', '#191919', 3.8 * u, 700, function () { openURL(KAKAO); });
      y += bh;
    })();
    y += 6 * u;
    QUEST.forEach(function (qq, i) {
      if (i) y += 3 * u;
      var yy = y, bx = 7.5 * u, tx = CX + bx + 3.5 * u, twd = CW - bx - 3.5 * u;
      var l1s = wrap(qq.step, twd, 4.6 * u, 'b', 600), l2s = wrap(qq.hint, twd, 3.3 * u, 'b', 400);
      var l1 = 4.6 * u * 1.35, l2 = 3.3 * u * 1.4;
      var th = l1s.length * l1 + 0.4 * u + l2s.length * l2, h = Math.max(bx, th);
      op(yy, yy + h, function () {
        var on = S.quest.indexOf(i) >= 0, by = yy + (h - bx) / 2;
        if (on) { ctx.fillStyle = C.ink; ctx.fillRect(CX, by, bx, bx); }
        rectStroke(CX, by, bx, bx, 0.7 * u, C.ink);
        T(on ? '✓' : String(i + 1), CX + bx / 2, by + bx / 2, 4 * u, 'm', 700, on ? C.paper : C.ink, 'center');
        var ty = yy + (h - th) / 2;
        l1s.forEach(function (s) {
          T(s, tx, ty + l1 / 2, 4.6 * u, 'b', 600, C.ink);
          if (on) { var w = ctx.measureText(s).width; ctx.fillStyle = C.stamp; ctx.fillRect(tx, ty + l1 / 2 - 0.3 * u, w, 0.6 * u); }
          ty += l1;
        });
        ty += 0.4 * u;
        l2s.forEach(function (s) { T(s, tx, ty + l2 / 2, 3.3 * u, 'b', 400, C.faint); ty += l2; });
      });
      hits.push({ x: CX, y: yy, w: CW, h: h, a: function () { toggleQ(i); } });
      y += h;
    });
    y += 5 * u;
    (function () {
      var pl = 3.3 * u * 1.4, yy = y;
      op(yy, yy + pl, function () {
        T('진행도', CX, yy + pl / 2, 3.3 * u, 'm', 400, C.ink);
        T(S.quest.length + ' / ' + QUEST.length, CX + CW, yy + pl / 2, 3.3 * u, 'm', 400, C.ink, 'right');
      });
      y += pl + 1.2 * u;
      var bh = 2.4 * u, by = y;
      op(by, by + bh, function () {
        ctx.fillStyle = C.mark; ctx.fillRect(CX, by, CW * S.quest.length / QUEST.length, bh);
        rectStroke(CX, by, CW, bh, 0.4 * u, C.ink);
      });
      y += bh + 5 * u;
    })();
    (function () {
      var done = S.quest.length === QUEST.length;
      var txt = done ? '🏆 퀘스트 클리어! 문 열고 들어오세요.\n개발자들이 반갑게(퀭하게) 맞이합니다.' : '🏆 보상: 미출시 게임 8종 무료 플레이\n+ 개발자의 퀭한 눈 실물 관람';
      var ls = wrap(txt, CW - 8.2 * u, 3.6 * u, 'b', 400), rl = 3.6 * u * 1.45, h = ls.length * rl + 6.4 * u, yy = y;
      op(yy, yy + h, function () {
        if (done) { ctx.fillStyle = C.mark; ctx.fillRect(CX, yy, CW, h); }
        rectStroke(CX, yy, CW, h, 0.6 * u, C.ink, [1.8 * u, 1.2 * u]);
        ls.forEach(function (s, k) { T(s, CX + 4.1 * u, yy + 3.2 * u + rl * k + rl / 2, 3.6 * u, 'b', 400, C.ink); });
      });
      y += h;
    })();
    y += 7 * u; y = hr(y); y += 7 * u;

    /* 게임 8종 */
    anchors.games = y;
    y = eyebrow('구매 품목 상세 · 8 ITEMS', y); y += 1.5 * u;
    y = h2(['부족하지만', '즐겨 주세요.'], y); y += 1.5 * u;
    y = para('나머지는 209호에서 직접 플레이해 보세요.', CX, y, CW, 3.6 * u, 'b', 400, C.faint); y += 5 * u;
    GAMES.forEach(function (g, i) {
      if (i) y += 7 * u;
      var im = IM[i], ok = im && im.complete && im.naturalWidth;
      var ih = ok ? CW * im.naturalHeight / im.naturalWidth : CW * 9 / 16, yy = y;
      op(yy, yy + ih, function () {
        if (ok) ctx.drawImage(im, CX, yy, CW, ih); else { ctx.fillStyle = C.ph; ctx.fillRect(CX, yy, CW, ih); }
        rectStroke(CX, yy, CW, ih, 0.7 * u, C.ink);
        var tag = '#' + String(i + 1).padStart(2, '0'), s = 3 * u;
        var w = tw(tag, s, 'm', 700) + 4 * u, th = s * 1.4 + 1.2 * u;
        ctx.fillStyle = C.ink; ctx.fillRect(CX, yy, w, th);
        T(tag, CX + 2 * u, yy + th / 2, s, 'm', 700, C.paper);
        var vs = 3 * u, vlab = g.ready ? '▶ 영상' : '영상 준비 중';
        var vw = tw(vlab, vs, 'm', 700) + 4.4 * u, vh = vs * 1.4 + 1.6 * u;
        if (g.ready) {
          var r = 8 * u, pcx = CX + CW / 2, pcy = yy + ih / 2;
          ctx.fillStyle = 'rgba(32,35,42,0.82)'; ctx.beginPath(); ctx.arc(pcx, pcy, r, 0, Math.PI * 2); ctx.fill();
          ctx.lineWidth = 0.7 * u; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
          ctx.fillStyle = '#FFFFFF'; ctx.beginPath();
          ctx.moveTo(pcx - 2.2 * u, pcy - 3.4 * u); ctx.lineTo(pcx + 3.6 * u, pcy); ctx.lineTo(pcx - 2.2 * u, pcy + 3.4 * u); ctx.closePath(); ctx.fill();
          ctx.fillStyle = C.ink; ctx.fillRect(CX + CW - vw, yy + ih - vh, vw, vh);
          T(vlab, CX + CW - vw / 2, yy + ih - vh / 2, vs, 'm', 700, C.paper, 'center');
        } else {
          ctx.fillStyle = C.paper; ctx.fillRect(CX + CW - vw, yy + ih - vh, vw, vh);
          ctx.fillStyle = C.ink; ctx.fillRect(CX + CW - vw, yy + ih - vh, vw, 0.5 * u); ctx.fillRect(CX + CW - vw, yy + ih - vh, 0.5 * u, vh);
          T(vlab, CX + CW - vw / 2, yy + ih - vh / 2 + 0.25 * u, vs, 'm', 700, C.faint, 'center');
        }
      });
      if (g.ready) hits.push({ x: CX, y: yy, w: CW, h: ih, a: function () { openPlayer(i); } });
      y += ih + 2.4 * u;
      var tmw = tw(g.team, 3.4 * u, 'm', 400);
      var tl = wrap(g.title, CW - tmw - 3 * u, 6.4 * u, 'd', 400), l = 6.4 * u * 1.2, y2 = y;
      op(y2, y2 + tl.length * l, function () {
        tl.forEach(function (s, k) { T(s, CX, y2 + l * k + l / 2, 6.4 * u, 'd', 400, C.ink); });
        T(g.team, CX + CW, y2 + l * (tl.length - 1) + l / 2 + 0.6 * u, 3.4 * u, 'm', 400, C.faint, 'right');
      });
      y += tl.length * l;
    });
    y += 7 * u;
    (function () {
      var bh = 4 * u * 1.5 + 7.4 * u;
      button(CX, y, CW, bh, '가장 재미있었던 게임에 투표하기', C.mark, C.ink, 4 * u, 700, function () { go('vote'); });
      y += bh;
    })();
    y += 7 * u; y = hr(y); y += 7 * u;

    /* 투표 */
    anchors.vote = y;
    y = eyebrow('영수증 뒷면 · 고객 만족도 조사', y); y += 1.5 * u;
    y = h2(['어떤 게임이', '제일 재밌었어?'], y); y += 1.5 * u;
    y = para('플레이해 본 게임 중 하나를 골라 주세요. 1인 1표, 결과는 개발자들의 수면에 반영됩니다.', CX, y, CW, 3.6 * u, 'b', 400, C.faint); y += 5 * u;
    if (S.voted) {
      (function () {
        var ls = wrap('소중한 한 표 감사합니다. 개발자들이 드디어 잠을 잘 수 있겠네요.', CW - 9.2 * u, 4 * u, 'b', 600);
        var l1 = 7 * u * 1.2, l2 = 4 * u * 1.5, h = 4.6 * u + l1 + 1 * u + ls.length * l2 + 4.6 * u, yy = y;
        op(yy, yy + h, function () {
          ctx.fillStyle = C.mark; ctx.fillRect(CX, yy, CW, h);
          rectStroke(CX, yy, CW, h, 0.6 * u, C.ink, [1.8 * u, 1.2 * u]);
          T('접수 완료', CX + 4.6 * u, yy + 4.6 * u + l1 / 2, 7 * u, 'd', 400, C.ink);
          ls.forEach(function (s, k) { T(s, CX + 4.6 * u, yy + 4.6 * u + l1 + 1 * u + l2 * k + l2 / 2, 4 * u, 'b', 600, C.ink); });
        });
        y += h;
      })();
    } else {
      y = legend('가장 재미있었던 게임', '하나만 고를 수 있어요', y);
      GAMES.forEach(function (g, i) {
        if (i) y += 1.6 * u;
        var bx = 6.5 * u, pad = 2.4 * u, tmw = tw(g.team, 3 * u, 'm', 400);
        var nx = CX + 3 * u + bx + 3 * u, nw = CW - 6 * u - bx - 3 * u - tmw - 3 * u;
        var nl = wrap(g.title, nw, 4 * u, 'b', 700), ll = 4 * u * 1.35;
        var h = Math.max(bx, nl.length * ll) + pad * 2 + 0.8 * u, yy = y;
        op(yy, yy + h, function () {
          var sel = S.pick === i;
          if (sel) { ctx.fillStyle = C.mark; ctx.fillRect(CX, yy, CW, h); }
          rectStroke(CX, yy, CW, h, 0.4 * u, sel ? C.ink : C.rule);
          var by = yy + (h - bx) / 2;
          if (sel) { ctx.fillStyle = C.ink; ctx.fillRect(CX + 3 * u, by, bx, bx); }
          rectStroke(CX + 3 * u, by, bx, bx, 0.6 * u, C.ink);
          T(String(i + 1).padStart(2, '0'), CX + 3 * u + bx / 2, by + bx / 2, 3.6 * u, 'm', 700, sel ? C.paper : C.ink, 'center');
          var ty = yy + (h - nl.length * ll) / 2;
          nl.forEach(function (s, k) { T(s, nx, ty + ll * k + ll / 2, 4 * u, 'b', 700, C.ink); });
          T(g.team, CX + CW - 3 * u, yy + h / 2, 3 * u, 'm', 400, C.faint, 'right');
        });
        hits.push({ x: CX, y: yy, w: CW, h: h, a: function () { S.pick = i; if (READY) S.note = ''; relayout(); } });
        y += h;
      });
      y += 5 * u;
      y = legend('개발자에게 한마디 (선택)', '기억에 남는 버그, 응원, 아무 말 대잔치', y);
      (function () {
        var iw = CW - 7.2 * u, sz = 4 * u, l = sz * 1.5;
        var ls = wrap(S.msg || PH, iw, sz, 'b', 400);
        var h = Math.max(22 * u, ls.length * l + 6.4 * u), yy = y;
        taBox = { x: CX, y: yy, w: CW, h: h };
        op(yy, yy + h, function () {
          ctx.fillStyle = C.paper; ctx.fillRect(CX, yy, CW, h);
          rectStroke(CX, yy, CW, h, 0.6 * u, S.focus ? C.stamp : C.ink);
          ls.forEach(function (s, k) { T(s, CX + 3.6 * u, yy + 3.2 * u + l * k + l / 2, sz, 'b', 400, S.msg ? C.ink : C.faint); });
          if (S.focus) {
            var last = S.msg ? ls[ls.length - 1] : '', k = S.msg ? ls.length - 1 : 0;
            var cx2 = CX + 3.6 * u + tw(last, sz, 'b', 400) + 1;
            ctx.fillStyle = C.ink; ctx.fillRect(cx2, yy + 3.2 * u + l * k + l * 0.15, Math.max(1.5, 0.4 * u), l * 0.7);
          }
        });
        hits.push({ x: CX, y: yy, w: CW, h: h, a: function () { ta.focus(); } });
        y += h + 1 * u;
        var cl = 3 * u * 1.4, cy = y;
        op(cy, cy + cl, function () { T(S.msg.length + ' / 150', CX + CW, cy + cl / 2, 3 * u, 'm', 400, C.faint, 'right'); });
        y += cl;
      })();
      y += 5 * u;
      (function () {
        var bh = 4.4 * u * 1.5 + 8.2 * u;
        var label = !READY ? '투표는 12.17(목) 15:00부터' : (S.sending ? '전송 중…' : '제출 (환불 불가)');
        if (!READY) button(CX, y, CW, bh, label, null, C.faint, 4.4 * u, 700, null, true);
        else button(CX, y, CW, bh, label, C.ink, C.paper, 4.4 * u, 700, submit);
        y += bh;
      })();
      if (S.note) { y += 3 * u; y = para(S.note, CX, y, CW, 3.6 * u, 'b', 400, C.faint); }
    }

    /* 바코드 + 끝 */
    y += 7 * u;
    (function () {
      var bw = 62 * u, bh = 11 * u, bx = mid - bw / 2, yy = y;
      op(yy, yy + bh, function () {
        ctx.fillStyle = C.ink;
        for (var x = 0; x < bw; x += 3.5 * u) {
          [[0, 0.5], [1, 1.25], [2.25, 3]].forEach(function (b) {
            var a = x + b[0] * u, e = Math.min(x + b[1] * u, bw);
            if (a < bw) ctx.fillRect(bx + a, yy, e - a, bh);
          });
        }
      });
      y += bh + 2.4 * u;
      var fl = 3 * u * 1.5, fy = y;
      op(fy, fy + fl * 2, function () {
        T('이 페이지도 마감 전날 만들었습니다', mid, fy + fl / 2, 3 * u, 'm', 400, C.faint, 'center');
        T('UNITY-LAB-EXPO-2026', mid, fy + fl * 1.5, 3 * u, 'm', 400, C.faint, 'center');
      });
      y += fl * 2;
    })();
    y += 8 * u;

    var rb = y;
    rec.y1 = rb + 3 * u;
    rec.fn = function () {
      ctx.save();
      ctx.shadowColor = 'rgba(32,35,42,0.28)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 16;
      ctx.fillStyle = C.paper; ctx.fillRect(RX, top, RW, rb - top);
      ctx.restore();
      ctx.fillStyle = C.paper; ctx.beginPath(); ctx.moveTo(RX, rb - 1);
      for (var x = RX; x < RX + RW - 0.1; x += 3.6 * u) {
        ctx.lineTo(Math.min(x + 1.8 * u, RX + RW), rb + 1.8 * u);
        ctx.lineTo(Math.min(x + 3.6 * u, RX + RW), rb - 1);
      }
      ctx.closePath(); ctx.fill();
    };
    total = rb + 2.6 * u + 40;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  /* ---------- 그리기 ---------- */
  var raf = 0;
  function draw() {
    raf = 0;
    var dpr = window.devicePixelRatio || 1, vw = W, vh = window.innerHeight;
    var pw = Math.round(vw * dpr), ph = Math.round(vh * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; cv.style.width = vw + 'px'; cv.style.height = vh + 'px'; }
    var sy = window.scrollY || window.pageYOffset || 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.ground; ctx.fillRect(0, 0, vw, vh);
    ctx.setTransform(dpr, 0, 0, dpr, 0, -sy * dpr);
    ops.forEach(function (o) {
      if (o.y1 < sy - 60 || o.y0 > sy + vh + 60) return;
      ctx.save(); o.fn(); ctx.restore();
    });
    late.forEach(function (fn) { ctx.save(); fn(); ctx.restore(); });
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(draw); }
  function relayout() {
    layout();
    sp.style.height = Math.ceil(total) + 'px';
    if (taBox && !S.voted) {
      ta.style.display = 'block';
      ta.style.left = taBox.x + 'px'; ta.style.top = taBox.y + 'px';
      ta.style.width = taBox.w + 'px'; ta.style.height = taBox.h + 'px';
    } else { ta.style.display = 'none'; }
    schedule();
  }

  /* ---------- 동작 ---------- */
  function go(id) {
    var t = Math.max(0, (anchors[id] || 0) - 16);
    try { window.scrollTo({ top: t, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, t); }
  }
  function openURL(url) {
    var w = null;
    try { w = window.open(url, '_blank', 'noopener'); } catch (e) {}
    if (!w) location.href = url;
  }
  function copyAddr() {
    var ok = function () { S.copied = true; relayout(); setTimeout(function () { S.copied = false; relayout(); }, 1500); };
    var fallback = function () {
      var r = document.createElement('textarea'); r.value = ADDR; r.style.position = 'fixed'; r.style.opacity = '0';
      document.body.appendChild(r); r.select();
      try { document.execCommand('copy'); ok(); } catch (_) {}
      r.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ADDR).then(ok).catch(fallback);
    else fallback();
  }
  function toggleQ(i) {
    var k = S.quest.indexOf(i);
    if (k >= 0) S.quest.splice(k, 1); else S.quest.push(i);
    try { localStorage.setItem('quest', JSON.stringify(S.quest)); } catch (e) {}
    relayout();
  }
  function submit() {
    if (!READY && LINKED && Date.now() >= OPEN_AT) { READY = true; S.note = ''; }
    if (!READY || S.sending) return;
    if (S.pick < 0) { S.note = '게임을 하나 골라 주세요.'; relayout(); return; }
    S.sending = true; S.note = ''; relayout();
    var body = new URLSearchParams();
    body.append(VOTE.game, GAMES[S.pick].title);
    if (VOTE.msg && S.msg.trim()) body.append(VOTE.msg, S.msg.trim());
    fetch(VOTE.action, { method: 'POST', mode: 'no-cors', body: body }).then(function () {
      try { localStorage.setItem('voted', '1'); } catch (_) {}
      S.voted = true; S.sending = false; ta.blur(); relayout(); go('vote');
    }).catch(function () {
      S.sending = false; S.note = '전송하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'; relayout();
    });
  }


  /* ---------- 영상 플레이어 (캔버스) ---------- */
  var PL = { open: false, i: -1, err: false, raf: 0 };
  var pv = document.createElement('video');
  pv.setAttribute('playsinline', ''); pv.playsInline = true; pv.preload = 'none';
  pv.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:0';
  document.body.appendChild(pv);
  var pc = document.createElement('canvas');
  pc.style.cssText = 'position:fixed;left:0;top:0;z-index:60;display:none;-webkit-tap-highlight-color:transparent;touch-action:none';
  pc.setAttribute('role', 'img');
  document.body.appendChild(pc);
  var px = pc.getContext('2d');
  var plHits = [];
  function openPlayer(i) {
    var g = GAMES[i]; if (!g || !g.ready) return;
    PL.open = true; PL.i = i; PL.err = false;
    pc.setAttribute('aria-label', g.title + ' 플레이 영상');
    pv.src = g.video;
    var pr = pv.play(); if (pr && pr.catch) pr.catch(function () {});
    pc.style.display = 'block'; document.body.style.overflow = 'hidden';
    plLoop();
  }
  function closePlayer() {
    PL.open = false; cancelAnimationFrame(PL.raf);
    pv.pause(); pv.removeAttribute('src'); pv.load();
    pc.style.display = 'none'; document.body.style.overflow = '';
  }
  pv.addEventListener('error', function () { if (PL.open && pv.getAttribute('src')) PL.err = true; });
  function plLoop() {
    if (!PL.open) return;
    plDraw();
    PL.raf = requestAnimationFrame(plLoop);
  }
  function plDraw() {
    var dpr = window.devicePixelRatio || 1, vw = window.innerWidth, vh = window.innerHeight;
    var pw = Math.round(vw * dpr), ph = Math.round(vh * dpr);
    if (pc.width !== pw || pc.height !== ph) { pc.width = pw; pc.height = ph; pc.style.width = vw + 'px'; pc.style.height = vh + 'px'; }
    px.setTransform(dpr, 0, 0, dpr, 0, 0);
    px.fillStyle = '#0A0B0E'; px.fillRect(0, 0, vw, vh);
    var g = GAMES[PL.i], pad = 16, bw = Math.min(vw - pad * 2, 960), bx = (vw - bw) / 2;
    var headH = 44, gap = 12, barH = 6, footH = 40;
    var maxVH = vh - pad * 2 - headH - gap - gap - barH - footH;
    var ar = pv.videoWidth && pv.videoHeight ? pv.videoWidth / pv.videoHeight : 16 / 9;
    var w = bw, h = w / ar; if (h > maxVH) { h = maxVH; w = h * ar; }
    var total = headH + gap + h + gap + barH + footH, top = Math.max(pad, (vh - total) / 2);
    plHits = [];
    // 제목줄
    px.textBaseline = 'middle'; px.textAlign = 'left';
    try { px.letterSpacing = '0px'; } catch (e) {}
    px.font = '400 22px ' + F.d; px.fillStyle = '#FFFFFF';
    var tW = bw - 44 - 12;
    px.fillText(g.title, bx, top + headH / 2, tW);
    px.font = '400 13px ' + F.m; px.fillStyle = '#B8BEC8';
    var titleW = Math.min(tW, (function () { px.font = '400 22px ' + F.d; var m = px.measureText(g.title).width; px.font = '400 13px ' + F.m; return m; })());
    if (titleW + 12 + px.measureText(g.team).width < tW) px.fillText(g.team, bx + titleW + 12, top + headH / 2 + 2);
    var cxp = bx + bw - 44;
    px.lineWidth = 2; px.strokeStyle = '#FFFFFF'; px.strokeRect(cxp + 1, top + 1, 42, 42);
    px.beginPath(); px.moveTo(cxp + 14, top + 14); px.lineTo(cxp + 30, top + 30); px.moveTo(cxp + 30, top + 14); px.lineTo(cxp + 14, top + 30); px.stroke();
    plHits.push({ x: cxp - 6, y: top - 6, w: 56, h: 56, a: closePlayer });
    // 영상
    var vx = bx + (bw - w) / 2, vy = top + headH + gap;
    px.fillStyle = '#000000'; px.fillRect(bx, vy, bw, h);
    if (pv.readyState >= 2) { try { px.drawImage(pv, vx, vy, w, h); } catch (e) {} }
    else if (IM[PL.i] && IM[PL.i].naturalWidth) { var iw = IM[PL.i].naturalWidth, ih2 = IM[PL.i].naturalHeight, s2 = Math.min(bw / iw, h / ih2); px.globalAlpha = 0.5; px.drawImage(IM[PL.i], bx + (bw - iw * s2) / 2, vy + (h - ih2 * s2) / 2, iw * s2, ih2 * s2); px.globalAlpha = 1; }
    var paused = pv.paused || pv.ended;
    if (paused && !PL.err) {
      var cx3 = bx + bw / 2, cy3 = vy + h / 2;
      px.fillStyle = 'rgba(32,35,42,0.82)'; px.beginPath(); px.arc(cx3, cy3, 34, 0, Math.PI * 2); px.fill();
      px.lineWidth = 3; px.strokeStyle = '#FFFFFF'; px.stroke();
      px.fillStyle = '#FFFFFF'; px.beginPath(); px.moveTo(cx3 - 9, cy3 - 15); px.lineTo(cx3 + 16, cy3); px.lineTo(cx3 - 9, cy3 + 15); px.closePath(); px.fill();
    }
    plHits.push({ x: bx, y: vy, w: bw, h: h, a: function () { if (pv.paused || pv.ended) { var r = pv.play(); if (r && r.catch) r.catch(function () {}); } else pv.pause(); } });
    // 진행 막대
    var by = vy + h + gap, dur = pv.duration || 0, cur = pv.currentTime || 0;
    px.fillStyle = '#3A3F4A'; px.fillRect(bx, by, bw, barH);
    if (dur) { px.fillStyle = C.mark; px.fillRect(bx, by, bw * cur / dur, barH); }
    plHits.push({ x: bx, y: by - 14, w: bw, h: barH + 28, a: function (e) { if (pv.duration) { pv.currentTime = Math.max(0, Math.min(1, (e.clientX - bx) / bw)) * pv.duration; } } });
    // 안내
    px.font = '400 14px ' + F.b; px.fillStyle = '#B8BEC8'; px.textAlign = 'center';
    var tip = PL.err ? '영상을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.' : (pv.readyState < 2 ? '영상 불러오는 중…' : '화면을 누르면 일시정지 · 다시 누르면 재생');
    px.fillText(tip, vw / 2, by + barH + footH / 2);
  }
  pc.addEventListener('click', function (e) {
    for (var k = plHits.length - 1; k >= 0; k--) {
      var h = plHits[k];
      if (e.clientX >= h.x && e.clientX <= h.x + h.w && e.clientY >= h.y && e.clientY <= h.y + h.h) { h.a(e); return; }
    }
    closePlayer();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && PL.open) closePlayer(); });

  cv.addEventListener('click', function (e) {
    var x = e.clientX, y = e.clientY + (window.scrollY || 0);
    for (var i = hits.length - 1; i >= 0; i--) {
      var h = hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) { h.a(); return; }
    }
    if (S.focus) ta.blur();
  });
  ta.addEventListener('input', function () { S.msg = ta.value; relayout(); });
  ta.addEventListener('focus', function () { S.focus = true; relayout(); });
  ta.addEventListener('blur', function () { S.focus = false; relayout(); });
  window.addEventListener('videos-checked', function () { relayout(); });
  window.addEventListener('scroll', schedule, { passive: true });
  var lastW = 0;
  window.addEventListener('resize', function () {
    var w = document.documentElement.clientWidth || window.innerWidth;
    if (w !== lastW) { lastW = w; relayout(); } else schedule();
  });

  lastW = document.documentElement.clientWidth || window.innerWidth;
  relayout();
  if (!READY && LINKED) {
    var gateT = setInterval(function () {
      if (Date.now() >= OPEN_AT) { READY = true; if (S.note === lockNote()) S.note = ''; clearInterval(gateT); relayout(); }
    }, 15000);
  }
  if (/[?&]cvdebug=1/.test(q)) window.__cv = { PL: PL, S: S, hits: function () { return hits; }, anchors: function () { return anchors; } };

  /* 글꼴: 화면에 쓰는 글자로 필요한 글꼴 조각을 받아 온 뒤 다시 그림 */
  if (document.fonts && document.fonts.load) {
    var txt = '영수증 RECEIPT 환불불가 TITLE 널(NULL) 만드느라 잠도 못 샀어 기다렸어 :) 유니티 실습 과제전 2026 컵라면 아메리카노 샷추가 삼각김밥 수면 "이거 금방 해요" 발생한 버그 └ 고친 것 1,365 / 기능이라 우기는 중 37 커밋 "진짜최종" × 214 389 97 0 61 1,402 23 합계 게임 8개 결제수단 학점 일시불 구경 무료 NO REFUND · SLEEP 일시 장소 12.17 – 12.18 17일(목) 15:00 ~ 18일(금) 16:00 VS관 209호 입장료 0원 피땀은 이미 결제됨 전공실 찾아가기 보기 메인 퀘스트 전공실을 찾아라 대전광역시 서구 도안동 1559 목원대학교 주소 복사 복사됨 네이버 지도로 열기 카카오맵으로 진행도 🏆 퀘스트 클리어! 문 열고 들어오세요. 개발자들이 반갑게(퀭하게) 맞이합니다. 보상: 미출시 8종 플레이 + 개발자의 퀭한 눈 실물 관람 구매 품목 상세 ITEMS 부족하지만 즐겨 주세요. 나머지는 209호에서 직접 플레이해 보세요. 가장 재미있었던 게임에 투표하기 뒷면 고객 만족도 조사 어떤 게임이 제일 재밌었어? 플레이해 본 중 하나를 골라 주세요. 1인 1표, 결과는 개발자들의 수면에 반영됩니다. 하나만 고를 수 있어요 개발자에게 한마디 (선택) 기억에 남는 응원, 아무 말 대잔치 예: 꼬치왔치 꼬치가 하늘로 날아감. 기능인가요? 150 제출 전송 중… 준비 접수 완료 소중한 감사합니다. 드디어 잠을 잘 수 있겠네요. 전시 기간 열립니다. 전송하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 바코드 이 페이지도 마감 전날 만들었습니다 UNITY-LAB-EXPO-2026 # ✓ 0123456789';
    GAMES.forEach(function (g) { txt += ' ' + g.title + ' ' + g.team; });
    QUEST.forEach(function (s) { txt += ' ' + s.step + ' ' + s.hint; });
    var specs = ['400 20px ' + F.d, '400 20px ' + F.b, '600 20px ' + F.b, '700 20px ' + F.b, '400 20px ' + F.m, '700 20px ' + F.m];
    Promise.all(specs.map(function (s) { return document.fonts.load(s, txt).catch(function () {}); })).then(relayout);
    if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', relayout);
  }
})();
