/* 01/12/2026 (Paulo: "o menu do mes vigente so deve aparecer por padrao no dia 02, trabalhamos com visao D-1").
   O Apps Script gera o index.html com mesAtualIdx = mes do calendario. No dia 1 o ultimo dado e o do ultimo dia do mes
   anterior, entao o mes vigente passa a ser o mes de ONTEM: o Dash abre nele (por padrao) e o mes novo, ainda sem
   resultado, so aparece no seletor a partir do dia 2. Mes de ontem com todos os dias lidos = mes fechado.
   Mesmo bloco no comeco de trade_patch.js, trade_v2.js e trade_frescor.js (ordem de carga nao garantida). */
(function () {
  if (window.__tvMesD1) return;
  window.__tvMesD1 = true;
  try {
    if (typeof D === 'undefined' || !D.meses || !D.meses.length) return;
    var h = new Date(), o = new Date(h.getFullYear(), h.getMonth(), h.getDate() - 1), cal = Number(D.mesAtualIdx), alvo = -1;
    D.meses.forEach(function (m, i) { if (m.mesIdx === o.getMonth() && String(m.label || '').slice(-4) === String(o.getFullYear())) alvo = i; });
    if (alvo < 0 || alvo === cal) return;
    window.__tvMesCalendario = cal;
    D.mesAtualIdx = alvo;
    var m = D.meses[alvo];
    if (m.diasMes && m.diaAtual >= m.diasMes) { m.isFechado = true; if (D.mesAtual && D.mesAtual.label === m.label) D.mesAtual.isFechado = true; }
    var pop = window.populateSelectors;
    if (typeof pop === 'function') window.populateSelectors = function () {
      var r = pop.apply(this, arguments);
      ['mesSeletor', 'mobMesSel'].forEach(function (id) {
        var s = document.getElementById(id);
        if (s) Array.prototype.slice.call(s.options).forEach(function (op) { if (Number(op.value) === cal) s.removeChild(op); });
      });
      return r;
    };
  } catch (e) { if (window.console) console.warn('trade mes D-1', e); }
})();
/* 26/10/2026 (e-mail "Demandas Dash Trade", Paula Bottino): abas novas do Trade Dashboard.
   Carregado pelo mesmo esquema do trade_patch.js (scripts/injetar_patch.py), então sobrevive ao
   rebuild do index.html pelo Apps Script e não mexe no script principal.

   Abas novas
     OBZ                 Trade e Escolar (AquaRio) realizado x meta OBZ, mês a mês, comparativos com o
                         mesmo período de 2025 e com o mês anterior, e quanto falta para a meta do mês.
     Indicadores Parques B2B x B2C x total por mês, dia útil x fim de semana x feriado, eventos e
                         antecedência de compra.
     Origem              share e antecedência por país do visitante e feriados dos mercados principais.
     Oportunidades       agências que já compraram e estão há mais de 6 meses sem comprar.
     Três Pescadores     B2B (Trade) x B2C do parque de Aparecida, trade_3p.json (13/11/2026).
   Top Clientes ganha a subaba "Carteira": segmentação do Mapa de Canal 2026 (mesmos 4 grupos) com
   cidade e flags de Portal do Agente / Portal do Guia quando o cadastro existir. Desde 13/11/2026 ela é a
   primeira subaba (aberta por padrão), com filtro de mês (contra o mesmo mês de 2025 ou o mês anterior) e de
   parque; as subabas Ranking + Delta e Por Agência saíram (pedido da Paula Bottino).

   Fontes
     D (embutido no index.html pelo Apps Script): Trade oficial (linha "Parcial:" da planilha TRADE),
       meta OBZ, Escolar e meta Escolar, visitação do parque (Controladoria) e Top Clientes por mês.
     trade_indicadores.json (combos_extract.py do Dash de Performance, brutos de bilheteria): B2B x B2C
       por dia, antecedência, país, última venda de cada agência e feriados do Rio.
     feriados_mercados.json: feriados nacionais por país (python-holidays), 2025 a 2027.
     trade_agencias_cadastro.json (opcional): cidade, UF e portais de cada agência. Sem ele as colunas
       mostram "sem cadastro" em vez de inventar valor. */
(function () {
  if (window.__tradeV2) return;
  window.__tradeV2 = true;
  if (typeof D === 'undefined' || !D.meses) return;

  var BASE = 'https://comercial-gc.github.io/trade-dashboard/';
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) BASE = '';
  var PK = { a: 'aqua', p: 'pai' };
  var NOME = { a: 'AquaRio', p: 'Paineiras', t: 'AquaRio + Paineiras' };
  var NOME_TIND = { a: 'AquaRio', p: 'Paineiras' };
  var COR = { a: '#005F8E', p: '#2D6A2B', t: '#0D1B2A' };
  var COR_L = { a: '#00B4D8', p: '#56C354', t: '#6B8A9E' };
  var MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  var IDX = Number(D.mesAtualIdx);
  var MA = D.meses[IDX] || {};
  var charts = {};
  var DADOS = { ind: null, fer: null, cad: null, carregado: false, erro: {} };

  // ---------------------------------------------------------------- utilidades
  function nf(v) { return v == null || isNaN(v) ? '-' : Math.round(v).toLocaleString('pt-BR'); }
  function pf(v, casas) { return v == null || !isFinite(v) ? '-' : (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas == null ? 1 : casas, maximumFractionDigits: casas == null ? 1 : casas }) + '%'; }
  function ehZero(t) { return /^0([,.]0+)?(%| p\.p\.)?$/.test(t); }
  function sinal(v, fmt) { if (v == null || !isFinite(v)) return '-'; var t = fmt(Math.abs(v)); return ehZero(t) ? t : (v > 0 ? '+' : v < 0 ? '−' : '') + t; }
  function varPct(a, b) { return b ? a / b - 1 : null; }
  function cls(v) { return v == null ? '' : v > 0 ? 'up' : v < 0 ? 'dn' : ''; }
  function pill(v, fmt) {
    var t = sinal(v, fmt || function (x) { return pf(x); });
    return '<span class="cli-pill ' + (v == null || ehZero(t) ? 'zero' : v > 0 ? 'up' : 'dn') + '">' + t + '</span>';
  }
  function el(id) { return document.getElementById(id); }
  // balão com os nomes que compõem a agência (trade_agtip.js): atributo data-agtip do nome
  function tipAg(titulo, sub, comps, unid) { return window.__tvAgTip ? window.__tvAgTip.attr(titulo, sub, comps, unid) : ''; }
  function dicComps(o) { return Object.keys(o || {}).map(function (n) { return { n: n, v: o[n] }; }); }
  // ---------------------------------------------------------------- contrato do cliente (25/11/2026, e-mail da Paula Bottino)
  // trade_contratos.json: Faturados (lista da GEFIT), Adiantamento Fixo (GRAMADO PARKS e W40) e Sem Categoria (os demais).
  // O Dash não tem CNPJ: o cliente é reconhecido pelo nome, em qualquer das grafias listadas no arquivo (e pelo nome que o
  // agrupamento de agências do Top Clientes dá a elas).
  var CONTRATOS = ['Faturados', 'Adiantamento Fixo', 'Sem Categoria'];
  var mapaContr = null, mapaClienteContr = null;
  DADOS.contr = null;
  function montaMapaContr() {
    mapaContr = {}; mapaClienteContr = {};
    ((DADOS.contr || {}).clientes || []).forEach(function (c, i) {
      [c.razao].concat(c.nomes || []).forEach(function (n) {
        [chave(n), chave(alias(n))].forEach(function (k) { if (k && !mapaContr[k]) { mapaContr[k] = c.contrato; mapaClienteContr[k] = i; } });
      });
    });
  }
  // clientes da categoria que NÃO aparecem na lista de agências do recorte (sem compra no período/parque, ou fora das bases do Dash)
  function clientesSemCompra(contrato, agencias) {
    if (!DADOS.contr) return [];
    if (!mapaContr) montaMapaContr();
    var achou = {};
    agencias.forEach(function (a) { var i = mapaClienteContr[chave(a.n)]; if (i == null) i = mapaClienteContr[chave(alias(a.n))]; if (i != null) achou[i] = true; });
    return DADOS.contr.clientes.filter(function (c, i) { return c.contrato === contrato && !achou[i]; });
  }
  function contratoDe(nome) {
    if (!DADOS.contr) return '';
    if (!mapaContr) montaMapaContr();
    return mapaContr[chave(nome)] || mapaContr[chave(alias(nome))] || 'Sem Categoria';
  }
  window.__tvContrato = { de: contratoDe };
  function pillContr(c) {
    if (!c) return '<span style="color:var(--muted)">-</span>';
    var cor = c === 'Faturados' ? ['color-mix(in srgb,#1f7a4d 15%,var(--white))', 'color-mix(in srgb,#1f7a4d 70%,var(--text))']
      : c === 'Adiantamento Fixo' ? ['color-mix(in srgb,#E8A820 20%,var(--white))', 'color-mix(in srgb,#B45309 55%,var(--text))']
        : ['color-mix(in srgb,var(--muted) 14%,var(--white))', 'var(--muted)'];
    return '<span class="cli-pill" style="background:' + cor[0] + ';color:' + cor[1] + ';white-space:nowrap">' + esc(c) + '</span>';
  }
  // dropdown "Contrato" com a contagem de agências de cada categoria no recorte da tela
  function ctrlContrato(id, valor, cnt) {
    return controle('Contrato', '<select class="cli-select" id="' + id + '"><option value="">Todos</option>' + CONTRATOS.map(function (c) {
      return '<option value="' + c + '"' + (c === valor ? ' selected' : '') + '>' + c + (cnt ? ' (' + nf(cnt[c] || 0) + ')' : '') + '</option>';
    }).join('') + '</select>');
  }
  function contaContrato(lista, nomeDe) { var o = {}; lista.forEach(function (x) { var c = contratoDe(nomeDe(x)); o[c] = (o[c] || 0) + 1; }); return o; }
  getJSON('trade_contratos.json', false).then(function (j) {
    DADOS.contr = j; mapaContr = null;
    try {
      var pg = window.__tv2Pagina;
      if (pg && RENDER[pg]) RENDER[pg]();
      if (window.curPage === 'cli' && typeof window.cliRenderAtivo === 'function') window.cliRenderAtivo();
    } catch (e) { }
  });
  // ---------------------------------------------------------------- faixa de desconto Trade (25/11/2026, ideia do Paulo)
  // trade_desconto.json (CARD Robo\trade_desconto.py): por agência e mês, bilhetes Trade do AquaRio pagos no preço do tarifário
  // Trade 10, do Trade 20, do balcão (sem desconto) ou em outro preço (acordo especial). Paineiras não tem faixa de desconto.
  var DESC_ROT = ['10%', '20%'];
  var FILTRO_DESC = ['10%', '20%', 'Sem informação'];
  var mapaDesc = null;
  DADOS.desc = null;
  function montaMapaDesc() {
    mapaDesc = {};
    var ms = (DADOS.desc || {}).meses || {};
    Object.keys(ms).forEach(function (m) {
      Object.keys(ms[m]).forEach(function (n) {
        var k = chave(alias(n)), o = mapaDesc[k] = mapaDesc[k] || {};
        o[m] = (o[m] || [0, 0, 0, 0]).map(function (x, i) { return x + (ms[m][n][i] || 0); });
      });
    });
  }
  // grafia do Top Clientes (planilha) x grafia do Local de Venda do CARD: sem nome igual, aceita o nome que começa com o outro
  // (ex.: "Go Now" e "GO NOW TOURS") ou que o contém (8+ letras), desde que haja um candidato só
  var cacheDesc = {};
  function achaDesc(nome) {
    var c = chave(alias(nome));
    if (c.length < 5) return null;
    if (!(c in cacheDesc)) {
      var ach = Object.keys(mapaDesc).filter(function (K) { return K.length >= 5 && (K.indexOf(c) === 0 || c.indexOf(K) === 0 || (c.length >= 8 && K.indexOf(c) >= 0)); });
      cacheDesc[c] = ach.length === 1 ? mapaDesc[ach[0]] : null;
    }
    return cacheDesc[c];
  }
  // faixa ATUAL do cliente (26/11/2026, pedido do Paulo: so 10% ou 20%, o que vale hoje): no ultimo mes do periodo em que ele comprou
  // pelo preco da faixa 10 ou da faixa 20 do tarifario, a faixa com mais bilhetes. Preco de balcao ou outro preco (acordo, escolar,
  // categoria diferente) nao conta e nao vira "desconto quebrado".
  function descontoDe(nome, idxs) {
    if (!DADOS.desc) return null;
    if (!mapaDesc) montaMapaDesc();
    var o = mapaDesc[chave(alias(nome))] || mapaDesc[chave(nome)] || achaDesc(nome);
    if (!o) return null;
    var mUlt = '';
    Object.keys(o).sort().forEach(function (m) {
      if (idxs && idxs.indexOf(Number(m.slice(5, 7)) - 1) < 0) return;
      var f = o[m][0] + o[m][1];
      if (f > 0 && f >= 0.5 * (f + o[m][2] + o[m][3])) mUlt = m;
    });
    if (!mUlt) return null;
    var q10 = o[mUlt][0], q20 = o[mUlt][1];
    var rot = q20 >= q10 ? '20%' : '10%';
    return { rot: rot, mes: MES[Number(mUlt.slice(5, 7)) - 1] + '/' + mUlt.slice(2, 4), q10: q10, q20: q20,
      det: 'Em ' + MES[Number(mUlt.slice(5, 7)) - 1] + '/' + mUlt.slice(2, 4) + ': ' + nf(q10) + ' bilhetes a 10% e ' + nf(q20) + ' a 20%' };
  }
  function rotDesc(d) { return d ? d.rot : 'Sem informação'; }
  function txtDesc(d) { return d ? d.rot : ''; }
  function pillDesc(d) {
    if (!d) return '<span style="color:var(--muted);font-size:10.5px">-</span>';
    var cor = d.rot === '20%' ? ['color-mix(in srgb,#1f7a4d 15%,var(--white))', 'color-mix(in srgb,#1f7a4d 70%,var(--text))']
      : ['color-mix(in srgb,var(--aqua) 14%,var(--white))', 'color-mix(in srgb,var(--aqua) 70%,var(--text))'];
    return '<span class="cli-pill" style="background:' + cor[0] + ';color:' + cor[1] + ';white-space:nowrap" title="' + esc(d.det) + '">' + esc(d.rot) + '</span>';
  }
  function ctrlDesc(id, valor, cnt) {
    return controle('Desconto', '<select class="cli-select" id="' + id + '"><option value="">Todos</option>' + FILTRO_DESC.map(function (c) {
      return '<option value="' + c + '"' + (c === valor ? ' selected' : '') + '>' + c + (cnt ? ' (' + nf(cnt[c] || 0) + ')' : '') + '</option>';
    }).join('') + '</select>');
  }
  window.__tvDesconto = { de: descontoDe };
  getJSON('trade_desconto.json', false).then(function (j) {
    DADOS.desc = j; mapaDesc = null; cacheDesc = {};
    try {
      var pg = window.__tv2Pagina;
      if (pg && RENDER[pg]) RENDER[pg]();
    } catch (e) { }
  });
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function chave(n) {
    return String(n || '').replace(/�/g, '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
      .replace(/\d{8,}/g, ' ').replace(/[^A-Z0-9& ]/g, ' ')
      .replace(/\b(LTDA|LIMITADA|ME|EPP|EIRELI|EIRELLI|SA|S A|SOCIEDADE ANONIMA)\b/g, ' ').replace(/\s+/g, ' ').trim();
  }
  // mesmo agrupamento de agências do Top Clientes (trade_patch.js expõe cliNormAlias), com fallback
  function alias(n) { try { return typeof window.cliNormAlias === 'function' ? window.cliNormAlias(n) : n; } catch (e) { return n; } }
  function ym(ano, m0) { return ano + '-' + String(m0 + 1).padStart(2, '0'); }
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dataBR(s) { return s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '-'; }
  function mesLbl(k) { return MES[Number(k.slice(5, 7)) - 1] + '/' + k.slice(2, 4); }
  function kill(id) { if (charts[id]) { charts[id].destroy(); delete charts[id]; } }
  function grade() { var dk = document.documentElement.getAttribute('data-theme') === 'dark'; return { grid: dk ? '#2b333b' : '#E6EEF3', txt: dk ? '#93A2AC' : '#6B8A9E' }; }
  function tinta() { return document.documentElement.getAttribute('data-theme') === 'dark' ? '#E7ECEF' : '#0D1B2A'; } // linha de meta / total
  function eixos(extra) {
    var g = grade();
    var o = { x: { grid: { display: false }, ticks: { color: g.txt, font: { size: 10 } } },
      y: { grid: { color: g.grid }, ticks: { color: g.txt, font: { size: 10 }, callback: function (v) { return nf(v); } }, beginAtZero: true } };
    return Object.assign(o, extra || {});
  }
  function grafico(id, cfg) {
    kill(id);
    var c = el(id);
    if (!c || typeof Chart === 'undefined') return null;
    cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { labels: { boxWidth: 10, font: { size: 10.5 }, color: grade().txt } } } }, cfg.options || {});
    charts[id] = new Chart(c, cfg);
    return charts[id];
  }
  function seg(id, opcoes, valor, aoMudar) {
    var h = '<div class="cli-seg" id="' + id + '">';
    opcoes.forEach(function (o) {
      h += '<button class="cli-seg-btn' + (o[0] === valor ? ' on-n' : '') + '" data-v="' + o[0] + '">' + o[1] + '</button>';
    });
    h += '</div>';
    setTimeout(function () {
      var w = el(id);
      if (!w) return;
      w.querySelectorAll('button').forEach(function (b) {
        b.onclick = function () {
          w.querySelectorAll('button').forEach(function (x) { x.classList.remove('on-n'); });
          b.classList.add('on-n');
          aoMudar(b.getAttribute('data-v'));
        };
      });
    }, 0);
    return h;
  }
  function rotulo(t) { return '<span style="font-size:10.5px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.5px">' + t + '</span>'; }
  function controle(t, html) { return '<div style="display:flex;flex-direction:column;gap:3px">' + rotulo(t) + html + '</div>'; }
  function kpi(lbl, val, sub, delta, cor) {
    return '<div class="cli-kpi-card"><div class="cli-kpi-label">' + lbl + '</div><div class="cli-kpi-val" style="color:' + (cor || 'var(--text)') + '">' + val + '</div>' +
      (sub ? '<div class="cli-kpi-sub">' + sub + '</div>' : '') + (delta ? '<div class="cli-kpi-delta">' + delta + '</div>' : '') + '</div>';
  }
  function aviso(t) { return '<div class="nota">' + t + '</div>'; }
  function carregando(id, oque) {
    var e = DADOS.erro[oque];
    el(id).innerHTML = e ? aviso('⚠️ Não foi possível carregar <strong>' + oque + '</strong> (' + esc(e) + '). Os números desta aba dependem dele.')
      : '<div class="cc" style="text-align:center;color:var(--muted);font-size:12px">Carregando dados…</div>';
  }

  // datas de referência
  var DIA_ATUAL = Number(MA.diaAtual) || 0;
  var DATA_REF = MA.isFechado ? null : new Date(2026, IDX, DIA_ATUAL);
  var REF_TXT = MA.isFechado ? 'mês fechado' : 'parcial até ' + String(DIA_ATUAL).padStart(2, '0') + '/' + String(IDX + 1).padStart(2, '0');

  // ---------------------------------------------------------------- carga dos JSONs
  function getJSON(nome, obrig) {
    return fetch(BASE + nome + '?v=' + Date.now()).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).catch(function (e) { if (obrig) DADOS.erro[nome] = e.message; return null; });
  }
  var promessa = Promise.all([getJSON('trade_indicadores.json', true), getJSON('feriados_mercados.json', true),
    getJSON('trade_agencias_cadastro.json', false), getJSON('trade_extra.json', false)]).then(function (r) {
    DADOS.ind = r[0]; DADOS.fer = r[1]; DADOS.cad = r[2]; DADOS.extra = r[3]; DADOS.carregado = true;
    if (window.__tv2Pagina && RENDER[window.__tv2Pagina]) RENDER[window.__tv2Pagina]();
  });

  // ================================================================ OBZ
  // Trade oficial e meta do mês i (0 = jan/26) para o parque k ('a', 'p' ou 't' = AquaRio + Paineiras)
  function obzMes(i, k) {
    var m = D.meses[i];
    if (!m) return null;
    var ks = k === 't' ? ['a', 'p'] : [k];
    var o = { i: i, real: 0, meta: 0, r25: 0, fechado: !!m.isFechado, dia: Number(m.diaAtual) || 0, diasMes: m.diasMes };
    ks.forEach(function (x) {
      var d = m[PK[x]] || {};
      o.real += d.real26 || 0; o.meta += d.obz || 0; o.r25 += d.real25 || 0;
    });
    return o;
  }
  function tradeMesCheio(ano, i, k) { // mês fechado inteiro (para o mês anterior)
    var ks = k === 't' ? ['a', 'p'] : [k], s = 0;
    ks.forEach(function (x) {
      if (ano === 2026) s += (D.hist26[PK[x]] || [])[i] || 0;
      else s += i < IDX && D.meses[i] ? (D.meses[i][PK[x]].real25 || 0) : ((D.hist25[PK[x]] || [])[i] || 0);
    });
    return s;
  }
  function escMes(i) {
    var m = D.meses[i], e = m && m.escolarAppai && m.escolarAppai.aqua;
    if (!e) return null;
    return { i: i, real: e.esc26 || 0, meta: e.escMeta || 0, r25: e.esc25 || 0, fechado: !!m.isFechado, dia: Number(m.diaAtual) || 0, diasMes: m.diasMes };
  }
  // comparação com o mês anterior: mês fechado = total x total; mês em andamento = média diária
  // (o parcial nunca é comparado com o mês anterior inteiro)
  function vsMesAnterior(o, anterior) {
    if (anterior == null) return { abs: null, pct: null, txt: '' };
    if (o.fechado) return { abs: o.real - anterior.real, pct: varPct(o.real, anterior.real), txt: 'total do mês' };
    var dAnt = anterior.diasMes || 30;
    var md = o.real / Math.max(o.dia, 1), mdAnt = anterior.real / dAnt;
    return { abs: md - mdAnt, pct: varPct(md, mdAnt), txt: 'média diária (' + o.dia + ' dias x ' + dAnt + ' dias)', diario: true };
  }
  function anteriorTrade(i, k) {
    if (i > 0) { var p = obzMes(i - 1, k); p.diasMes = D.meses[i - 1].diasMes; return p; }
    return { real: tradeMesCheio(2025, 11, k), diasMes: 31 };
  }
  function anteriorEsc(i) {
    if (i > 0) return escMes(i - 1);
    var s = (D.appaiEscolarHist.serie || []).filter(function (x) { return x.label === 'Dez/25'; })[0];
    return s ? { real: s.aqua.escolas || 0, diasMes: 31 } : null;
  }
  function saldoCard(lbl, o, cor, unid) {
    if (!o) return '';
    var falta = o.meta - o.real, ating = o.meta ? o.real / o.meta : null;
    var restam = o.fechado ? 0 : Math.max((o.diasMes || 30) - o.dia, 0);
    var ritmoAtual = o.dia ? o.real / o.dia : null;
    var linhas;
    if (!o.meta) {
      linhas = '<div class="cli-kpi-sub">Sem meta OBZ cadastrada para o mês.</div>';
    } else if (falta <= 0) {
      linhas = '<div class="cli-kpi-delta" style="color:var(--up)">✔ Meta atingida · ' + nf(-falta) + ' ' + unid + ' acima</div>';
    } else {
      linhas = '<div class="cli-kpi-delta" style="color:var(--dn)">Faltam ' + nf(falta) + ' ' + unid + '</div>' +
        (restam ? '<div class="cli-kpi-sub">Ritmo necessário: ' + nf(falta / restam) + '/dia nos ' + restam + ' dias restantes · ritmo atual ' + nf(ritmoAtual) + '/dia</div>' : '');
    }
    return '<div class="cli-kpi-card" style="border-top:3px solid ' + cor + '"><div class="cli-kpi-label">' + lbl + '</div>' +
      '<div style="display:flex;gap:18px;align-items:flex-end;flex-wrap:wrap">' +
      '<div><div class="cli-kpi-val">' + nf(o.real) + '</div><div class="cli-kpi-sub">realizado (' + (o.fechado ? 'mês fechado' : 'até dia ' + o.dia) + ')</div></div>' +
      '<div><div class="cli-kpi-val" style="color:var(--muted)">' + nf(o.meta) + '</div><div class="cli-kpi-sub">meta do mês</div></div>' +
      '<div><div class="cli-kpi-val" style="color:' + (ating == null ? 'var(--muted)' : ating >= 1 ? 'var(--up)' : 'var(--dn)') + '">' + (ating == null ? '-' : pf(ating)) + '</div><div class="cli-kpi-sub">atingimento</div></div></div>' +
      linhas + '</div>';
  }
  var obzEstado = { k: 't' };
  // 3 faixas (UX, 26/10): >= 100% da meta verde, 95 a 99,9% âmbar, abaixo de 95% vermelho. No mês em andamento
  // a meta é proporcional aos dias já passados.
  function corAting(o) {
    if (!o || !o.meta) return '#B8C4CC';
    var r = o.real / (o.fechado ? o.meta : o.meta * o.dia / o.diasMes);
    return r >= 1 ? '#1B8A4C' : r >= 0.95 ? '#E8A820' : '#C0392B';
  }
  function renderOBZ() {
    var pg = el('tv2-obz-corpo');
    var k = obzEstado.k;
    var html = '';
    // ---- quanto falta (mês atual)
    html += '<div class="sec" style="margin-top:6px"><div><div class="sec-t">QUANTO FALTA PARA A META · ' + (MA.nome || '') + '</div>' +
      '<div class="sec-s">Saldo = meta mensal − realizado acumulado (' + REF_TXT + '). Meta já batida aparece como "acima", nunca como saldo negativo.</div></div><span class="badge">' + REF_TXT + '</span></div>';
    html += '<div class="cli-kpis-ag" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">' +
      saldoCard('Trade · AquaRio', obzMes(IDX, 'a'), COR.a, 'bilhetes') +
      saldoCard('Trade · Paineiras', obzMes(IDX, 'p'), COR.p, 'bilhetes') + '</div>';
    // ---- gráfico Trade x OBZ
    var ms = [];
    for (var i = 0; i <= IDX; i++) ms.push(obzMes(i, k));
    html += '<div class="cc" style="margin-bottom:14px"><div class="cc-h"><div class="cc-t">Visitação Trade x OBZ · ' + NOME[k] + ' · 2026</div>' +
      '<div class="cc-s">Barras = realizado (verde: meta batida; âmbar: 95 a 99,9%; vermelho: abaixo de 95%; no mês em andamento a comparação é com a meta proporcional aos dias já passados) · linha = meta OBZ · tracejado = 2025 no mesmo período · ' + mesLbl(ym(2026, IDX)) + ' ' + REF_TXT + '</div></div>' +
      '<div style="height:260px"><canvas id="tv2-c-obz"></canvas></div></div>';
    html += tabelaOBZ(ms, function (o) { return anteriorTrade(o.i, k); }, 'Trade');
    html += aviso('ℹ️ <strong>Escolar</strong> (meta, receita, share e escolas) está na aba <strong>🎒 Escolas - Trade</strong>. <strong>Como ler:</strong> realizado e meta vêm da planilha TRADE (linha "Parcial:", a mesma do fechamento com o time). ' +
      'O mês em andamento é comparado com 2025 até o mesmo dia e com o mês anterior pela <strong>média diária</strong>, para não comparar parcial com mês inteiro. ' +
      'BioParque fica fora: saiu do grupo em ago/26.');
    pg.innerHTML = html;
    var cores = ms.map(function (o) { return corAting(o); });
    grafico('tv2-c-obz', { type: 'bar', data: { labels: ms.map(function (o) { return MES[o.i]; }), datasets: [
      { type: 'line', label: 'Meta OBZ', data: ms.map(function (o) { return o.meta || null; }), borderColor: tinta(), backgroundColor: tinta(), borderWidth: 2, pointRadius: 3, order: 0 },
      { type: 'line', label: '2025 (mesmo período)', data: ms.map(function (o) { return o.r25 || null; }), borderColor: '#9AA9B4', borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0, order: 1 },
      { label: 'Realizado 2026', data: ms.map(function (o) { return o.real; }), backgroundColor: cores, borderRadius: 4, order: 2 }] },
      options: { scales: eixos(), plugins: { tooltip: { callbacks: { afterBody: function (it) { var o = ms[it[0].dataIndex]; return o.meta ? 'Atingimento: ' + pf(o.real / o.meta) + (o.fechado ? '' : ' (' + REF_TXT + ')') : 'Sem meta'; } } } } } });
  }
  function tabelaOBZ(lista, anterior, nome) {
    var h = '<div class="cc" style="margin-bottom:14px;overflow-x:auto"><table class="cli-tbl"><thead><tr><th>Mês</th><th style="text-align:right">Meta OBZ</th><th style="text-align:right">Realizado</th>' +
      '<th style="text-align:right">Atingimento</th><th style="text-align:right">Saldo</th><th style="text-align:right">2025 mesmo período</th><th style="text-align:right">vs 2025</th>' +
      '<th style="text-align:right">vs mês anterior</th></tr></thead><tbody>';
    for (var x = lista.length - 1; x >= 0; x--) {
      var o = lista[x];
      if (!o) continue;
      var ant = vsMesAnterior(o, anterior(o));
      var saldo = o.meta ? o.meta - o.real : null;
      h += '<tr><td><strong>' + MES[o.i] + '/26</strong>' + (o.fechado ? '' : ' <span class="cli-pill novo">' + REF_TXT + '</span>') + '</td>' +
        '<td style="text-align:right">' + (o.meta ? nf(o.meta) : '<span style="color:var(--muted)">sem meta</span>') + '</td>' +
        '<td style="text-align:right"><strong>' + nf(o.real) + '</strong></td>' +
        '<td style="text-align:right">' + (o.meta ? '<span class="cli-pill ' + (o.real >= o.meta ? 'up' : 'dn') + '">' + pf(o.real / o.meta) + '</span>' : '-') + '</td>' +
        '<td style="text-align:right">' + (saldo == null ? '-' : saldo <= 0 ? '<span style="color:var(--up);font-weight:700">batida (+' + nf(-saldo) + ')</span>' : '<span style="color:var(--dn);font-weight:700">faltam ' + nf(saldo) + '</span>') + '</td>' +
        '<td style="text-align:right">' + nf(o.r25) + '</td>' +
        '<td style="text-align:right">' + sinal(o.real - o.r25, nf) + ' ' + pill(varPct(o.real, o.r25)) + '</td>' +
        '<td style="text-align:right" title="' + esc(ant.txt) + '">' + (ant.diario ? sinal(ant.abs, nf) + '/dia ' : sinal(ant.abs, nf) + ' ') + pill(ant.pct) + '</td></tr>';
    }
    return h + '</tbody></table></div>';
  }

  // ================================================================ dados dos brutos (trade_indicadores.json)
  function periodoMeses(cod) { // lista de 'AAAA-MM' do período escolhido, até o último mês com dado
    var ult = ym(2026, IDX), out = [];
    var ini = cod === '12m' ? (function () { var d = new Date(2026, IDX - 11, 1); return ym(d.getFullYear(), d.getMonth()); })()
      : cod === '2026' ? '2026-01' : cod === '2025' ? '2025-01' : '2025-01';
    var fim = cod === '2025' ? '2025-12' : ult;
    for (var a = 2025; a <= 2026; a++) for (var m = 0; m < 12; m++) { var kk = ym(a, m); if (kk >= ini && kk <= fim) out.push(kk); }
    return out;
  }
  var PERIODOS = [['12m', 'Últimos 12 meses'], ['2026', '2026'], ['2025', '2025'], ['tudo', 'Jan/25 em diante']];
  function parquesSel(k) { return k === 't' ? ['a', 'p'] : [k]; }
  function blocos(k, meses) { // [{parque, mes, bloco}]
    var out = [], P = (DADOS.ind && DADOS.ind.parques) || {};
    parquesSel(k).forEach(function (x) {
      meses.forEach(function (m) { var b = (P[NOME_TIND[x]] || {})[m]; if (b) out.push({ p: x, m: m, b: b }); });
    });
    return out;
  }
  function mesesFaltando(k, meses) {
    var P = (DADOS.ind && DADOS.ind.parques) || {}, f = [];
    parquesSel(k).forEach(function (x) { meses.forEach(function (m) { if (!(P[NOME_TIND[x]] || {})[m]) f.push(NOME[x] + ' ' + mesLbl(m)); }); });
    return f;
  }
  // Calibração (validação de 26/10/2026): o total do bruto bate com a visitação oficial, mas o B2B pela regra
  // do bruto só bate com o Trade oficial desde out/26 (antes a planilha TRADE era preenchida pelo CARD e pela
  // planilha de agências; ex.: AquaRio jan/25 bruto 24.252 x oficial 11.224). Por isso a distribuição por dia
  // vem do bruto e o total de cada mês é levado ao oficial (Trade = planilha TRADE, total = Controladoria).
  function fatorOficial(x) {
    var a = Number(x.m.slice(0, 4)), i = Number(x.m.slice(5, 7)) - 1, tot = 0, b2b = 0;
    Object.keys(x.b.dias).forEach(function (ds) { tot += x.b.dias[ds][0]; b2b += x.b.dias[ds][1]; });
    var of = a === 2026 ? (D.hist26[PK[x.p]] || [])[i] : tradeMesCheio(2025, i, x.p);
    var par = a === 2026 ? (D.histPar26[PK[x.p]] || [])[i] : parque2025(x.p, i);
    return { b2b: b2b && typeof of === 'number' && of > 0 ? of / b2b : 1, tot: tot && typeof par === 'number' && par > 0 ? par / tot : 1 };
  }
  function tipoDia(ds) {
    var fer = (DADOS.ind && DADOS.ind.feriadosRio) || {};
    if (fer[ds]) return 'fer';
    var w = new Date(ds + 'T12:00:00').getDay();
    return w === 0 || w === 6 ? 'fds' : 'du';
  }

  // ================================================================ INDICADORES PARQUES
  var indEstado = { k: 't', per: '12m' };
  // Visitação de 2025 do mês inteiro: a do Histórico do Dash de Performance (trade_indicadores.json, parque2025).
  // O HTML só tem jan-set/25 inteiros: out/25 lá é o mesmo período do mês corrente (1 a 25/10) e nov/dez vêm vazios.
  function parque2025(x, i) {
    var v = ((DADOS.ind && DADOS.ind.parque2025) || {})[NOME_TIND[x]];
    var k = ym(2025, i);
    if (v && typeof v[k] === 'number') return v[k];
    return i < IDX ? ((D.histPar25 || {})[PK[x]] || [])[i] : null;
  }
  function serieMensal(k) { // B2B oficial, total do parque (Controladoria), B2C = total − B2B
    var out = [];
    [2025, 2026].forEach(function (ano) {
      for (var i = 0; i < 12; i++) {
        if (ano === 2026 && i > IDX) break;
        var b2b = 0, tot = 0, ok = true;
        parquesSel(k).forEach(function (x) {
          var t = ano === 2026 ? (D.hist26[PK[x]] || [])[i] : tradeMesCheio(2025, i, x);
          var p = ano === 2026 ? (D.histPar26[PK[x]] || [])[i] : parque2025(x, i);
          if (typeof t !== 'number' || typeof p !== 'number' || !p) ok = false;
          b2b += t || 0; tot += p || 0;
        });
        if (ok) out.push({ k: ym(ano, i), b2b: b2b, tot: tot, b2c: tot - b2b, parcial: ano === 2026 && i === IDX && !MA.isFechado });
      }
    });
    return out;
  }
  function renderInd() {
    var pg = el('tv2-ind-corpo');
    var k = indEstado.k, meses = periodoMeses(indEstado.per);
    var html = '';
    // 4.1
    var s = serieMensal(k).filter(function (x) { return meses.indexOf(x.k) >= 0; });
    html += '<div class="sec" style="margin-top:6px"><div><div class="sec-t">EVOLUÇÃO MENSAL · B2B, B2C E TOTAL</div>' +
      '<div class="sec-s">B2B = Trade oficial (planilha TRADE) · Total = visitação do parque (Controladoria) · B2C = Total − B2B, sem somar categorias que se sobrepõem</div></div>' +
      '<span class="badge">' + NOME[k] + '</span></div>';
    html += '<div class="cc" style="margin-bottom:14px"><div class="cc-h"><div class="cc-t">Visitação mensal · ' + NOME[k] + '</div><div class="cc-s">' +
      (s.some(function (x) { return x.parcial; }) ? mesLbl(ym(2026, IDX)) + ' ' + REF_TXT + ' (ponto vazado)' : '') + '</div></div><div style="height:270px"><canvas id="tv2-c-b2b"></canvas></div>';
    if (s.length) {
      var ult = s[s.length - 1];
      html += '<div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:10px;font-size:11px;color:var(--muted)">Share B2B no período: <strong style="color:var(--text)">' +
        pf(s.reduce(function (a, x) { return a + x.b2b; }, 0) / s.reduce(function (a, x) { return a + x.tot; }, 0)) + '</strong> · último mês (' + mesLbl(ult.k) + '): <strong style="color:var(--text)">' + pf(ult.b2b / ult.tot) + '</strong></div>';
    }
    html += '</div>';
    // 4.2 a 4.4 dependem dos brutos
    html += '<div id="tv2-ind-brutos"></div>';
    pg.innerHTML = html;
    grafico('tv2-c-b2b', { type: 'line', data: { labels: s.map(function (x) { return mesLbl(x.k); }), datasets: [
      { label: 'Total', data: s.map(function (x) { return x.tot; }), borderColor: tinta(), backgroundColor: tinta(), borderWidth: 2.5, tension: .25, pointRadius: s.map(function (x) { return x.parcial ? 5 : 2.5; }), pointBackgroundColor: s.map(function (x) { return x.parcial ? 'transparent' : tinta(); }) },
      { label: 'B2C', data: s.map(function (x) { return x.b2c; }), borderColor: '#E8A820', backgroundColor: '#E8A820', borderWidth: 2, tension: .25, pointRadius: 2.5 },
      { label: 'B2B (Trade)', data: s.map(function (x) { return x.b2b; }), borderColor: COR[k === 't' ? 'a' : k], backgroundColor: COR[k === 't' ? 'a' : k], borderWidth: 2, tension: .25, pointRadius: 2.5 }] },
      options: { scales: eixos(), plugins: { tooltip: { callbacks: { afterBody: function (it) { var x = s[it[0].dataIndex]; return 'Share B2B: ' + pf(x.b2b / x.tot) + (x.parcial ? ' · ' + REF_TXT : ''); } } } } } });
    if (!DADOS.carregado || !DADOS.ind) { carregando('tv2-ind-brutos', 'trade_indicadores.json'); return; }
    renderIndBrutos(k, meses);
  }
  function renderIndBrutos(k, meses) {
    var bl = blocos(k, meses), falt = mesesFaltando(k, meses);
    var html = '';
    if (falt.length) html += aviso('⚠️ Sem bruto de bilheteria para: ' + esc(falt.join(', ')) + '. Esses meses ficam fora das análises abaixo (não viram zero).');
    // ---- 4.2 tipo de dia
    var G = { du: { n: 0, tot: 0, b2b: 0 }, fds: { n: 0, tot: 0, b2b: 0 }, fer: { n: 0, tot: 0, b2b: 0 } };
    var porMes = {};
    var diasVistos = {};
    bl.forEach(function (x) {
      var f = fatorOficial(x);
      Object.keys(x.b.dias).forEach(function (ds) {
        var v = x.b.dias[ds], t = tipoDia(ds);
        if (!v[0]) return; // parque fechado / sem venda
        if (!diasVistos[ds]) { diasVistos[ds] = true; G[t].n++; (porMes[x.m] = porMes[x.m] || { du: { n: 0, tot: 0 }, fds: { n: 0, tot: 0 }, fer: { n: 0, tot: 0 } })[t].n++; }
        var tot = v[0] * f.tot, b2b = Math.min(v[1] * f.b2b, tot);
        G[t].tot += tot; G[t].b2b += b2b;
        porMes[x.m][t].tot += tot;
      });
    });
    var totG = G.du.tot + G.fds.tot + G.fer.tot;
    var NOM = { du: 'Dia útil', fds: 'Fim de semana', fer: 'Feriado' };
    html += '<div class="sec" style="margin-top:18px"><div><div class="sec-t">DIA ÚTIL X FIM DE SEMANA X FERIADO</div>' +
      '<div class="sec-s">Comparação pela <strong>média diária</strong> (cada grupo tem um número de dias diferente). Feriado = feriado nacional, estadual (RJ) ou municipal (Rio), mesmo caindo no fim de semana. Distribuição por dia dos brutos de bilheteria, com o total de cada mês ajustado ao oficial (Trade da planilha TRADE e visitação da Controladoria).</div></div></div>';
    html += '<div class="cc" style="margin-bottom:14px;overflow-x:auto"><table class="cli-tbl"><thead><tr><th>Tipo de dia</th><th style="text-align:right">Dias</th><th style="text-align:right">Média diária total</th>' +
      '<th style="text-align:right">Média B2B</th><th style="text-align:right">Média B2C</th><th style="text-align:right">Share B2B</th><th style="text-align:right">Volume total</th><th style="text-align:right">% do volume</th><th style="text-align:right">Índice vs dia útil</th></tr></thead><tbody>';
    var mdDu = G.du.n ? G.du.tot / G.du.n : null;
    ['du', 'fds', 'fer'].forEach(function (t) {
      var g = G[t];
      var md = g.n ? g.tot / g.n : null;
      html += '<tr><td><strong>' + NOM[t] + '</strong></td><td style="text-align:right">' + g.n + '</td><td style="text-align:right"><strong>' + nf(md) + '</strong></td>' +
        '<td style="text-align:right">' + nf(g.n ? g.b2b / g.n : null) + '</td><td style="text-align:right">' + nf(g.n ? (g.tot - g.b2b) / g.n : null) + '</td>' +
        '<td style="text-align:right">' + pf(g.tot ? g.b2b / g.tot : null) + '</td><td style="text-align:right">' + nf(g.tot) + '</td><td style="text-align:right">' + pf(totG ? g.tot / totG : null) + '</td>' +
        '<td style="text-align:right">' + (md && mdDu ? (md / mdDu).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + 'x' : '-') + '</td></tr>';
    });
    html += '</tbody></table></div>';
    html += '<div class="cc" style="margin-bottom:14px"><div class="cc-h"><div class="cc-t">Média diária por mês e tipo de dia</div><div class="cc-s">Mostra os meses em que a diferença entre fim de semana e dia útil aumenta</div></div><div style="height:240px"><canvas id="tv2-c-dia"></canvas></div></div>';
    // ---- 4.3 eventos
    html += '<div class="sec" style="margin-top:18px"><div><div class="sec-t">EVENTOS E FATORES DE IMPACTO</div>' +
      '<div class="sec-s">Registros da aba Eventos (planilha TRADE). Visitação do dia (bruto) x média dos mesmos dias da semana do mês sem evento: é o que foi observado, não prova que o evento causou a variação.</div></div></div>';
    html += '<div class="cc" style="margin-bottom:14px;overflow-x:auto" id="tv2-eventos"></div>';
    // ---- 4.4 antecedência
    html += '<div class="sec" style="margin-top:18px"><div><div class="sec-t">ANTECEDÊNCIA DE COMPRA · B2B X B2C</div>' +
      '<div class="sec-s">Dias entre a data da venda e a data de utilização. Venda depois do uso ou data inválida = "sem data" (fora das médias). 60 dias ou mais contam como 60 na média. B2B aqui é pela regra do bruto (mesma do Trade oficial desde out/26); antes disso ela classifica mais bilhetes como B2B do que a planilha.</div></div></div>';
    html += '<div id="tv2-antec"></div>';
    el('tv2-ind-brutos').innerHTML = html;
    var ms = meses.filter(function (m) { return porMes[m]; });
    grafico('tv2-c-dia', { type: 'bar', data: { labels: ms.map(mesLbl), datasets: ['du', 'fds', 'fer'].map(function (t, n) {
      return { label: NOM[t], data: ms.map(function (m) { var g = porMes[m][t]; return g.n ? Math.round(g.tot / g.n) : null; }), backgroundColor: ['#9AA9B4', COR[k === 't' ? 'a' : k], '#E8A820'][n], borderRadius: 3 };
    }) }, options: { scales: eixos() } });
    renderEventos(k, meses, bl);
    renderAntec(bl, meses);
  }
  function renderEventos(k, meses, bl) {
    var mapaPq = { a: /AQUA/i, p: /PAINEIRAS/i };
    var dias = {}; // parque -> ds -> total
    bl.forEach(function (x) { var d = dias[x.p] = dias[x.p] || {}; Object.keys(x.b.dias).forEach(function (ds) { d[ds] = x.b.dias[ds][0]; }); });
    var evs = (D.eventosRio || []).filter(function (e) { return e.data && meses.indexOf(e.data.slice(0, 7)) >= 0; });
    var linhas = [];
    var comEvento = {};
    evs.forEach(function (e) { parquesSel(k).forEach(function (x) { if (mapaPq[x].test(e.parque || '')) (comEvento[x] = comEvento[x] || {})[e.data] = true; }); });
    evs.forEach(function (e) {
      parquesSel(k).forEach(function (x) {
        if (!mapaPq[x].test(e.parque || '')) return;
        var d = dias[x] || {}, v = d[e.data];
        var w = new Date(e.data + 'T12:00:00').getDay(), ref = [], mesE = e.data.slice(0, 7);
        Object.keys(d).forEach(function (ds) {
          if (ds.slice(0, 7) === mesE && ds !== e.data && !(comEvento[x] || {})[ds] && new Date(ds + 'T12:00:00').getDay() === w && d[ds] > 0) ref.push(d[ds]);
        });
        var mref = ref.length ? ref.reduce(function (a, b) { return a + b; }, 0) / ref.length : null;
        linhas.push({ e: e, p: x, v: v, ref: mref, n: ref.length });
      });
    });
    linhas.sort(function (a, b) { return a.e.data !== b.e.data ? (a.e.data < b.e.data ? 1 : -1) : (a.p < b.p ? -1 : a.p > b.p ? 1 : 0); });
    var cats = {};
    linhas.forEach(function (l) { cats[l.e.categoria || '-'] = (cats[l.e.categoria || '-'] || 0) + 1; });
    var h = '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;align-items:center">' + rotulo('Categoria') + '<select class="cli-select" id="tv2-ev-cat"><option value="">Todas (' + linhas.length + ')</option>' +
      Object.keys(cats).sort().map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + ' (' + cats[c] + ')</option>'; }).join('') + '</select></div><div id="tv2-ev-tab"></div>';
    el('tv2-eventos').innerHTML = linhas.length ? h : '<div style="font-size:12px;color:var(--muted)">Nenhum evento cadastrado na aba Eventos para o período e parque escolhidos.</div>';
    function tab() {
      var c = (el('tv2-ev-cat') || {}).value || '';
      var ls = linhas.filter(function (l) { return !c || (l.e.categoria || '-') === c; });
      var t = '<table class="cli-tbl"><thead><tr><th>Data</th><th>Parque</th><th>Categoria</th><th>Evento (cadastrado)</th><th style="text-align:right">Visitação do dia</th><th style="text-align:right">Referência</th><th style="text-align:right">Observado</th></tr></thead><tbody>';
      var visto = {};
      ls.slice(0, 150).forEach(function (l) {
        var dlt = l.v != null && l.ref ? l.v / l.ref - 1 : null;
        var g = l.e.data + '|' + l.p;
        if (visto[g]) { // mesmo dia e parque: o número do dia aparece uma vez só
          t += '<tr><td style="white-space:nowrap;color:var(--muted)">' + dataBR(l.e.data) + '</td><td style="color:var(--muted)">' + NOME[l.p] + '</td><td style="font-size:10.5px;color:var(--muted)">' + esc(l.e.categoria) + '</td>' +
            '<td style="font-size:11px;max-width:420px">' + esc(l.e.evento) + '</td><td colspan="3" style="text-align:center;font-size:10.5px;color:var(--muted)">mesmo dia da linha acima</td></tr>';
          return;
        }
        visto[g] = true;
        t += '<tr><td style="white-space:nowrap">' + dataBR(l.e.data) + '</td><td>' + NOME[l.p] + '</td><td style="font-size:10.5px;color:var(--muted)">' + esc(l.e.categoria) + '</td>' +
          '<td style="font-size:11px;max-width:420px">' + esc(l.e.evento) + '</td><td style="text-align:right">' + (l.v == null ? '<span style="color:var(--muted)">sem dado</span>' : nf(l.v)) + '</td>' +
          '<td style="text-align:right" title="média de ' + l.n + ' dias iguais do mês sem evento">' + nf(l.ref) + '</td><td style="text-align:right">' + pill(dlt) + '</td></tr>';
      });
      t += '</tbody></table>' + (ls.length > 150 ? '<div class="cc-s" style="margin-top:6px">Mostrando os 150 mais recentes de ' + ls.length + '.</div>' : '');
      el('tv2-ev-tab').innerHTML = t;
    }
    if (linhas.length) { tab(); el('tv2-ev-cat').onchange = tab; }
  }
  // Quebra de base (conferida em 26/10/2026): no Paineiras, até jul/26 a DATA_VENDA do bruto não é a data real
  // da compra (B2C com 95% "no mesmo dia" e, de ago/25 a jul/26, B2B com 0 dia); a partir de ago/26 o padrão
  // muda de uma vez para 3-4 dias. Antecedência do Paineiras só conta de ago/26 em diante. AquaRio: série toda.
  var ANTEC_DESDE = { a: '2025-01', p: '2026-08' };
  function antecOk(x) { return x.m >= ANTEC_DESDE[x.p]; }
  function avisoAntec(bl) {
    var fora = bl.filter(function (x) { return !antecOk(x); });
    return fora.length ? aviso('⚠️ Paineiras antes de ago/26 fica fora da antecedência: até jul/26 a data de venda do bruto não é a data real da compra ' +
      '(quase tudo aparece como compra no mesmo dia) e em ago/26 o padrão muda de uma vez. ' + fora.length + ' mês(es) do filtro excluído(s) só desta análise.') : '';
  }
  var FAIXAS_ANT = [[0, 0, 'Mesmo dia'], [1, 2, '1–2 dias'], [3, 7, '3–7 dias'], [8, 14, '8–14 dias'], [15, 30, '15–30 dias'], [31, 59, '31–59 dias'], [60, 60, '60+ dias']];
  function resumoHist(h) {
    var n = 0, s = 0;
    h.forEach(function (q, d) { n += q; s += q * d; });
    var med = null, ac = 0;
    for (var d = 0; d < h.length; d++) { ac += h[d]; if (ac >= n / 2) { med = d; break; } }
    return { n: n, media: n ? s / n : null, mediana: med, faixas: FAIXAS_ANT.map(function (f) { var q = 0; for (var d = f[0]; d <= f[1]; d++) q += h[d] || 0; return n ? q / n : null; }) };
  }
  function somaHist(bl, seg) {
    var max = (DADOS.ind.antMax || 60) + 1, h = new Array(max).fill(0), sem = 0;
    bl.forEach(function (x) {
      var a = x.b.ant;
      if (seg !== 'b2c') a.b2b.forEach(function (q, d) { h[d] += q; });
      if (seg !== 'b2b') a.b2c.forEach(function (q, d) { h[d] += q; });
      sem += seg === 'b2b' ? a.sem[0] : seg === 'b2c' ? a.sem[1] : a.sem[0] + a.sem[1];
    });
    var r = resumoHist(h); r.sem = sem; return r;
  }
  function renderAntec(bl0, meses) {
    var bl = bl0.filter(antecOk);
    var R = { b2b: somaHist(bl, 'b2b'), b2c: somaHist(bl, 'b2c'), tot: somaHist(bl, 'tot') };
    var NOM = { b2b: 'B2B (Trade)', b2c: 'B2C', tot: 'Total' };
    var h = avisoAntec(bl0) + '<div class="cli-kpis-ag" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">';
    ['b2b', 'b2c', 'tot'].forEach(function (s) {
      var r = R[s];
      h += kpi(NOM[s], r.media == null ? '-' : r.media.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' dias', 'mediana ' + (r.mediana == null ? '-' : r.mediana + ' dias') + ' · compra no mesmo dia ' + pf(r.faixas[0]),
        '<span style="color:var(--muted);font-weight:500">' + nf(r.n) + ' bilhetes com data · ' + nf(r.sem) + ' sem data</span>');
    });
    h += '</div><div class="row2"><div class="cc"><div class="cc-h"><div class="cc-t">Distribuição por faixa de antecedência</div><div class="cc-s">% dos bilhetes com data válida em cada faixa</div></div><div style="height:240px"><canvas id="tv2-c-antf"></canvas></div></div>' +
      '<div class="cc"><div class="cc-h"><div class="cc-t">Antecedência média por mês</div><div class="cc-s">Média em dias (60+ conta como 60)</div></div><div style="height:240px"><canvas id="tv2-c-antm"></canvas></div></div></div>';
    el('tv2-antec').innerHTML = h;
    grafico('tv2-c-antf', { type: 'bar', data: { labels: FAIXAS_ANT.map(function (f) { return f[2]; }), datasets: ['b2b', 'b2c', 'tot'].map(function (s, n) {
      return { label: NOM[s], data: R[s].faixas.map(function (v) { return v == null ? null : +(v * 100).toFixed(1); }), backgroundColor: ['#005F8E', '#E8A820', '#9AA9B4'][n], borderRadius: 3 };
    }) }, options: { scales: eixos({ y: { grid: { color: grade().grid }, ticks: { color: grade().txt, callback: function (v) { return v + '%'; } }, beginAtZero: true } }) } });
    var ms = meses.filter(function (m) { return bl.some(function (x) { return x.m === m; }); });
    grafico('tv2-c-antm', { type: 'line', data: { labels: ms.map(mesLbl), datasets: ['b2b', 'b2c'].map(function (s, n) {
      return { label: NOM[s], data: ms.map(function (m) { var r = somaHist(bl.filter(function (x) { return x.m === m; }), s); return r.media == null ? null : +r.media.toFixed(1); }),
        borderColor: ['#005F8E', '#E8A820'][n], backgroundColor: ['#005F8E', '#E8A820'][n], tension: .25, borderWidth: 2, pointRadius: 2.5 };
    }) }, options: { scales: eixos({ y: { grid: { color: grade().grid }, ticks: { color: grade().txt }, beginAtZero: true } }) } });
  }

  // ================================================================ ORIGEM
  var oriEstado = { k: 't', per: '12m', seg: 'tot', semBR: '0' };
  // A coluna PAIS do bruto vem com várias grafias do mesmo país ("Colombia", "Colômbia", "Col�Mbia",
  // "Holanda (Países Baixos)", "Polônia, República Da"). Junta pela grafia sem acento; o caractere perdido
  // (�) casa com qualquer letra de um nome já conhecido. Exibe a grafia acentuada de maior volume.
  var PAIS_CANON = null;
  // Afeganistão, Albânia e África do Sul são os 3 primeiros itens da lista de países do sistema de venda e aparecem com
  // volume sem paralelo (ex.: Paineiras jul/26, 293 "Afeganistão", 234 deles B2B): é o país que fica
  // marcado quando ninguém escolhe. Vão para uma linha própria, visível, em vez de contar como mercado.
  var SUSPEITO = '(provável erro de preenchimento)';
  // 26/10/2026 (Paulo): Afeganistão, Albânia e África do Sul ficam fora de qualquer top países oficial
  var SUSPEITOS_K = { 'AFEGANISTAO': 1, 'ALBANIA': 1, 'AFRICA DO SUL': 1 };
  var SUSPEITOS = { has: function (n) { return !!SUSPEITOS_K[semAcento(n).toUpperCase()]; } };
  function semAcento(t) { return String(t).normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function paisBase(n) { return String(n).replace(/\s*\(.*?\)\s*/g, ' ').replace(/,\s*rep.*$/i, '').replace(/\s+/g, ' ').trim(); }
  function montarCanon() {
    var vol = {}, porChave = {}, quebrados = [];
    Object.values((DADOS.ind && DADOS.ind.parques) || {}).forEach(function (pm) {
      Object.values(pm).forEach(function (b) { Object.keys(b.pais).forEach(function (n) { vol[n] = (vol[n] || 0) + b.pais[n][0]; }); });
    });
    Object.keys(vol).forEach(function (n) {
      var base = paisBase(n);
      if (base.indexOf('�') >= 0) { quebrados.push(n); return; }
      var k = semAcento(base).toUpperCase();
      var c = porChave[k] = porChave[k] || { nome: base, v: -1, acento: false };
      var temAcento = base !== semAcento(base);
      if ((temAcento && !c.acento) || (temAcento === c.acento && vol[n] > c.v)) { c.nome = base; c.v = vol[n]; c.acento = temAcento; }
    });
    var mapa = {};
    Object.keys(vol).forEach(function (n) {
      var base = paisBase(n);
      if (base.indexOf('�') < 0) { mapa[n] = porChave[semAcento(base).toUpperCase()].nome; return; }
      var re = new RegExp('^' + semAcento(base).toUpperCase().replace(/[.*+^$()[\]{}|\\]/g, '\\$&').replace(/�/g, '.') + '$');
      var achou = Object.keys(porChave).filter(function (k) { return re.test(k); });
      mapa[n] = achou.length === 1 ? porChave[achou[0]].nome : base.replace(/�/g, '?');
    });
    return mapa;
  }
  function paisCanon(n) { if (!PAIS_CANON) PAIS_CANON = montarCanon(); return PAIS_CANON[n] || n; }
  function somaPaises(bl) {
    var P = {};
    bl.forEach(function (x) {
      Object.keys(x.b.pais).forEach(function (n0) {
        var n = n0 === '(não informado)' ? n0 : paisCanon(n0);
        if (SUSPEITOS.has(n)) n = SUSPEITO;
        var v = x.b.pais[n0], a = P[n] = P[n] || new Array(v.length).fill(0);
        v.forEach(function (q, i) { a[i] += q; });
      });
    });
    return P;
  }
  function volSeg(v, seg) { return seg === 'b2b' ? v[1] : seg === 'b2c' ? v[0] - v[1] : v[0]; }
  function mesAnoAnterior(m) { return (Number(m.slice(0, 4)) - 1) + m.slice(4); }
  function renderOri() {
    var pg = el('tv2-ori-corpo');
    if (!DADOS.carregado || !DADOS.ind) { carregando('tv2-ori-corpo', 'trade_indicadores.json'); return; }
    var k = oriEstado.k, seg = oriEstado.seg, meses = periodoMeses(oriEstado.per);
    var bl = blocos(k, meses), P = somaPaises(bl);
    var mesesAnt = meses.map(mesAnoAnterior), blAnt = blocos(k, mesesAnt), PA = somaPaises(blAnt);
    var compAnt = blAnt.length === bl.length && bl.length > 0;
    var semBR = oriEstado.semBR === '1';
    var nomes = Object.keys(P).filter(function (n) { return !(semBR && n === 'Brasil'); });
    var base = nomes.reduce(function (a, n) { return a + volSeg(P[n], seg); }, 0);
    var baseAnt = Object.keys(PA).filter(function (n) { return !(semBR && n === 'Brasil'); }).reduce(function (a, n) { return a + volSeg(PA[n], seg); }, 0);
    var ord = nomes.filter(function (n) { return n !== '(não informado)' && n !== SUSPEITO; }).sort(function (a, b) { return volSeg(P[b], seg) - volSeg(P[a], seg); });
    var top = ord.slice(0, 15), resto = ord.slice(15);
    var falt = mesesFaltando(k, meses);
    var html = falt.length ? aviso('⚠️ Sem bruto para: ' + esc(falt.join(', ')) + '. Esses meses ficam fora.') : '';
    html += '<div class="sec" style="margin-top:6px"><div><div class="sec-t">SHARE DE VISITAÇÃO POR PAÍS</div><div class="sec-s">País do visitante (coluna PAIS do bruto). Base do share = total do filtro' +
      (semBR ? ' sem o Brasil' : '') + ', incluindo "não informado", que aparece separado e nunca é descartado.</div></div><span class="badge">' + NOME[k] + '</span></div>';
    html += '<div class="row2"><div class="cc" style="overflow-x:auto"><table class="cli-tbl"><thead><tr><th>#</th><th>País</th><th style="text-align:right">Visitantes</th><th style="text-align:right">Share</th>' +
      (compAnt ? '<th style="text-align:right">Share ano anterior</th><th style="text-align:right">Δ p.p.</th>' : '') + '</tr></thead><tbody>';
    function linha(rk, n, v, vAnt) {
      var sh = base ? v / base : null, shA = baseAnt && vAnt != null ? vAnt / baseAnt : null;
      return '<tr><td class="cli-rk">' + rk + '</td><td><strong>' + esc(n) + '</strong></td><td style="text-align:right">' + nf(v) + '</td><td style="text-align:right"><strong>' + pf(sh) + '</strong></td>' +
        (compAnt ? '<td style="text-align:right">' + pf(shA) + '</td><td style="text-align:right">' + (sh != null && shA != null ? pill(sh - shA, function (x) { return (x * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' p.p.'; }) : '-') + '</td>' : '') + '</tr>';
    }
    top.forEach(function (n, i) { html += linha(i + 1, n, volSeg(P[n], seg), PA[n] ? volSeg(PA[n], seg) : 0); });
    if (resto.length) html += linha('', 'Demais registros (' + resto.length + ' nomes de país)', resto.reduce(function (a, n) { return a + volSeg(P[n], seg); }, 0), resto.reduce(function (a, n) { return a + (PA[n] ? volSeg(PA[n], seg) : 0); }, 0));
    if (P['(não informado)']) html += linha('', '(não informado)', volSeg(P['(não informado)'], seg), PA['(não informado)'] ? volSeg(PA['(não informado)'], seg) : 0);
    if (P[SUSPEITO]) html += linha('', SUSPEITO + ' ⓘ', volSeg(P[SUSPEITO], seg), PA[SUSPEITO] ? volSeg(PA[SUSPEITO], seg) : 0);
    html += '<tr><td></td><td><strong>Total</strong></td><td style="text-align:right"><strong>' + nf(base) + '</strong></td><td style="text-align:right">100%</td>' + (compAnt ? '<td></td><td></td>' : '') + '</tr></tbody></table>' +
      (compAnt ? '' : '<div class="cc-s" style="margin-top:6px">Sem comparação com o ano anterior: falta bruto de algum mês equivalente.</div>') +
      '<div class="cc-s" style="margin-top:6px">ⓘ Afeganistão, Albânia e África do Sul são os primeiros itens da lista de países do sistema de venda e aparecem com volume sem paralelo, quase todo de agência: ficam fora do ranking, como erro de preenchimento. Grafias diferentes do mesmo país (com e sem acento, acento quebrado) foram unificadas.</div></div>' +
      '<div class="cc"><div class="cc-h"><div class="cc-t">Evolução do share · 6 maiores mercados estrangeiros</div><div class="cc-s">% do total do mês (base com Brasil e não informado)</div></div><div style="height:300px"><canvas id="tv2-c-pais"></canvas></div></div></div>';
    // ---- antecedência por país
    html += '<div class="sec" style="margin-top:18px"><div><div class="sec-t">ANTECEDÊNCIA DE COMPRA POR PAÍS</div><div class="sec-s">Países com pelo menos 300 bilhetes com data válida no período · todos os canais · maiores mercados primeiro</div></div></div>' + avisoAntec(bl);
    var PAnt = somaPaises(bl.filter(antecOk));
    var ant = Object.keys(PAnt).filter(function (n) { return n !== '(não informado)' && n !== SUSPEITO && PAnt[n][3] >= 300; }).map(function (n) {
      var v = PAnt[n]; return { n: n, q: v[3], media: v[2] / v[3], f: v.slice(4).map(function (x) { return x / v[3]; }) };
    }).sort(function (a, b) { return b.q - a.q; });
    var FX = ['Mesmo dia', '1–2', '3–7', '8–14', '15–30', '31+'];
    html += '<div class="cc" style="margin-bottom:14px;overflow-x:auto"><table class="cli-tbl"><thead><tr><th>País</th><th style="text-align:right">Bilhetes c/ data</th><th style="text-align:right">Média (dias)</th>' +
      FX.map(function (f) { return '<th style="text-align:right">' + f + '</th>'; }).join('') + '</tr></thead><tbody>' +
      ant.map(function (a) {
        return '<tr><td><strong>' + esc(a.n) + '</strong></td><td style="text-align:right">' + nf(a.q) + '</td><td style="text-align:right"><strong>' + a.media.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '</strong></td>' +
          a.f.map(function (x) { return '<td style="text-align:right">' + pf(x, 0) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table><div class="cc-s" style="margin-top:6px">Média com a cauda inteira (sem teto de 60 dias). Faixas em % dos bilhetes com data válida do país.</div></div>';
    // ---- feriados
    html += '<div class="sec" style="margin-top:18px"><div><div class="sec-t">FERIADOS DOS MERCADOS PRINCIPAIS</div><div class="sec-s">Próximos 120 dias. Entram só os países com 0,5% ou mais da visitação nos últimos 12 meses (mais o Brasil). ' +
      'O mês do feriado no ano anterior mostra se esse mercado já pesou mais naquele mês (índice 1,0 = média mensal do país).</div></div></div><div class="cc" style="overflow-x:auto" id="tv2-feriados"></div>';
    pg.innerHTML = html;
    // gráfico de evolução
    var top6 = ord.filter(function (n) { return n !== 'Brasil'; }).slice(0, 6);
    var msG = meses.filter(function (m) { return bl.some(function (x) { return x.m === m; }); });
    var paleta = ['#005F8E', '#2D6A2B', '#E8A820', '#C0392B', '#7B4FA0', '#0097A7'];
    grafico('tv2-c-pais', { type: 'line', data: { labels: msG.map(mesLbl), datasets: top6.map(function (n, i) {
      return { label: n, data: msG.map(function (m) {
        var Pm = somaPaises(bl.filter(function (x) { return x.m === m; })), t = 0;
        Object.keys(Pm).forEach(function (z) { t += volSeg(Pm[z], seg); });
        return Pm[n] && t ? +(volSeg(Pm[n], seg) / t * 100).toFixed(2) : 0;
      }), borderColor: paleta[i], backgroundColor: paleta[i], tension: .25, borderWidth: 2, pointRadius: 2 };
    }) }, options: { scales: eixos({ y: { grid: { color: grade().grid }, ticks: { color: grade().txt, callback: function (v) { return v + '%'; } }, beginAtZero: true } }) } });
    renderFeriados(k);
  }
  function renderFeriados(k) {
    var box = el('tv2-feriados');
    if (!DADOS.fer) { box.innerHTML = '<div style="font-size:12px;color:var(--muted)">Arquivo de feriados não carregado.</div>'; return; }
    var meses12 = periodoMeses('12m'), bl = blocos(k, meses12), P = somaPaises(bl), tot = 0;
    Object.keys(P).forEach(function (n) { tot += P[n][0]; });
    var rel = Object.keys(DADOS.fer.paises).filter(function (n) { return n === 'Brasil' || (P[n] && tot && P[n][0] / tot >= 0.005); });
    var hoje = DATA_REF || new Date(2026, IDX + 1, 0), lim = new Date(hoje.getTime() + 120 * 864e5);
    var linhas = [];
    rel.forEach(function (n) {
      var share = P[n] && tot ? P[n][0] / tot : null;
      var porMes = {};
      bl.forEach(function (x) { var v = somaPaises([x])[n]; if (v) porMes[x.m] = (porMes[x.m] || 0) + v[0]; });
      var mediaMes = Object.keys(porMes).length ? Object.values(porMes).reduce(function (a, b) { return a + b; }, 0) / Object.keys(porMes).length : null;
      DADOS.fer.paises[n].feriados.forEach(function (f) {
        var d = new Date(f[0] + 'T12:00:00');
        if (d < hoje || d > lim) return;
        var w = d.getDay();
        var ponte = w === 1 || w === 5 ? 'emenda com o fim de semana' : w === 2 || w === 4 ? 'possível ponte' : w === 0 || w === 6 ? 'cai no fim de semana' : '';
        var mAnt = (d.getFullYear() - 1) + '-' + String(d.getMonth() + 1).padStart(2, '0');
        var vAnt = porMes[mAnt];
        linhas.push({ d: f[0], n: n, nome: f[1], ponte: ponte, share: share, idx: vAnt != null && mediaMes ? vAnt / mediaMes : null, mAnt: mAnt });
      });
    });
    linhas.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : (b.share || 0) - (a.share || 0); });
    var DS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    box.innerHTML = linhas.length ? '<table class="cli-tbl"><thead><tr><th>Data</th><th>País</th><th>Feriado</th><th>Calendário</th><th style="text-align:right">Share do mercado (12m)</th><th style="text-align:right">Mesmo mês no ano anterior</th></tr></thead><tbody>' +
      linhas.map(function (l) {
        return '<tr><td style="white-space:nowrap">' + dataBR(l.d) + ' <span style="color:var(--muted);font-size:10px">' + DS[new Date(l.d + 'T12:00:00').getDay()] + '</span></td><td><strong>' + esc(l.n) + '</strong></td><td>' + esc(l.nome) + '</td>' +
          '<td style="font-size:10.5px;color:var(--muted)">' + l.ponte + '</td><td style="text-align:right">' + pf(l.share) + '</td>' +
          '<td style="text-align:right" title="visitantes do país em ' + mesLbl(l.mAnt) + ' ÷ média mensal do país">' + (l.idx == null ? '<span style="color:var(--muted)">sem dado</span>' : l.idx.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + 'x') + '</td></tr>';
      }).join('') + '</tbody></table><div class="cc-s" style="margin-top:6px">Fonte: ' + esc(DADOS.fer.fonte) + '. Feriados regionais e férias escolares não entram.</div>'
      : '<div style="font-size:12px;color:var(--muted)">Nenhum feriado nos próximos 120 dias para os mercados relevantes.</div>';
  }

  // ================================================================ OPORTUNIDADES
  var opEstado = { min: '10', ord: 'hist', busca: '', contrato: '' };
  var INTERNOS = /AQUA RIO AQUARIO|AQUARIO MARINHO|PAINEIRAS|BINAMIK|BIOPARQUE|^TESTE/;
  function ultimaPlanilha() { // chave do nome -> último mês (AAAA-MM) com venda no Top Clientes da planilha TRADE
    var u = {};
    (D.meses2025 || []).forEach(function (m, i) { (m.clientes || []).forEach(function (c) { if (c.t > 0) { var kk = chave(alias(c.n)); var mm = ym(2025, i); if (!u[kk] || u[kk] < mm) u[kk] = mm; } }); });
    (D.meses || []).forEach(function (m, i) { (m.clientes || []).forEach(function (c) { if (c.t > 0) { var kk = chave(alias(c.n)); var mm = ym(2026, i); if (!u[kk] || u[kk] < mm) u[kk] = mm; } }); });
    return u;
  }
  function cadastro(cod, nome) {
    var c = DADOS.cad && DADOS.cad.agencias;
    if (!c) return null;
    return c[cod] || c[chave(nome)] || null;
  }
  function dataRefBrutos() {
    var max = '';
    Object.values((DADOS.ind && DADOS.ind.parques) || {}).forEach(function (pm) { Object.values(pm).forEach(function (b) { Object.keys(b.dias).forEach(function (ds) { if (ds > max) max = ds; }); }); });
    return max;
  }
  function renderOp() {
    var pg = el('tv2-op-corpo');
    if (!DADOS.carregado || !DADOS.ind) { carregando('tv2-op-corpo', 'trade_indicadores.json'); return; }
    var ref = dataRefBrutos();
    var refD = new Date(ref + 'T12:00:00'), corte = new Date(refD); corte.setMonth(corte.getMonth() - 6);
    var corteS = iso(corte);
    var A = {};
    Object.keys(DADOS.ind.agencias || {}).forEach(function (pq) {
      var x = pq === 'AquaRio' ? 'a' : 'p';
      Object.keys(DADOS.ind.agencias[pq]).forEach(function (cod0) {
        var g = DADOS.ind.agencias[pq][cod0];
        var cod = /^\d{1,3}(\.\d{3})+$/.test(cod0) ? cod0.replace(/\./g, '') : cod0; // alguns arquivos gravam "6.031.763"
        if (INTERNOS.test(chave(g.n))) return;
        var a = A[cod] = A[cod] || { cod: cod, n: g.n, q: 0, pv: g.pv, uv: g.uv, pq: {}, m: {}, nm: {} };
        a.nm[g.n] = (a.nm[g.n] || 0) + g.q;
        a.q += g.q; a.pv = a.pv < g.pv ? a.pv : g.pv; a.uv = a.uv > g.uv ? a.uv : g.uv;
        a.pq[x] = (a.pq[x] || 0) + g.q;
        Object.keys(g.m).forEach(function (mm) { a.m[mm] = (a.m[mm] || 0) + g.m[mm]; });
        if (g.q > (a.qn || 0)) { a.qn = g.q; a.n = g.n; }
      });
    });
    // Alguns brutos (ex.: Paineiras até mar/26) vêm sem CODIGO_AGENCIA e a agência fica pelo nome; a mesma
    // agência aparece depois com código (ex.: "HYD BRAZILIAN TOURS / IN BUZIOS" parecia parada desde 31/03,
    // mas vende todo mês com código). Junta pelo nome normalizado (mesmo agrupamento do Top Clientes).
    var B = {};
    Object.values(A).forEach(function (a) {
      var kk = chave(alias(a.n)) || a.cod;
      var b = B[kk];
      if (!b) { B[kk] = a; a.cods = /^\d+$/.test(a.cod) ? [a.cod] : []; return; }
      if (/^\d+$/.test(a.cod) && b.cods.indexOf(a.cod) < 0) b.cods.push(a.cod);
      Object.keys(a.nm).forEach(function (nn) { b.nm[nn] = (b.nm[nn] || 0) + a.nm[nn]; });
      b.q += a.q; b.pv = b.pv < a.pv ? b.pv : a.pv; b.uv = b.uv > a.uv ? b.uv : a.uv;
      Object.keys(a.pq).forEach(function (x) { b.pq[x] = (b.pq[x] || 0) + a.pq[x]; });
      Object.keys(a.m).forEach(function (mm) { b.m[mm] = (b.m[mm] || 0) + a.m[mm]; });
      if ((a.qn || 0) > (b.qn || 0)) { b.qn = a.qn; b.n = a.n; }
    });
    Object.values(B).forEach(function (b) { b.cod = b.cods.join(', ') || b.cod; b.n = alias(b.n); });
    var up = ultimaPlanilha();
    var lista = [], vendeuPlanilha = 0;
    Object.values(B).forEach(function (a) {
      if (a.uv >= corteS) return;
      var mp = up[chave(alias(a.n))] || up[chave(a.n)];
      if (mp && mp > a.uv.slice(0, 7) && mp >= corteS.slice(0, 7)) { vendeuPlanilha++; return; } // a planilha TRADE registra venda mais recente
      var ms = Object.keys(a.m).sort();
      var ativos = ms.filter(function (m) { return a.m[m] > 0; });
      a.mesesSem = Math.floor((refD - new Date(a.uv + 'T12:00:00')) / (864e5 * 30.44));
      a.diasSem = Math.round((refD - new Date(a.uv + 'T12:00:00')) / 864e5);
      a.mediaAtiva = ativos.length ? a.q / ativos.length : 0;
      a.mesesAtivos = ativos.length;
      a.cad = cadastro(a.cod, a.n);
      lista.push(a);
    });
    var minQ = Number(opEstado.min);
    var busca = chave(opEstado.busca);
    var ls = lista.filter(function (a) { return a.q >= minQ && (!opEstado.contrato || contratoDe(a.n) === opEstado.contrato) && (!busca || chave(a.n).indexOf(busca) >= 0 || a.cod.indexOf(opEstado.busca) >= 0); });
    var cntOp = contaContrato(lista.filter(function (a) { return a.q >= minQ; }), function (a) { return a.n; });
    var ord = { dias: function (a, b) { return b.diasSem - a.diasSem; }, hist: function (a, b) { return b.q - a.q; }, media: function (a, b) { return b.mediaAtiva - a.mediaAtiva; },
      local: function (a, b) { var x = a.cad ? (a.cad.uf || '') + (a.cad.cidade || '') : '~', y = b.cad ? (b.cad.uf || '') + (b.cad.cidade || '') : '~'; return x < y ? -1 : x > y ? 1 : b.q - a.q; } }[opEstado.ord];
    ls.sort(ord);
    var html = '<div class="sec" style="margin-top:6px"><div><div class="sec-t">AGÊNCIAS SEM COMPRAR HÁ MAIS DE 6 MESES</div>' +
      '<div class="sec-s">Última venda efetiva = maior DATA_VENDA de bilhete Trade da agência nos brutos (AquaRio + Paineiras, jan/25 em diante), ' +
      'cruzada com o Top Clientes da planilha TRADE. Referência: ' + dataBR(ref) + ' · corte: venda antes de ' + dataBR(corteS) + '.</div></div><span class="badge">' + ls.length + ' agências</span></div>';
    html += '<div class="cli-kpis-ag">' + kpi('Agências inativas (6m+)', nf(ls.length), 'com ' + minQ + '+ bilhetes no histórico') +
      kpi('Bilhetes no histórico', nf(ls.reduce(function (a, x) { return a + x.q; }, 0)), 'volume que essas agências já compraram') +
      kpi('Ritmo típico somado', nf(ls.reduce(function (a, x) { return a + x.mediaAtiva; }, 0)) + '/mês', 'soma da média mensal de cada agência nos meses em que comprou (referência, não previsão)') +
      kpi('Reativadas pela planilha', nf(vendeuPlanilha), 'sem venda no bruto, mas com venda recente no Top Clientes: ficam fora') + '</div>';
    html += aviso('⚠️ <strong>Limites:</strong> (1) só aparecem agências que já venderam desde jan/25. Agência cadastrada que nunca vendeu não está em nenhuma base que o Dash lê. ' +
      '(2) No Paineiras, antes de ago/26 a venda de agência na bilheteria vinha sem o nome da agência no bruto; por isso a lista é cruzada com o Top Clientes da planilha. ' +
      '(3) Cidade/UF e data de cadastro dependem do cadastro oficial de agências' + (DADOS.cad ? '' : ', que ainda não foi carregado (coluna fica "sem cadastro")') + '.');
    html += '<div class="cc" style="overflow-x:auto"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-bottom:12px">' +
      controle('Buscar', '<input id="tv2-op-busca" class="cli-select" style="background-image:none;padding-right:11px;min-width:200px" placeholder="nome ou código" value="' + esc(opEstado.busca) + '">') +
      controle('Mínimo no histórico', '<select class="cli-select" id="tv2-op-min">' + ['1', '10', '50', '100', '500'].map(function (v) { return '<option value="' + v + '"' + (v === opEstado.min ? ' selected' : '') + '>' + v + '+ bilhetes</option>'; }).join('') + '</select>') +
      controle('Ordenar por', '<select class="cli-select" id="tv2-op-ord">' + [['dias', 'Tempo sem vender'], ['hist', 'Histórico de vendas'], ['media', 'Média mensal quando ativa']].concat(DADOS.cad ? [['local', 'Localização']] : []).map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === opEstado.ord ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>') +
      ctrlContrato('tv2-op-contrato', opEstado.contrato, DADOS.contr ? cntOp : null) +
      '<button class="cli-seg-btn" style="background:var(--navy);color:#fff;border-color:var(--navy)" id="tv2-op-xls">⬇️ Excel</button></div>';
    var cadOp = !!DADOS.cad;
    html += '<table class="cli-tbl"><thead><tr><th>Agência</th><th>Contrato</th><th>Código</th>' + (cadOp ? '<th>Cidade / UF</th>' : '') + '<th>Última venda</th><th style="text-align:right">Sem vender</th><th style="text-align:right">Bilhetes (hist.)</th>' +
      '<th style="text-align:right">Média/mês ativa</th><th>Parques</th><th>Meses com venda</th></tr></thead><tbody>';
    ls.slice(0, 300).forEach(function (a) {
      html += '<tr><td><strong' + tipAg(a.n, 'Histórico desde jan/25 · AquaRio + Paineiras', dicComps(a.nm)) + '>' + esc(a.n) + '</strong></td><td>' + pillContr(contratoDe(a.n)) + '</td><td style="font-size:10.5px;color:var(--muted)">' + esc(/^\d/.test(a.cod) ? a.cod : '-') + '</td>' +
        (cadOp ? '<td>' + (a.cad ? esc((a.cad.cidade || '-') + ' / ' + (a.cad.uf || '-')) : '<span style="color:var(--muted);font-size:10.5px">sem cadastro</span>') + '</td>' : '') +
        '<td style="white-space:nowrap">' + dataBR(a.uv) + '</td><td style="text-align:right"><strong>' + a.mesesSem + ' meses</strong></td><td style="text-align:right">' + nf(a.q) + '</td>' +
        '<td style="text-align:right">' + nf(a.mediaAtiva) + '</td><td>' + Object.keys(a.pq).map(function (x) { return '<span class="cli-pill" style="background:' + (x === 'a' ? 'var(--aqua-pale);color:var(--aqua)' : 'var(--pai-pale);color:var(--pai)') + '">' + NOME[x] + '</span>'; }).join(' ') + '</td>' +
        '<td style="font-size:10.5px;color:var(--muted)">' + a.mesesAtivos + ' (' + mesLbl(Object.keys(a.m).sort()[0]) + ' a ' + mesLbl(a.uv.slice(0, 7)) + ')</td></tr>';
    });
    html += '</tbody></table>' + (ls.length > 300 ? '<div class="cc-s" style="margin-top:6px">Mostrando 300 de ' + ls.length + '. O Excel traz todas.</div>' : '') + '</div>';
    pg.innerHTML = html;
    var t;
    el('tv2-op-busca').oninput = function () { clearTimeout(t); var v = this.value; t = setTimeout(function () { opEstado.busca = v; renderOp(); var b = el('tv2-op-busca'); b.focus(); b.setSelectionRange(v.length, v.length); }, 300); };
    el('tv2-op-min').onchange = function () { opEstado.min = this.value; renderOp(); };
    el('tv2-op-contrato').onchange = function () { opEstado.contrato = this.value; renderOp(); };
    el('tv2-op-ord').onchange = function () { opEstado.ord = this.value; renderOp(); };
    el('tv2-op-xls').onclick = function () {
      if (typeof XLSX === 'undefined') return;
      var rows = [['Agência', 'Contrato', 'Código', 'Cidade', 'UF', 'Última venda', 'Dias sem vender', 'Meses sem vender', 'Bilhetes no histórico', 'Média mensal quando ativa', 'AquaRio', 'Paineiras', 'Meses com venda', 'Primeira venda']];
      ls.forEach(function (a) {
        rows.push([a.n, contratoDe(a.n), /^\d/.test(a.cod) ? a.cod : '', a.cad ? a.cad.cidade || '' : 'sem cadastro', a.cad ? a.cad.uf || '' : '', dataBR(a.uv), a.diasSem, a.mesesSem, Math.round(a.q),
          Math.round(a.mediaAtiva), Math.round(a.pq.a || 0), Math.round(a.pq.p || 0), a.mesesAtivos, dataBR(a.pv)]);
      });
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Inativas 6m+');
      XLSX.writeFile(wb, 'agencias_inativas_' + ref + '.xlsx');
    };
  }

  // ================================================================ CLIENTES > CARTEIRA (Mapa de Canal)
  // 13/11/2026 (e-mail da Paula Bottino): a Carteira virou a visão principal de Clientes. Ela absorveu o Ranking + Delta
  // (filtro de mês, com comparativo contra o mês anterior além do ano contra ano) e o filtro de parque; a subaba
  // "Por Agência" saiu. Sem filtro de mês, a visão é a de sempre: acumulado jan até o último mês fechado x mesmo período de 2025.
  var carEstado = { grupo: '', contrato: '', desc: '', busca: '', loc: '0', k: 't', mes: '', comp: 'ano' };
  var GRUPOS = [['Defender e acelerar', 'Volume alto + crescimento', 'color-mix(in srgb, var(--up) 62%, var(--text))', 'color-mix(in srgb, var(--up) 13%, var(--white))'], ['Recuperar volume', 'Volume alto + queda ou estável', 'color-mix(in srgb, var(--dn) 62%, var(--text))', 'color-mix(in srgb, var(--dn) 11%, var(--white))'],
    ['Desenvolver potencial', 'Volume menor + crescimento', 'color-mix(in srgb, var(--aqua) 62%, var(--text))', 'color-mix(in srgb, var(--aqua) 11%, var(--white))'], ['Reavaliar esforço', 'Volume menor + queda ou estável', 'color-mix(in srgb, #B45309 45%, var(--text))', 'color-mix(in srgb, #E8A820 17%, var(--white))']];
  // só meses fechados: o mês em andamento entra quando fechar (parcial nunca é comparado com mês inteiro)
  function carUltFechado() { return MA.isFechado ? IDX : IDX - 1; }
  // período atual (índices de 2026) e período de comparação (pares [ano, índice]) conforme o filtro
  function carPeriodo() {
    var ultF = carUltFechado(), m = carEstado.mes === '' ? -1 : Number(carEstado.mes);
    if (m > ultF) m = -1;
    var comp = m < 0 ? 'ano' : carEstado.comp, atual = [], base = [], i;
    if (m < 0) { for (i = 0; i <= ultF; i++) atual.push(i); } else atual.push(m);
    if (comp === 'ano') atual.forEach(function (j) { base.push([2025, j]); });
    else base.push(m > 0 ? [2026, m - 1] : [2025, 11]);
    var acum = ultF >= 0 ? 'Jan-' + MES[ultF] : '';
    return { m: m, comp: comp, atual: atual, base: base, ultF: ultF, acum: acum,
      lblAtual: m < 0 ? acum + '/26' : MES[m] + '/26',
      lblBase: comp === 'ano' ? (m < 0 ? acum + '/25' : MES[m] + '/25') : (m > 0 ? MES[m - 1] + '/26' : 'Dez/25') };
  }
  function carteira() {
    var P = carPeriodo(), k = carEstado.k, A = {};
    function soma(lista, campo) {
      (lista || []).forEach(function (c) {
        var nome = alias(c.n), kk = chave(nome); if (!kk || INTERNOS.test(kk)) return;
        var a = A[kk] = A[kk] || { n: nome, vb: 0, va: 0 };
        a[campo] += (k !== 'p' ? (c.a || 0) : 0) + (k !== 'a' ? (c.p || 0) : 0);
      });
    }
    P.atual.forEach(function (i) { soma((D.meses[i] || {}).clientes, 'va'); });
    P.base.forEach(function (b) { soma(((b[0] === 2026 ? D.meses : D.meses2025)[b[1]] || {}).clientes, 'vb'); });
    var arr = Object.values(A).filter(function (a) { return a.vb + a.va > 0; });
    var vols = arr.map(function (a) { return a.va; }).sort(function (a, b) { return a - b; });
    // mesma regra do Mapa de Canal 2026 anexado pela Paula (conferida: as 536 agências caem no mesmo grupo):
    // volume alto = período atual >= mediana; crescimento = variação % positiva, o que exige base no período de comparação
    // (agência nova, sem compra na base, não conta como crescimento)
    var meio = Math.floor(vols.length / 2);
    var mediana = !vols.length ? 0 : vols.length % 2 ? vols[meio] : (vols[meio - 1] + vols[meio]) / 2;
    arr.forEach(function (a) {
      a.diff = a.va - a.vb; a.pct = a.vb ? a.va / a.vb - 1 : null;
      var alto = a.va >= mediana, cresce = a.pct != null && a.pct > 0;
      a.g = alto ? (cresce ? GRUPOS[0][0] : GRUPOS[1][0]) : (cresce ? GRUPOS[2][0] : GRUPOS[3][0]);
      a.cad = cadastro(null, a.n);
    });
    return { arr: arr, mediana: mediana, P: P };
  }
  // Trade oficial (planilha TRADE) do período atual, no parque do filtro
  function carOficial(P, k) {
    var s = 0;
    P.atual.forEach(function (i) { if (k !== 'p') s += (D.hist26.aqua || [])[i] || 0; if (k !== 'a') s += (D.hist26.pai || [])[i] || 0; });
    return s;
  }
  function renderCarteira() {
    var box = el('cli-panel-carteira');
    if (!box) return;
    if (carUltFechado() < 0) { box.innerHTML = aviso('Ainda não há mês fechado em 2026 para montar a Carteira.'); return; }
    var c = carteira(), arr = c.arr, P = c.P, k = carEstado.k;
    var cntCar = contaContrato(arr, function (a) { return a.n; });
    // faixa de desconto (AquaRio): nos meses do período atual; Paineiras não tem
    var cntDesc = {};
    arr.forEach(function (a) { a.d = k === 'p' ? null : descontoDe(a.n, P.atual); var r = rotDesc(a.d); cntDesc[r] = (cntDesc[r] || 0) + 1; });
    var tb = arr.reduce(function (s, a) { return s + a.vb; }, 0), ta = arr.reduce(function (s, a) { return s + a.va; }, 0);
    var html = '<div class="cc" style="padding:12px 14px;margin-bottom:14px"><div class="tv2-car-bar" style="display:flex;gap:14px;flex-wrap:wrap;align-items:flex-end">' +
      controle('Período', '<select class="cli-select" id="tv2-car-mes"><option value=""' + (P.m < 0 ? ' selected' : '') + '>Acumulado ' + P.acum + '/26</option>' +
        (function () { var o = ''; for (var i = P.ultF; i >= 0; i--) o += '<option value="' + i + '"' + (P.m === i ? ' selected' : '') + '>' + MES[i] + '/26</option>'; return o; })() + '</select>') +
      controle('Comparar com', seg('tv2-car-comp', [['ano', 'Mesmo período de 2025'], ['mes', 'Mês anterior']], P.comp, function (v) {
        carEstado.comp = v; if (v === 'mes' && carEstado.mes === '') carEstado.mes = String(P.ultF); renderCarteira();
      })) +
      controle('Parque', seg('tv2-car-k', [['t', 'Os dois'], ['a', 'AquaRio'], ['p', 'Paineiras']], k, function (v) { carEstado.k = v; renderCarteira(); })) +
      '<button class="cli-seg-btn" style="background:var(--navy);color:#fff;border-color:var(--navy);margin-left:auto;min-height:32px;padding:6px 14px" id="tv2-car-xls">⬇️ Excel</button></div>' +
      '<div class="cc-s" style="margin-top:8px">' + (P.m < 0 ? 'Acumulado de janeiro até o último mês fechado. Escolha um mês para ver só ele, contra o mesmo mês de 2025 ou contra o mês anterior (janeiro compara com dezembro/25).'
        : 'Mês escolhido contra ' + (P.comp === 'ano' ? 'o mesmo mês de 2025' : 'o mês anterior (' + P.lblBase + ')') + '. Meses em andamento entram quando fecharem.') + '</div></div>';
    html += '<div class="cli-period-info tot">Mapa de Canal · ' + P.lblAtual + ' x ' + P.lblBase + ' · ' + NOME[k] + ' · Trade por agência (Top Clientes da planilha TRADE). Volume alto/baixo pela mediana de ' + P.lblAtual + ' (' + nf(c.mediana) + ' bilhetes por agência).</div>';
    var of26 = carOficial(P, k);
    html += '<div class="cli-kpis-ag">' + kpi('Volume ' + P.lblAtual + ' (agências identificadas)', nf(ta), pf(of26 ? ta / of26 : null) + ' do Trade oficial (' + nf(of26) + ')') +
      kpi('Volume ' + P.lblBase, nf(tb), P.comp === 'ano' ? 'mesmo período do ano anterior' : 'mês imediatamente anterior') +
      kpi('Variação', pf(varPct(ta, tb)), sinal(ta - tb, nf) + ' bilhetes') + kpi('Compradores', nf(arr.length), 'com venda em ' + P.lblAtual + ' ou ' + P.lblBase) + '</div>';
    html += '<div class="row4" style="margin-bottom:14px">' + GRUPOS.map(function (g) {
      var ls = arr.filter(function (a) { return a.g === g[0]; }).sort(function (a, b) { return b.va - a.va; });
      return '<div class="cc" style="background:' + g[3] + ';border-color:' + (carEstado.grupo === g[0] ? g[2] : 'transparent') + ';border-width:2px;cursor:pointer" title="Clique para filtrar a tabela por este grupo (clique de novo para limpar)" data-g="' + esc(g[0]) + '"><div class="cc-t" style="color:' + g[2] + '">' + g[0] + '</div><div class="cc-s">' + g[1] + '</div>' +
        '<div style="font-family:Bebas Neue,sans-serif;font-size:26px;color:var(--text);margin-top:6px">' + ls.length + ' agências</div><div class="cc-s" style="color:var(--text);opacity:.8">' + nf(ls.reduce(function (s, a) { return s + a.va; }, 0)) + ' bilhetes em ' + P.lblAtual + '</div></div>';
    }).join('') + '</div>';
    html += '<div class="tv2-car-bar" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-bottom:12px">' +
      controle('Buscar', '<input id="tv2-car-busca" class="cli-select" style="background-image:none;padding-right:11px;min-width:200px" placeholder="nome da agência" value="' + esc(carEstado.busca) + '">') +
      controle('Grupo', '<select class="cli-select" id="tv2-car-grupo"><option value="">Todos</option>' + GRUPOS.map(function (g) { return '<option' + (g[0] === carEstado.grupo ? ' selected' : '') + '>' + g[0] + '</option>'; }).join('') + '</select>') +
      ctrlContrato('tv2-car-contrato', carEstado.contrato, DADOS.contr ? cntCar : null) +
      ctrlDesc('tv2-car-desc', carEstado.desc, DADOS.desc ? cntDesc : null) +
      (DADOS.cad ? controle('Visão', '<select class="cli-select" id="tv2-car-loc"><option value="0"' + (carEstado.loc === '0' ? ' selected' : '') + '>Por agência</option><option value="1"' + (carEstado.loc === '1' ? ' selected' : '') + '>Por cidade</option></select>') : '') + '</div>';
    if (!DADOS.cad) carEstado.loc = '0';
    var ls = arr.filter(function (a) { return (!carEstado.grupo || a.g === carEstado.grupo) && (!carEstado.contrato || contratoDe(a.n) === carEstado.contrato) && (!carEstado.desc || rotDesc(a.d) === carEstado.desc) && (!carEstado.busca || chave(a.n).indexOf(chave(carEstado.busca)) >= 0); });
    // composição de cada nome no período atual (mesmos meses e parques da tabela)
    var CM = window.__tvAgTip ? window.__tvAgTip.compMap(P.atual.map(function (i) { return (D.meses[i] || {}).label; }), k === 'a' ? ['a'] : k === 'p' ? ['p'] : ['a', 'p']) : {};
    var subCar = P.lblAtual + ' · ' + (k === 't' ? 'AquaRio + Paineiras' : NOME[k]);
    if (carEstado.loc === '1') {
      var L = {};
      ls.forEach(function (a) { var kk = a.cad ? (a.cad.cidade || '-') + ' / ' + (a.cad.uf || '-') : 'sem cadastro'; var l = L[kk] = L[kk] || { n: kk, vb: 0, va: 0, ag: 0 }; l.vb += a.vb; l.va += a.va; l.ag++; });
      var ll = Object.values(L).sort(function (a, b) { return (a.va - a.vb) - (b.va - b.vb); });
      html += '<div class="cc" style="overflow-x:auto"><table class="cli-tbl"><thead><tr><th>Cidade / UF</th><th style="text-align:right">Agências</th><th style="text-align:right">' + P.lblBase + '</th><th style="text-align:right">' + P.lblAtual + '</th><th style="text-align:right">Δ volume</th><th style="text-align:right">Δ %</th></tr></thead><tbody>' +
        (ll.length ? ll : [null]).map(function (l) { if (!l) return '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:18px">Nenhuma agência para este filtro em ' + P.lblAtual + ' / ' + P.lblBase + '. Limpe a busca ou escolha outro grupo ou parque.</td></tr>'; return '<tr><td><strong>' + esc(l.n) + '</strong></td><td style="text-align:right">' + l.ag + '</td><td style="text-align:right">' + nf(l.vb) + '</td><td style="text-align:right"><strong>' + nf(l.va) + '</strong></td><td style="text-align:right" class="' + cls(l.va - l.vb) + '">' + sinal(l.va - l.vb, nf) + '</td><td style="text-align:right">' + pill(varPct(l.va, l.vb)) + '</td></tr>'; }).join('') +
        '</tbody></table><div class="cc-s" style="margin-top:6px">Ordenado pela maior queda absoluta. ' + (P.comp === 'ano' ? 'Mesmo período nos dois anos, o que já tira o efeito de sazonalidade do mês.' : 'Mês contra mês anterior: o resultado inclui sazonalidade (dias úteis, feriados, férias).') + '</div></div>';
    } else {
      ls.sort(function (a, b) { return b.va - a.va; });
      var flag = function (v) { return v == null ? '<span style="color:var(--muted);font-size:10.5px">sem cadastro</span>' : v === true || v === 'sim' ? '✔' : v === false || v === 'não' ? '-' : esc(v); };
      var cad = !!DADOS.cad;
      html += '<div class="cc" style="overflow-x:auto"><table class="cli-tbl"><thead><tr><th>Agência</th><th>Contrato</th><th>Desconto</th>' + (cad ? '<th>Cidade / UF</th><th>Portal do Agente</th><th>Portal do Guia</th>' : '') + '<th style="text-align:right">' + P.lblBase + '</th><th style="text-align:right">' + P.lblAtual + '</th><th style="text-align:right">Δ volume</th><th style="text-align:right">Δ %</th><th>Prioridade sugerida</th></tr></thead><tbody>' +
        (ls.length ? ls.slice(0, 300) : [null]).map(function (a) { if (!a) return '<tr><td colspan="' + (cad ? 11 : 8) + '" style="text-align:center;color:var(--muted);padding:18px">Nenhuma agência para este filtro em ' + P.lblAtual + ' / ' + P.lblBase + '. Limpe a busca ou escolha outro grupo ou parque.</td></tr>';
          var g = GRUPOS.filter(function (x) { return x[0] === a.g; })[0];
          return '<tr><td><strong' + tipAg(a.n, subCar, dicComps(CM[a.n])) + '>' + esc(a.n) + '</strong></td><td>' + pillContr(contratoDe(a.n)) + '</td><td>' + pillDesc(a.d) + '</td>' + (cad ? '<td>' + (a.cad ? esc((a.cad.cidade || '-') + ' / ' + (a.cad.uf || '-')) : '<span style="color:var(--muted);font-size:10.5px">sem cadastro</span>') + '</td>' +
            '<td>' + flag(a.cad ? a.cad.portalAgente : null) + '</td><td>' + flag(a.cad ? a.cad.portalGuia : null) + '</td>' : '') +
            '<td style="text-align:right">' + nf(a.vb) + '</td><td style="text-align:right"><strong>' + nf(a.va) + '</strong></td><td style="text-align:right" class="' + cls(a.diff) + '">' + sinal(a.diff, nf) + '</td>' +
            '<td style="text-align:right">' + (a.pct == null ? '<span class="cli-pill novo">novo</span>' : pill(a.pct)) + '</td><td><span class="cli-pill" style="background:' + g[3] + ';color:' + g[2] + '">' + a.g + '</span></td></tr>';
        }).join('') + '</tbody></table>' + (ls.length > 300 ? '<div class="cc-s" style="margin-top:6px">Mostrando 300 de ' + ls.length + '. O Excel traz todas.</div>' : '') + '</div>';
    }
    // lista com marcadores dos clientes da categoria escolhida que não aparecem na tabela
    if (carEstado.contrato && carEstado.contrato !== 'Sem Categoria' && DADOS.contr) {
      var semCompra = clientesSemCompra(carEstado.contrato, arr);
      html += aviso('ℹ️ <strong>' + carEstado.contrato + ' sem compra em ' + P.lblAtual + ' ' + (k === 't' ? '(AquaRio + Paineiras)' : '(' + NOME[k] + ')') + (semCompra.length ? ' (' + semCompra.length + ')' : '') + ':</strong>' +
        (semCompra.length ? '<ul style="margin:6px 0 0 18px;padding:0">' + semCompra.map(function (c) { return '<li>' + esc(c.razao) + (c.cnpj ? ' <span style="color:var(--muted)">· CNPJ ' + esc(c.cnpj) + '</span>' : '') + '</li>'; }).join('') + '</ul>' +
          '<div style="margin-top:6px;font-size:10.5px;color:var(--muted)">Estão na lista de contratos, mas não têm bilhete Trade no recorte escolhido (ou nunca apareceram nas bases do Dash). Entram na tabela assim que comprarem.</div>'
          : ' todos os clientes desta categoria tiveram compra no recorte.'));
    }
    if (DADOS.desc) html += aviso('ℹ️ <strong>Desconto:</strong> faixa Trade <strong>atual</strong> da agência no <strong>AquaRio</strong> (10% ou 20%), pelo preço pago por bilhete contra o tarifário, no último mês de ' + P.lblAtual + ' em que pelo menos metade dos bilhetes dela estava na faixa 10 ou 20. ' +
      'Bilhete em outro preço (balcão, escolar, acordo ou categoria diferente) não entra na conta. O Paineiras não tem faixa de desconto, e "-" é agência cujos bilhetes ficaram em outros preços no período. ' +
      'Dados de 2026 (gerado em ' + esc(String(DADOS.desc.geradoEm || '').slice(0, 10).split('-').reverse().join('/')) + ').');
    if (!DADOS.cad) html += aviso('ℹ️ <strong>Cidade, Portal do Agente e Portal do Guia</strong> entram aqui quando o cadastro oficial de agências for carregado ' +
      '(código, cidade, UF e as flags dos dois portais, separando acesso, habilitação e uso). Nenhuma base do Dash traz esses campos: a UF/PAIS do bruto é do visitante, não da agência.');
    // a lista de agências do Paineiras mudou de método em ago/26 (índice 7): avisa só se o período atual ou o de comparação cruza essa data
    var lados = {}; P.atual.forEach(function (i) { lados[i >= 7 ? 'novo' : 'antigo'] = 1; }); P.base.forEach(function (b) { lados[b[0] === 2026 && b[1] >= 7 ? 'novo' : 'antigo'] = 1; });
    if (k !== 'a' && Object.keys(lados).length > 1) html += aviso('⚠️ <strong>Paineiras, mudança de método em ago/26:</strong> a partir de ago/26 a lista de agências do parque vem do ranking consolidado (cobertura do Trade do parque de cerca de 40% para 88%). ' +
      'Comparativos que cruzam jul/26 e ago/26, ou que põem meses de ago/26 em diante contra 2025, mostram como "novo" ou "crescimento" agências que só passaram a ser identificadas pelo nome.');
    html += aviso('<details><summary style="cursor:pointer;font-weight:700">ℹ️ Como os grupos são calculados</summary><div style="margin-top:6px">O arquivo classifica <em>compradores</em> em 4 grupos de ação (volume x crescimento), não traz uma taxonomia de canais. ' +
      'A segmentação acima usa a mesma regra (mediana de volume do período atual e variação % contra o período de comparação) sobre os números oficiais do Top Clientes; os canais continuam os da planilha TRADE. ' +
      'Pela regra do mapa, agência nova (sem compra no período de comparação) não conta como crescimento e cai em "Recuperar volume" ou "Reavaliar esforço"; ela aparece com a etiqueta "novo" na coluna Δ %.</div></details>');
    box.innerHTML = html;
    box.querySelectorAll('[data-g]').forEach(function (d) { d.onclick = function () { carEstado.grupo = carEstado.grupo === d.getAttribute('data-g') ? '' : d.getAttribute('data-g'); renderCarteira(); }; });
    var t;
    el('tv2-car-busca').oninput = function () { clearTimeout(t); var v = this.value; t = setTimeout(function () { carEstado.busca = v; renderCarteira(); var b = el('tv2-car-busca'); b.focus(); b.setSelectionRange(v.length, v.length); }, 300); };
    el('tv2-car-grupo').onchange = function () { carEstado.grupo = this.value; renderCarteira(); };
    el('tv2-car-contrato').onchange = function () { carEstado.contrato = this.value; renderCarteira(); };
    el('tv2-car-desc').onchange = function () { carEstado.desc = this.value; renderCarteira(); };
    el('tv2-car-mes').onchange = function () { carEstado.mes = this.value; if (this.value === '') carEstado.comp = 'ano'; renderCarteira(); };
    if (el('tv2-car-loc')) el('tv2-car-loc').onchange = function () { carEstado.loc = this.value; renderCarteira(); };
    el('tv2-car-xls').onclick = function () {
      if (typeof XLSX === 'undefined') return;
      var cadX = !!DADOS.cad;
      var rows = [['Agência', 'Contrato', 'Desconto (AquaRio)'].concat(cadX ? ['Cidade', 'UF'] : []).concat([P.lblBase, P.lblAtual, 'Δ volume', 'Δ %', 'Prioridade sugerida'])];
      ls.slice().sort(function (a, b) { return b.va - a.va; }).forEach(function (a) {
        rows.push([a.n, contratoDe(a.n), txtDesc(a.d)].concat(cadX ? [a.cad ? a.cad.cidade || '' : 'sem cadastro', a.cad ? a.cad.uf || '' : ''] : []).concat([Math.round(a.vb), Math.round(a.va), Math.round(a.diff), a.pct == null ? 'novo' : Math.round(a.pct * 1000) / 10, a.g]));
      });
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Carteira');
      XLSX.writeFile(wb, 'carteira_' + P.lblAtual.replace('/', '-') + '_vs_' + P.lblBase.replace('/', '-') + '_' + (k === 't' ? 'todos' : NOME[k]) + '.xlsx');
    };
  }

  // Excel geral do Top Clientes (exportarTopClientesXLSX, do index.html): ganha a coluna "Contrato" depois de Dez, mesclada nas
  // 3 linhas de cada agência como a coluna Agência
  (function () {
    var orig = window.exportarTopClientesXLSX;
    if (typeof orig !== 'function') return;
    window.exportarTopClientesXLSX = function () {
      var wf = typeof XLSX !== 'undefined' ? XLSX.writeFile : null;
      if (wf) XLSX.writeFile = function (wb) {
        try {
          var ws = wb.Sheets[wb.SheetNames[0]], rng = XLSX.utils.decode_range(ws['!ref']), col = rng.e.c + 1;
          XLSX.utils.sheet_add_aoa(ws, [['Contrato']], { origin: { r: 0, c: col } });
          ws['!merges'] = ws['!merges'] || [];
          for (var r = 1; r <= rng.e.r; r += 3) {
            var cel = ws[XLSX.utils.encode_cell({ r: r, c: 0 })];
            XLSX.utils.sheet_add_aoa(ws, [[cel ? contratoDe(cel.v) : '']], { origin: { r: r, c: col } });
            ws['!merges'].push({ s: { r: r, c: col }, e: { r: Math.min(r + 2, rng.e.r), c: col } });
          }
          (ws['!cols'] = ws['!cols'] || []).push({ wch: 18 });
        } catch (e) { if (window.console) console.warn('trade_v2 contrato', e); }
        XLSX.writeFile = wf;
        return wf.apply(this, arguments);
      };
      try { return orig.apply(this, arguments); } finally { if (wf) XLSX.writeFile = wf; }
    };
  })();

  // ================================================================ Cancelamento (28/10/2026)
  // Pedido da gerente comercial (via Paulo): % de cancelamento mensal (os 2 parques, filtrável), % por agência mês a mês,
  // relação com o clima e cancelado em R$. Fonte: trade_cancelamento.json (CARD Robo\canc_agrega.py), CARD por período
  // de visita, só Trade. Cancelado = Cancelada (Estorno) + Cancelado gerou crédito; pedido de cancelamento à parte;
  // não pago fora; no-show = aprovado sem entrada com visita até ontem.
  var cancEstado = { k: 't', mes: '', met: 'canc', min: '100', contrato: '' };
  DADOS.canc = null;
  var promessaCanc = getJSON('trade_cancelamento.json', true).then(function (j) {
    DADOS.canc = j;
    if (window.__tv2Pagina === 'canc') renderCanc();
  });
  function cancSoma(lst) {
    var o = { ag: 0, canc: 0, ped: 0, util: 0, ns: 0, fut: 0, rs_ag: 0, rs_canc: 0, rs_ns: 0 };
    lst.forEach(function (x) { if (x) Object.keys(o).forEach(function (c) { o[c] += x[c] || 0; }); });
    return o;
  }
  function cancParques(k) { return k === 't' ? ['AquaRio', 'Paineiras'] : [k === 'a' ? 'AquaRio' : 'Paineiras']; }
  // meses com base completa para todos os parques do filtro (o Paineiras só tem o Trade no CARD desde ago/26)
  function cancMeses() {
    var C = DADOS.canc, ps = cancParques(cancEstado.k), ini = ps.map(function (p) { return (C.inicio || {})[p] || ''; }).sort().pop() || '';
    var s = {};
    ps.forEach(function (p) { Object.keys((C.meses || {})[p] || {}).forEach(function (m) { if (m >= ini) s[m] = 1; }); });
    return Object.keys(s).sort();
  }
  function cancMes(k, m) { return cancSoma(cancParques(k).map(function (p) { return ((DADOS.canc.meses || {})[p] || {})[m]; })); }
  // % de no-show sobre o que já devia ter acontecido (agendado menos visita futura)
  function txNs(o) { var b = o.ag - o.fut; return b > 0 ? o.ns / b : null; }
  function txCanc(o) { return o.ag ? o.canc / o.ag : null; }
  function rs(v) { return v == null ? '-' : 'R$ ' + Math.round(v).toLocaleString('pt-BR'); }

  function renderCanc() {
    var pg = el('tv2-canc-corpo');
    if (!DADOS.canc) { carregando('tv2-canc-corpo', 'trade_cancelamento.json'); return; }
    var C = DADOS.canc, ms = cancMeses(), k = cancEstado.k;
    if (!ms.length) { pg.innerHTML = aviso('Sem dados de cancelamento ainda.'); return; }
    if (!cancEstado.mes || ms.indexOf(cancEstado.mes) < 0) cancEstado.mes = ms[ms.length - 1];
    var sel = el('tv2-canc-mes');
    if (sel) sel.innerHTML = ms.slice().reverse().map(function (m) { return '<option value="' + m + '"' + (m === cancEstado.mes ? ' selected' : '') + '>' + mesLbl(m) + '</option>'; }).join('');
    var mSel = cancEstado.mes, ate = C.ate, parcial = mSel === ate.slice(0, 7);
    var M = cancMes(k, mSel), ANO = cancSoma(ms.map(function (m) { return cancMes(k, m); }));
    var corK = COR[k];
    var h = '<div class="cli-kpis-ag" style="margin-bottom:14px">' +
      kpi('Bilhetes agendados', nf(M.ag), mesLbl(mSel) + (parcial ? ' (parcial até ' + dataBR(ate).slice(0, 5) + ')' : ''), null, corK) +
      kpi('Cancelados', pf(txCanc(M)), nf(M.canc) + ' bilhetes · ' + rs(M.rs_canc) + (M.ped ? '<br>+ ' + nf(M.ped) + ' com pedido de cancelamento em andamento' : '')) +
      kpi('No-show', pf(txNs(M)), nf(M.ns) + ' bilhetes · ' + rs(M.rs_ns)) +
      kpi('Acumulado ' + mesLbl(ms[0]) + ' a ' + mesLbl(ms[ms.length - 1]), pf(txCanc(ANO)) + ' · ' + pf(txNs(ANO)), 'cancelado · no-show · ' + rs(ANO.rs_canc + ANO.rs_ns) + ' perdidos') +
      '</div>';
    h += '<div class="row2"><div class="cc"><div class="cc-h"><div class="cc-t">% de cancelamento e no-show por mês</div><div class="cc-s">' + NOME[k] + ' · sobre os bilhetes Trade agendados para o mês</div></div><div style="height:260px"><canvas id="tv2-c-canc"></canvas></div></div>' +
      '<div class="cc"><div class="cc-h"><div class="cc-t">Valor perdido por mês (R$)</div><div class="cc-s">Preço dos bilhetes cancelados e dos no-shows</div></div><div style="height:260px"><canvas id="tv2-c-canc-rs"></canvas></div></div></div>';
    h += '<div class="cc" style="margin:14px 0;overflow-x:auto" id="tv2-canc-ag"></div>';
    h += '<div class="cc" style="margin-bottom:14px;overflow-x:auto" id="tv2-canc-clima"></div>';
    h += aviso('ℹ️ <strong>Como ler:</strong> agendado = bilhetes Trade com visita marcada no mês (CARD, período de visita; vendas em maquininha e não pagos ficam fora). ' +
      '<strong>Cancelado</strong> = estorno ou crédito gerado. <strong>No-show</strong> = bilhete aprovado, com visita até ' + dataBR(ate).slice(0, 5) + ', sem entrada registrada; o % de no-show é sobre os bilhetes cuja visita já passou. ' +
      '<strong>Pedido de cancelamento</strong> = ainda aprovado, mas com cancelamento solicitado. <strong>Paineiras só a partir de ago/26</strong>: antes disso a venda Trade do parque não passava pelo CARD, e o AquaRio tem histórico desde jan/26 (na visão dos dois parques, a partir de ago/26). Agência = local de venda no CARD (pedidos do comercial sem agência ficam agrupados). Atualizado todo dia; os meses recentes ainda podem mudar com cancelamentos feitos depois.');
    pg.innerHTML = h;
    var lbl = ms.map(mesLbl);
    grafico('tv2-c-canc', { type: 'line', data: { labels: lbl, datasets: [
      { label: '% cancelado', data: ms.map(function (m) { var v = txCanc(cancMes(k, m)); return v == null ? null : +(v * 100).toFixed(2); }), borderColor: '#C0392B', backgroundColor: '#C0392B', tension: .25, pointRadius: 3 },
      { label: '% no-show', data: ms.map(function (m) { var v = txNs(cancMes(k, m)); return v == null ? null : +(v * 100).toFixed(2); }), borderColor: '#E67E22', backgroundColor: '#E67E22', tension: .25, pointRadius: 3 }] },
      options: { scales: eixos({ y: { beginAtZero: true, grid: { color: grade().grid }, ticks: { color: grade().txt, font: { size: 10 }, callback: function (v) { return v + '%'; } } } }),
        plugins: { tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + (c.raw == null ? '-' : c.raw.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'); } } } } } });
    grafico('tv2-c-canc-rs', { type: 'bar', data: { labels: lbl, datasets: [
      { label: 'Cancelado', data: ms.map(function (m) { return Math.round(cancMes(k, m).rs_canc); }), backgroundColor: '#C0392B', stack: 's' },
      { label: 'No-show', data: ms.map(function (m) { return Math.round(cancMes(k, m).rs_ns); }), backgroundColor: '#E67E22', stack: 's' }] },
      options: { scales: eixos({ x: { stacked: true, grid: { display: false }, ticks: { color: grade().txt, font: { size: 10 } } }, y: { stacked: true, beginAtZero: true, grid: { color: grade().grid }, ticks: { color: grade().txt, font: { size: 10 }, callback: function (v) { return 'R$ ' + nf(v); } } } }),
        plugins: { tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + rs(c.raw); } } } } } });
    renderCancAg(ms);
    renderCancClima();
  }

  // % por agência: mês a mês (histórico) + total do período
  function renderCancAg(ms) {
    var C = DADOS.canc, k = cancEstado.k, met = cancEstado.met, min = Number(cancEstado.min);
    var ag = {}, agc = {};
    cancParques(k).forEach(function (p) {
      Object.keys((C.agencias || {})[p] || {}).forEach(function (a0) {
        var o = C.agencias[p][a0], a = alias(a0); // mesmo agrupamento de agências do Top Clientes (ex.: RIO CARIOCA)
        ag[a] = ag[a] || {}; agc[a] = agc[a] || {};
        Object.keys(o).forEach(function (m) { ag[a][m] = cancSoma([ag[a][m], o[m]]); });
        agc[a][a0] = (agc[a][a0] || 0) + ms.reduce(function (s, m) { return s + ((o[m] || {}).ag || 0); }, 0);
      });
    });
    var linhas = Object.keys(ag).map(function (a) {
      var t = cancSoma(ms.map(function (m) { return ag[a][m]; }));
      return { a: a, t: t, m: ag[a] };
    }).filter(function (l) { return l.t.ag >= min; });
    var cntCanc = contaContrato(linhas, function (l) { return l.a; });
    linhas = linhas.filter(function (l) { return !cancEstado.contrato || contratoDe(l.a) === cancEstado.contrato; });
    var tx = met === 'canc' ? txCanc : txNs;
    linhas.sort(function (x, y) { return (met === 'canc' ? y.t.canc - x.t.canc : y.t.ns - x.t.ns) || y.t.ag - x.t.ag; });
    var cor = function (v) { if (v == null) return ''; var a = Math.min(1, v / 0.15); return 'background:rgba(192,57,43,' + (0.08 + a * 0.55).toFixed(2) + ')'; };
    var h = '<div class="cc-h" style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:flex-end"><div><div class="cc-t">% por agência, mês a mês</div><div class="cc-s">' + NOME[k] + ' · ' + linhas.length + ' agências com ' + nf(min) + '+ bilhetes agendados no período · ordenado por bilhetes ' + (met === 'canc' ? 'cancelados' : 'no-show') + '</div></div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap">' + controle('Indicador', seg('tv2-canc-met', [['canc', '% cancelado'], ['ns', '% no-show']], met, function (v) { cancEstado.met = v; renderCancAg(ms); })) +
      controle('Mínimo', '<select class="cli-select" id="tv2-canc-min">' + ['10', '100', '500', '1000'].map(function (v) { return '<option value="' + v + '"' + (v === cancEstado.min ? ' selected' : '') + '>' + v + '+ bilhetes</option>'; }).join('') + '</select>') +
      ctrlContrato('tv2-canc-contrato', cancEstado.contrato, DADOS.contr ? cntCanc : null) +
      '<button class="cli-seg-btn" style="background:var(--navy);color:#fff;border-color:var(--navy);align-self:flex-end" id="tv2-canc-xls">⬇️ Excel</button></div></div>';
    h += '<table class="cli-table" style="width:100%;font-size:12px"><thead><tr><th style="text-align:left">Agência</th><th style="text-align:left">Contrato</th>' + ms.map(function (m) { return '<th>' + mesLbl(m) + '</th>'; }).join('') +
      '<th>Agendados</th><th>' + (met === 'canc' ? 'Cancelados' : 'No-show') + '</th><th>%</th><th>R$ perdido</th></tr></thead><tbody>';
    linhas.forEach(function (l) {
      var v = tx(l.t);
      h += '<tr><td style="text-align:left;white-space:nowrap"><span' + tipAg(l.a, NOME[k] + ' · ' + mesLbl(ms[0]) + ' a ' + mesLbl(ms[ms.length - 1]), dicComps(agc[l.a]), 'agendados') + '>' + esc(l.a) + '</span></td><td style="text-align:left">' + pillContr(contratoDe(l.a)) + '</td>' + ms.map(function (m) { var o = l.m[m]; var x = o ? tx(o) : null; return '<td style="text-align:right;' + cor(x) + '" title="' + (o ? nf(o.ag) + ' agendados' : '') + '">' + (o && o.ag ? pf(x) : '-') + '</td>'; }).join('') +
        '<td style="text-align:right">' + nf(l.t.ag) + '</td><td style="text-align:right">' + nf(met === 'canc' ? l.t.canc : l.t.ns) + '</td><td style="text-align:right;font-weight:700;' + cor(v) + '">' + pf(v) + '</td><td style="text-align:right">' + rs(met === 'canc' ? l.t.rs_canc : l.t.rs_ns) + '</td></tr>';
    });
    h += '</tbody></table>';
    var box = el('tv2-canc-ag');
    box.innerHTML = h;
    el('tv2-canc-min').onchange = function () { cancEstado.min = this.value; renderCancAg(ms); };
    el('tv2-canc-contrato').onchange = function () { cancEstado.contrato = this.value; renderCancAg(ms); };
    el('tv2-canc-xls').onclick = function () {
      if (typeof XLSX === 'undefined') return;
      // mesma visão da tabela da tela: colunas e ordem iguais, com os filtros de parque, indicador e mínimo selecionados
      var cabec = ['Agência', 'Contrato'].concat(ms.map(mesLbl), ['Agendados', met === 'canc' ? 'Cancelados' : 'No-show', '%', 'R$ perdido']);
      var aoa = [cabec];
      linhas.forEach(function (l) {
        var lin = [l.a, contratoDe(l.a)];
        ms.forEach(function (m) { var o = l.m[m]; lin.push(o && o.ag ? { t: 'n', v: tx(o), z: '0.0%' } : '-'); });
        lin.push(l.t.ag, met === 'canc' ? l.t.canc : l.t.ns, { t: 'n', v: tx(l.t) == null ? 0 : tx(l.t), z: '0.0%' }, { t: 'n', v: Math.round(met === 'canc' ? l.t.rs_canc : l.t.rs_ns), z: '"R$" #,##0' });
        aoa.push(lin);
      });
      var ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [{ wch: 46 }, { wch: 18 }].concat(ms.map(function () { return { wch: 9 }; }), [{ wch: 11 }, { wch: 11 }, { wch: 8 }, { wch: 14 }]);
      ws['!freeze'] = { xSplit: 2, ySplit: 1 };
      var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Cancelamento');
      XLSX.writeFile(wb, 'cancelamento_trade_' + (k === 't' ? 'AquaRio_Paineiras' : NOME[k]) + '_' + (met === 'canc' ? 'cancelado' : 'no-show') + '_min' + min + '.xlsx');
    };
  }

  // clima: dias por faixa de chuva no Rio, com % de cancelamento e no-show dos bilhetes daquele dia
  function renderCancClima() {
    var C = DADOS.canc, k = cancEstado.k, ch = C.chuva || {}, ate = C.ate;
    var F = [['sem', 'Sem chuva (até 1 mm)', function (x) { return x < 1; }], ['leve', 'Chuva (1 a 10 mm)', function (x) { return x >= 1 && x < 10; }], ['forte', 'Chuva forte (10 mm ou mais)', function (x) { return x >= 10; }]];
    var g = {}, DS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], porDia = {};
    F.forEach(function (f) { g[f[0]] = { dias: {}, ag: 0, canc: 0, ns: 0, util: 0 }; });
    cancParques(k).forEach(function (p) {
      Object.keys((C.dias || {})[p] || {}).forEach(function (d) {
        if (d > ate || d.slice(0, 7) < (cancMeses()[0] || '')) return;
        var v = C.dias[p][d], mm = ch[d];
        var w = DS[new Date(d + 'T12:00:00').getDay()];
        porDia[w] = porDia[w] || { ag: 0, canc: 0, ns: 0 };
        porDia[w].ag += v[0]; porDia[w].canc += v[1]; porDia[w].ns += v[2];
        if (mm == null) return;
        var f = F.filter(function (f) { return f[2](mm); })[0];
        var o = g[f[0]]; o.dias[d] = 1; o.ag += v[0]; o.canc += v[1]; o.ns += v[2]; o.util += v[3];
      });
    });
    var h = '<div class="cc-h"><div class="cc-t">Clima e dia da semana</div><div class="cc-s">' + NOME[k] + ' · chuva do dia da visita no Rio (Open-Meteo) · % sobre os bilhetes Trade agendados para aqueles dias</div></div>' +
      '<div class="row2"><table class="cli-table" style="width:100%;font-size:12px"><thead><tr><th style="text-align:left">Chuva no dia da visita</th><th>Dias</th><th>Agendados</th><th>% cancelado</th><th>% no-show</th></tr></thead><tbody>' +
      F.map(function (f) { var o = g[f[0]]; return '<tr><td style="text-align:left">' + f[1] + '</td><td style="text-align:right">' + nf(Object.keys(o.dias).length) + '</td><td style="text-align:right">' + nf(o.ag) + '</td><td style="text-align:right">' + pf(o.ag ? o.canc / o.ag : null) + '</td><td style="text-align:right">' + pf(o.ag ? o.ns / o.ag : null) + '</td></tr>'; }).join('') +
      '</tbody></table><table class="cli-table" style="width:100%;font-size:12px"><thead><tr><th style="text-align:left">Dia da semana</th><th>Agendados</th><th>% cancelado</th><th>% no-show</th></tr></thead><tbody>' +
      ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map(function (w) { var o = porDia[w] || { ag: 0, canc: 0, ns: 0 }; return '<tr><td style="text-align:left">' + w + '</td><td style="text-align:right">' + nf(o.ag) + '</td><td style="text-align:right">' + pf(o.ag ? o.canc / o.ag : null) + '</td><td style="text-align:right">' + pf(o.ag ? o.ns / o.ag : null) + '</td></tr>'; }).join('') +
      '</tbody></table></div><div class="cc-s" style="margin-top:6px">Mostra o que foi observado, não prova causa: o cancelamento costuma ser decidido antes do dia, e a chuva pesa mais no no-show (o grupo não aparece).</div>';
    el('tv2-canc-clima').innerHTML = h;
  }

  // ================================================================ TRÊS PESCADORES (13/11/2026)
  // Pedido da Paula Bottino: visão do Três Pescadores (3P, Aparecida) com B2B e B2C. B2B = Trade (agências e Portal de
  // Agentes); B2C = total do parque menos B2B (Bilheteria + E-commerce + Cross). Total = visitação da planilha Visitação
  // Parques. Fonte: trade_3p.json (levantamento do agente de dados, 13/11/2026). A fonte do B2B muda ao longo da série:
  // bruto (jan/25 a jun/26), tratado da Bia/Niko (jul a out/26) e regra espelho do bruto no mês corrente (parcial).
  var tresEstado = { per: '12m', mes: '', sub: 'geral' };
  DADOS.t3p = null;
  getJSON('trade_3p.json', true).then(function (j) { DADOS.t3p = j; if (window.__tv2Pagina === 'tres') renderTres(); });
  window.__tv2TresMes = function (v) { tresEstado.mes = v; renderTres(); };
  var COR_3P = { b2b: '#1F7A8C', b2c: '#E8A820', Trade: '#1F7A8C', Bilheteria: '#9AA9B4', Ecommerce: '#E8A820', Cross: '#6A4C93' };
  var NOME_CANAL = { Trade: 'Trade (B2B)', Bilheteria: 'Bilheteria', Ecommerce: 'E-commerce', Cross: 'Cross' };
  function mesAnt(k) { var a = Number(k.slice(0, 4)), m = Number(k.slice(5, 7)) - 1; return m ? ym(a, m - 1) : ym(a - 1, 11); }
  function mesAnoAnt(k) { return ym(Number(k.slice(0, 4)) - 1, Number(k.slice(5, 7)) - 1); }
  // variação contra um mês de base; mês parcial ou B2B incompleto (piso) não entram como base de comparação
  function cmp3p(atual, base, lbl, campo) {
    if (!base || base.parcial || (campo === 'b2b' && (base.b2bIncompleto || atual.b2bIncompleto))) {
      return 'vs ' + lbl + ': ' + (base && base.parcial ? 'mês parcial' : base ? 'base incompleta' : 'sem base');
    }
    return 'vs ' + lbl + ' (' + nf(base[campo]) + '): ' + pill(varPct(atual[campo], base[campo]));
  }
  var tresSubs = [['geral', '📊 Visão geral'], ['cli', '🏆 Clientes'], ['rec', '💰 Receita'], ['balsa', '⛴️ Balsa e acessórios'], ['esc', '🎒 Escolar e produtos'], ['dia', '📅 Dias e origem']];
  function renderTres() {
    var pg = el('tv2-tres-corpo');
    if (!DADOS.t3p) { carregando('tv2-tres-corpo', 'trade_3p.json'); return; }
    var T = DADOS.t3p, M = T.meses, todos = Object.keys(M).sort();
    var fechados = todos.filter(function (m) { return !M[m].parcial; });
    var meses = periodoMeses(tresEstado.per).filter(function (m) { return M[m]; });
    if (!tresEstado.mes || !M[tresEstado.mes] || M[tresEstado.mes].parcial) tresEstado.mes = fechados[fechados.length - 1];
    var sel = el('tv2-tres-mes');
    if (sel) sel.innerHTML = fechados.slice().reverse().map(function (m) { return '<option value="' + m + '"' + (m === tresEstado.mes ? ' selected' : '') + '>' + mesLbl(m) + '</option>'; }).join('');
    killTres();
    pg.innerHTML = '<div class="tv2-subbar">' + tresSubs.map(function (x) { return '<button type="button" class="tv2-subtab' + (x[0] === tresEstado.sub ? ' on' : '') + '" data-sub="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div><div id="tv2-tres-sub"></div>';
    pg.querySelectorAll('[data-sub]').forEach(function (b) { b.onclick = function () { tresEstado.sub = b.getAttribute('data-sub'); renderTres(); }; });
    var box = el('tv2-tres-sub'), m0 = tresEstado.mes, sub = tresEstado.sub;
    if (sub === 'geral') return renderTresGeral(box, T, M, todos, fechados, meses, m0);
    if (sub === 'balsa') return renderTresBalsa(box, T, M, fechados, m0);
    if (!DADOS.t3pd) { carregando('tv2-tres-sub', 'trade_3p_detalhe.json'); return; }
    ({ cli: renderTresCli, rec: renderTresRec, esc: renderTresEsc, dia: renderTresDia })[sub](box, DADOS.t3pd, T, m0);
  }
  function renderTresGeral(pg, T, M, todos, fechados, meses, m0) {
    var X = M[m0], A = M[mesAnoAnt(m0)], P = M[mesAnt(m0)];
    var asc = X.b2bIncompleto ? '*' : '';
    var html = '<div class="sec" style="margin-top:6px"><div><div class="sec-t">' + mesLbl(m0).toUpperCase() + ' · TRÊS PESCADORES</div>' +
      '<div class="sec-s">B2B = Trade (agências e Portal de Agentes) · B2C = total do parque menos B2B (Bilheteria, E-commerce e Cross) · Total = visitação da planilha Visitação Parques</div></div><span class="badge">Aparecida</span></div>';
    html += '<div class="cli-kpis-ag">' +
      kpi('Visitação total', nf(X.total), cmp3p(X, A, mesLbl(mesAnoAnt(m0)), 'total') + '<br>' + cmp3p(X, P, mesLbl(mesAnt(m0)), 'total')) +
      kpi('B2B (Trade)', nf(X.b2b) + asc, cmp3p(X, A, mesLbl(mesAnoAnt(m0)), 'b2b') + '<br>' + cmp3p(X, P, mesLbl(mesAnt(m0)), 'b2b'), null, COR_3P.b2b) +
      kpi('B2C', nf(X.b2c), cmp3p(X, A, mesLbl(mesAnoAnt(m0)), 'b2c') + '<br>' + cmp3p(X, P, mesLbl(mesAnt(m0)), 'b2c'), null, COR_3P.b2c) +
      kpi('Share B2B', pf(X.b2b / X.total) + asc, A ? 'mesmo mês de 2025: ' + pf(A.b2b / A.total) + (A.b2bIncompleto ? '*' : '') : 'sem base em 2025') + '</div>';
    // acumulado do ano até o mês em foco (jan até o mês), contra o mesmo período do ano anterior (só 2026 tem base)
    // Acumulado do ano até o mês em foco. O total mostrado soma todos os meses; a comparação com o ano anterior usa só os meses
    // fechados com base (para o B2B, só os meses em que os dois lados têm arquivo completo no bruto: jan/25, jun/25 e jan/26 são piso)
    var anoF = Number(m0.slice(0, 4)), mesF = Number(m0.slice(5, 7)), AC = { t: 0, b: 0, c: 0, inc: false }, msAc = [];
    for (var im = 0; im < mesF; im++) { var k1 = ym(anoF, im); if (M[k1]) { msAc.push(k1); AC.t += M[k1].total; AC.b += M[k1].b2b; AC.c += M[k1].b2c; if (M[k1].b2bIncompleto) AC.inc = true; } }
    var parTodos = anoF === 2026 ? msAc.filter(function (m) { return !M[m].parcial; }).map(function (m) { return [m, mesAnoAnt(m)]; }).filter(function (x) { return M[x[1]] && !M[x[1]].parcial; }) : [];
    var parB2B = anoF === 2026 ? t3pPares(M, msAc) : [];
    function somaPar(par, campo, i) { return par.reduce(function (s, x) { return s + M[x[i]][campo]; }, 0); }
    var lblAc = 'Jan-' + MES[mesF - 1] + '/' + String(anoF).slice(2);
    function cmpAc(campo) {
      var par = campo === 'b2b' ? parB2B : parTodos;
      if (!par.length) return 'sem meses comparáveis com o ano anterior';
      var a1 = somaPar(par, campo, 0), a0 = somaPar(par, campo, 1);
      return par.length + ' meses comparáveis: ' + nf(a1) + ' x ' + nf(a0) + ' do ano anterior ' + pill(varPct(a1, a0));
    }
    var shAtual = parB2B.length ? somaPar(parB2B, 'b2b', 0) / somaPar(parB2B, 'total', 0) : null, shBase = parB2B.length ? somaPar(parB2B, 'b2b', 1) / somaPar(parB2B, 'total', 1) : null;
    html += '<div class="sec" style="margin-top:18px"><div><div class="sec-t">ACUMULADO ' + lblAc.toUpperCase() + '</div><div class="sec-s">Soma dos meses de janeiro até ' + mesLbl(m0) + '; a comparação com o ano anterior usa só os meses fechados e com arquivo completo nos dois lados' + (AC.inc ? ' (* = o total inclui meses com B2B incompleto no bruto)' : '') + '</div></div></div>';
    html += '<div class="cli-kpis-ag">' + kpi('Visitação total', nf(AC.t), cmpAc('total')) +
      kpi('B2B (Trade)', nf(AC.b) + (AC.inc ? '*' : ''), cmpAc('b2b'), null, COR_3P.b2b) + kpi('B2C', nf(AC.c), cmpAc('b2c'), null, COR_3P.b2c) +
      kpi('Share B2B', pf(AC.t ? AC.b / AC.t : null) + (AC.inc ? '*' : ''), parB2B.length ? 'meses comparáveis: ' + pf(shAtual) + ' x ' + pf(shBase) + ' do ano anterior' : 'sem meses comparáveis com o ano anterior') + '</div>';
    // gráfico 1: composição mensal B2C + B2B = total; gráfico 2: share B2B
    html += '<div class="row2"><div class="cc"><div class="cc-h"><div class="cc-t">Visitação mensal · B2B e B2C</div><div class="cc-s">Barras empilhadas somam o total do parque' +
      (meses.some(function (m) { return M[m].parcial; }) ? ' · ' + mesLbl(todos[todos.length - 1]) + ' parcial até ' + dataBR(T.ate).slice(0, 5) + ' (barra clara)' : '') + '</div></div><div style="height:280px"><canvas id="tv2-c-3p"></canvas></div></div>' +
      '<div class="cc"><div class="cc-h"><div class="cc-t">Share B2B no total do parque</div><div class="cc-s">% da visitação que veio do Trade' + (meses.some(function (m) { return M[m].b2bIncompleto; }) ? ' · ponto vazado = B2B incompleto no bruto (piso)' : '') + '</div></div><div style="height:280px"><canvas id="tv2-c-3p-sh"></canvas></div></div></div>';
    // composição por canal (só onde a Bia classificou)
    var comCanal = meses.filter(function (m) { return M[m].canal; });
    if (comCanal.length) {
      html += '<div class="cc" style="margin:14px 0"><div class="cc-h"><div class="cc-t">Composição por canal · ' + mesLbl(comCanal[0]) + ' a ' + mesLbl(comCanal[comCanal.length - 1]) + '</div>' +
        '<div class="cc-s">Canais da planilha Share Canal de Venda (aba Soul Parques): tratado da Bia/Niko nos meses fechados e regra espelho no mês corrente. Cross = Time Cross, vendas por Tick. Antes de jul/26 não há canal por parque no Dash.</div></div>' +
        '<div style="height:260px"><canvas id="tv2-c-3p-can"></canvas></div></div>';
    }
    // tabela mensal
    html += '<div class="cc" style="margin:14px 0;overflow-x:auto"><div class="cc-h" style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><div class="cc-t">Detalhe mensal</div>' +
      '<div class="cc-s">Variação de 2026 contra o mesmo mês de 2025; mês parcial e B2B incompleto ficam sem variação</div></div><button class="cli-seg-btn" style="background:var(--navy);color:#fff;border-color:var(--navy)" id="tv2-tres-xls">⬇️ Excel</button></div>' +
      '<table class="cli-tbl"><thead><tr><th>Mês</th><th style="text-align:right">Total</th><th style="text-align:right">B2B</th><th style="text-align:right">B2C</th><th style="text-align:right">% B2B</th>' +
      '<th style="text-align:right">Δ B2B vs 2025</th><th style="text-align:right">Δ B2C vs 2025</th><th>Origem do B2B</th></tr></thead><tbody>';
    var FONTE = { bruto: 'Bruto (agência)', bia: 'Tratado Bia/Niko', espelho: 'Regra espelho' };
    function dlt(x, campo) {
      var b = M[mesAnoAnt(x)];
      if (Number(x.slice(0, 4)) < 2026 || !b || M[x].parcial || b.parcial || (campo === 'b2b' && (M[x].b2bIncompleto || b.b2bIncompleto))) return '<span style="color:var(--muted)">-</span>';
      return pill(varPct(M[x][campo], b[campo]));
    }
    meses.slice().reverse().forEach(function (m) {
      var o = M[m];
      html += '<tr><td><strong>' + mesLbl(m) + '</strong>' + (o.parcial ? ' <span class="cli-pill zero">parcial até ' + dataBR(T.ate).slice(0, 5) + '</span>' : '') + '</td><td style="text-align:right">' + nf(o.total) + '</td>' +
        '<td style="text-align:right"><strong>' + nf(o.b2b) + '</strong>' + (o.b2bIncompleto ? '*' : '') + '</td><td style="text-align:right">' + nf(o.b2c) + '</td><td style="text-align:right">' + pf(o.b2b / o.total) + (o.b2bIncompleto ? '*' : '') + '</td>' +
        '<td style="text-align:right">' + dlt(m, 'b2b') + '</td><td style="text-align:right">' + dlt(m, 'b2c') + '</td><td style="font-size:11px;color:var(--muted)">' + FONTE[o.fonte] + '</td></tr>';
    });
    html += '</tbody></table></div>';
    var shs = todos.filter(function (m) { return !M[m].b2bIncompleto; }).map(function (m) { return M[m].b2b / M[m].total; });
    var ultCan = fechados.filter(function (m) { return M[m].canal; }).pop(), cr = ultCan ? M[ultCan] : null;
    html += aviso('ℹ️ <strong>Como ler:</strong> o B2B do 3P é pequeno (de ' + pf(Math.min.apply(null, shs)) + ' a ' + pf(Math.max.apply(null, shs)) + ' da visitação nos meses com B2B completo) e o B2C domina. ' +
      (cr ? 'O Cross (Time Cross, desde jul/26) fica dentro do B2C: em ' + mesLbl(ultCan) + ' foram ' + nf(cr.canal.Cross) + ' bilhetes, ' + pf(cr.canal.Cross / cr.total, 0) + ' do parque. ' : '') +
      '2025 e jan a jun/26 não separam o Cross (não há Time Cross no período), então o B2C desses meses é Bilheteria + E-commerce.');
    html += aviso('⚠️ <strong>A origem do B2B muda na série:</strong> jan/25 a jun/26 pelo bruto de bilheteria (agência no bruto, sem CARD), jul a out/26 pelo tratado da Bia/Niko e o mês corrente pela regra espelho do bruto. ' +
      'A diferença é de dezenas de bilhetes por mês, mas a série não é 100% homogênea. ' +
      '<strong>* Jan/25, jun/25 e jan/26:</strong> o arquivo bruto do mês está incompleto (parou entre os dias 21 e 24), então o B2B é um piso e esses meses não entram nas variações de B2B. O total sempre vem da planilha de visitação. ' +
      'O total de abr/26 e o do mês corrente podem mudar com o fechamento da Controladoria.');
    pg.innerHTML = html;
    var lbl = meses.map(mesLbl);
    var par = meses.map(function (m) { return !!M[m].parcial; });
    grafico('tv2-c-3p', { type: 'bar', data: { labels: lbl, datasets: [
      { label: 'B2C', data: meses.map(function (m) { return M[m].b2c; }), backgroundColor: meses.map(function (m, i) { return par[i] ? 'rgba(232,168,32,.45)' : COR_3P.b2c; }), stack: 's' },
      { label: 'B2B (Trade)', data: meses.map(function (m) { return M[m].b2b; }), backgroundColor: meses.map(function (m, i) { return par[i] ? 'rgba(31,122,140,.45)' : COR_3P.b2b; }), stack: 's' }] },
      options: { scales: eixos({ x: { stacked: true, grid: { display: false }, ticks: { color: grade().txt, font: { size: 10 } } }, y: { stacked: true, beginAtZero: true, grid: { color: grade().grid }, ticks: { color: grade().txt, font: { size: 10 }, callback: function (v) { return nf(v); } } } }),
        plugins: { tooltip: { callbacks: { afterBody: function (it) { var o = M[meses[it[0].dataIndex]]; return 'Total: ' + nf(o.total) + ' · Share B2B: ' + pf(o.b2b / o.total) + (o.b2bIncompleto ? ' (B2B incompleto)' : '') + (o.parcial ? ' · parcial' : ''); } } } } } });
    grafico('tv2-c-3p-sh', { type: 'line', data: { labels: lbl, datasets: [{ label: 'Share B2B', data: meses.map(function (m) { return +(M[m].b2b / M[m].total * 100).toFixed(2); }), borderColor: COR_3P.b2b, backgroundColor: COR_3P.b2b, borderWidth: 2, tension: .25,
      pointRadius: meses.map(function (m) { return M[m].parcial || M[m].b2bIncompleto ? 5 : 2.5; }), pointBackgroundColor: meses.map(function (m) { return M[m].parcial || M[m].b2bIncompleto ? 'transparent' : COR_3P.b2b; }) }] },
      options: { scales: eixos({ y: { beginAtZero: true, grid: { color: grade().grid }, ticks: { color: grade().txt, font: { size: 10 }, callback: function (v) { return v + '%'; } } } }),
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return 'Share B2B: ' + c.raw.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'; } } } } } });
    if (comCanal.length) {
      var canais = ['Trade', 'Bilheteria', 'Ecommerce', 'Cross'];
      grafico('tv2-c-3p-can', { type: 'bar', data: { labels: comCanal.map(mesLbl), datasets: canais.map(function (c) {
        return { label: NOME_CANAL[c], data: comCanal.map(function (m) { return M[m].canal[c]; }), backgroundColor: COR_3P[c], stack: 's' };
      }) }, options: { scales: eixos({ x: { stacked: true, grid: { display: false }, ticks: { color: grade().txt, font: { size: 10 } } }, y: { stacked: true, beginAtZero: true, grid: { color: grade().grid }, ticks: { color: grade().txt, font: { size: 10 }, callback: function (v) { return nf(v); } } } }),
        plugins: { tooltip: { callbacks: { afterBody: function (it) { var o = M[comCanal[it[0].dataIndex]], t = o.canal.Trade + o.canal.Bilheteria + o.canal.Ecommerce + o.canal.Cross; return 'Total dos canais: ' + nf(t) + (o.parcial ? ' · parcial' : ''); } } } } } });
    }
    el('tv2-tres-xls').onclick = function () {
      if (typeof XLSX === 'undefined') return;
      var rows = [['Mês', 'Total', 'B2B (Trade)', 'B2C', '% B2B', 'B2B incompleto', 'Parcial', 'Origem do B2B', 'Bilheteria', 'E-commerce', 'Cross']];
      meses.forEach(function (m) {
        var o = M[m], c = o.canal || {};
        rows.push([mesLbl(m), o.total, o.b2b, o.b2c, Math.round(o.b2b / o.total * 1000) / 10, o.b2bIncompleto ? 'sim' : '', o.parcial ? 'sim' : '', FONTE[o.fonte], c.Bilheteria != null ? c.Bilheteria : '', c.Ecommerce != null ? c.Ecommerce : '', c.Cross != null ? c.Cross : '']);
      });
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Três Pescadores');
      XLSX.writeFile(wb, 'tres_pescadores_b2b_b2c.xlsx');
    };
  }

  // ---------------------------------------------------------------- 3P como parque do Trade: subseções (13/11/2026)
  // Pedido do Paulo: o Três Pescadores entra como um parque novo do Trade, com todos os acompanhamentos que os dados permitem
  // (Clientes, Receita, Escolar e produtos, Dias e origem), sem meta e sem entrar nos totais de AquaRio + Paineiras.
  // Fonte: trade_3p_detalhe.json (bruto 3P: acesso = ENTRADA AVULSA + VISITANTES; Trade = agência não numérica ou PORTAL DE AGENTES;
  // Time Cross fica fora). Não existem no 3P: cancelamento/no-show (o bruto só tem bilhete utilizado) e APPAI.
  DADOS.t3pd = null;
  getJSON('trade_3p_detalhe.json', true).then(function (j) { DADOS.t3pd = j; if (window.__tv2Pagina === 'tres') renderTres(); });
  (function () {
    var c = document.createElement('style');
    c.textContent = '.tv2-subbar{display:flex;border-bottom:2px solid var(--border);margin:4px 0 16px;overflow-x:auto;scrollbar-width:none}.tv2-subbar::-webkit-scrollbar{display:none}' +
      '.tv2-subtab{flex:0 0 auto;background:none;border:none;font-family:inherit;font-size:12px;font-weight:600;color:var(--muted);padding:11px 18px;min-height:44px;cursor:pointer;border-bottom:3px solid transparent;margin-bottom:-2px;white-space:nowrap}' +
      '.tv2-subtab:hover{color:var(--text)}.tv2-subtab.on{color:var(--aqua);border-bottom-color:var(--aqua)}.tv2-subtab:focus-visible{outline:2px solid var(--aqua);outline-offset:-2px}' +
      '#tv2-tres-corpo canvas{max-height:none}#tv2-tres-corpo .cli-tbl td[style*="text-align:right"]{white-space:nowrap}' +
      '@media(max-width:640px){#tv2-tres-corpo .cc div[style*="height:270px"],#tv2-tres-corpo .cc div[style*="height:280px"]{height:330px!important}#tv2-tres-corpo .cc div[style*="height:260px"]{height:300px!important}' +
      '#tv2-tres-corpo .cli-seg-btn{min-height:44px}#tv2-tres-corpo .cli-select{min-height:44px;font-size:16px}#tv2-tres-corpo .cli-tbl th,#tv2-tres-corpo .cli-tbl td{padding:8px 7px}#tv2-tres-corpo .cli-tbl td:not([style*="text-align:right"]){min-width:120px}}';
    document.head.appendChild(c);
  })();
  // O bruto do 3P traz acentos quebrados (U+FFFD), como o do AquaRio. Reparo palavra a palavra; o que não estiver no
  // dicionário perde só o caractere quebrado (nunca aparece o losango).
  var REP3P = {};
  (function () {
    var cru = { 'ag#ncia': 'agência', 'andr#ia': 'andréia', 'arac#': 'arac', 'associa#ao': 'associação', 'arauc#ria': 'araucária', 'ara#jo': 'araújo', 'cart#o': 'cartão', 'col#gio': 'colégio',
      'concei#ao': 'conceição', 'concei##o': 'conceição', 'cora##o': 'coração', 'cr#dito': 'crédito', 'crian#as': 'crianças', 'd#bito': 'débito', 'f#': 'fé', 'f#tima': 'fátima', 'gon#alves': 'gonçalves',
      'guaratinguet#': 'guaratinguetá', 'institui##o': 'instituição', 'institui##es': 'instituições', 'ita#': 'itaú', 'jos#': 'josé', 'louren#o': 'lourenço', 'par#quia': 'paróquia',
      'ribeir#o': 'ribeirão', 'servi#os': 'serviços', 'sim#es': 'simões', 's#o': 'são', 'tr#s': 'três', 'tur#stico': 'turístico', 'p#blicas': 'públicas', '#gua': 'água' };
    REP3P = {};
    Object.keys(cru).forEach(function (k) { REP3P[k.replace(/#/g, '�')] = cru[k]; });
  })();
  function rep3p(s) {
    return String(s == null ? '' : s).replace(/[^\s,()+\-\/]*�[^\s,()+\-\/]*/g, function (t) {
      var r = REP3P[t.toLowerCase()];
      if (r == null) return t.replace(/�/g, '');
      return t === t.toUpperCase() ? r.toUpperCase() : /^[A-Z]/.test(t) ? r.charAt(0).toUpperCase() + r.slice(1) : r;
    });
  }
  var PAL3P = ['#1F7A8C', '#E8A820', '#6A4C93', '#2D6A2B', '#C0392B', '#005F8E', '#B45309', '#7A8B99'];
  // meses comparáveis com o ano anterior: o mês e o mesmo mês do ano anterior fechados e com arquivo completo no bruto
  // (jan/25, jun/25 e jan/26 vêm truncados). Devolve pares [mês, mês do ano anterior].
  function t3pPares(M, ms) {
    return ms.filter(function (m) { return !M[m].parcial && !M[m].b2bIncompleto; }).map(function (m) { return [m, mesAnoAnt(m)]; })
      .filter(function (x) { return M[x[1]] && !M[x[1]].parcial && !M[x[1]].b2bIncompleto; });
  }
  // período escolhido: meses com dado; mês parcial fica fora (parcial nunca contra mês inteiro)
  function t3pPeriodo(T) {
    var M = T.meses, ms = periodoMeses(tresEstado.per).filter(function (m) { return M[m]; });
    var fech = ms.filter(function (m) { return !M[m].parcial; }), pares = t3pPares(M, fech);
    return { ms: ms, fech: fech, pares: pares, baseOk: pares.length > 0, parcial: ms.filter(function (m) { return M[m].parcial; }),
      trunc: fech.filter(function (m) { return M[m].b2bIncompleto; }),
      fora: fech.filter(function (m) { return !pares.some(function (x) { return x[0] === m; }); }) };
  }
  // junta grafias que só diferem pelo acento quebrado (ex.: COLÉGIO x COL?GIO): a chave do arquivo descarta o caractere quebrado
  // e a da tela repara o acento, então o mesmo nome podia aparecer duas vezes. O nome exibido é o da grafia com mais bilhetes.
  function juntaAg(lista) {
    var o = {};
    lista.forEach(function (a) {
      var n = rep3p(a.n), k = chave(n), x = o[k], tot = Object.keys(a.v).reduce(function (s, m) { return s + a.v[m]; }, 0);
      if (!x) x = o[k] = { n: n, v: {}, mx: -1, gr: {} };
      Object.keys(a.v).forEach(function (m) { x.v[m] = (x.v[m] || 0) + a.v[m]; x.gr[n] = x.gr[n] || {}; x.gr[n][m] = (x.gr[n][m] || 0) + a.v[m]; });
      if (tot > x.mx) { x.mx = tot; x.n = n; }
    });
    return Object.keys(o).map(function (k) { return o[k]; });
  }
  function t3pSoma(v, ms) { return ms.reduce(function (s, m) { return s + (v[m] || 0); }, 0); }
  function somaDic(lista, campo, ms) {
    var o = {};
    ms.forEach(function (m) { var d = (lista[m] || {})[campo] || {}; Object.keys(d).forEach(function (k) { o[k] = (o[k] || 0) + d[k]; }); });
    return o;
  }
  function topDic(o, n, excl) {
    return Object.keys(o).filter(function (k) { return !(excl && excl.test(k)); }).sort(function (a, b) { return o[b] - o[a]; }).slice(0, n).map(function (k) { return [k, o[k]]; });
  }
  function nota3p(P, comp) {
    var h = '';
    if (P.parcial.length) h += 'O mês parcial (' + P.parcial.map(mesLbl).join(', ') + ') fica fora desta tela e entra quando fechar. ';
    if (P.trunc.length) h += '<strong>Arquivo incompleto no bruto</strong> (' + P.trunc.map(mesLbl).join(', ') + '): os valores desses meses são piso. ';
    if (comp && P.baseOk && P.fora.length) h += 'A comparação com o ano anterior usa só os ' + P.pares.length + ' meses em que os dois lados têm arquivo completo (ficam fora: ' + P.fora.map(mesLbl).join(', ') + '). ';
    if (comp && !P.baseOk) h += 'Não há meses comparáveis com o ano anterior no período escolhido. ';
    return h ? aviso('ℹ️ ' + h) : '';
  }
  function moeda(v) { return v == null ? '-' : 'R$ ' + Math.round(v).toLocaleString('pt-BR'); }
  function moeda2(v) { return v == null ? '-' : 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function killTres() { Object.keys(charts).forEach(function (id) { if (/^tv2-c-3p/.test(id)) kill(id); }); }

  // ================================================================ 3P > CLIENTES
  var tresCli = { busca: '' };
  function renderTresCli(box, D3, T) {
    var M = T.meses, P = t3pPeriodo(T);
    if (!P.fech.length) { box.innerHTML = aviso('Sem mês fechado no período escolhido.'); return; }
    var linhas = juntaAg(D3.agencias).map(function (a) {
      var ult = Object.keys(a.v).sort().pop();
      return { n: a.n, gr: a.gr, va: t3pSoma(a.v, P.fech), vap: P.baseOk ? t3pSoma(a.v, P.pares.map(function (x) { return x[0]; })) : null, vbp: P.baseOk ? t3pSoma(a.v, P.pares.map(function (x) { return x[1]; })) : null, ativos: P.fech.filter(function (m) { return (a.v[m] || 0) > 0; }).length, ult: ult, v: a.v };
    }).filter(function (l) { return l.va > 0 || (l.vbp || 0) > 0; });
    var totA = linhas.reduce(function (s, l) { return s + l.va; }, 0), totAp = P.baseOk ? linhas.reduce(function (s, l) { return s + l.vap; }, 0) : null, totBp = P.baseOk ? linhas.reduce(function (s, l) { return s + l.vbp; }, 0) : null;
    linhas.sort(function (a, b) { return b.va - a.va || a.n.localeCompare(b.n); });
    var ativas = linhas.filter(function (l) { return l.va > 0; });
    var top5 = ativas.slice(0, 5).reduce(function (s, l) { return s + l.va; }, 0);
    var recorrentes = ativas.filter(function (l) { return l.ativos >= 3; });
    var opM = {};
    (D3.oportunidades || []).forEach(function (x) {
      var n = rep3p(x.n), k = chave(n), y = opM[k];
      if (!y) opM[k] = { n: n, ultimo: x.ultimo, total: x.total, mesesAtivos: x.mesesAtivos, gr: {} };
      opM[k].gr[n] = (opM[k].gr[n] || 0) + x.total;
      if (y) { y.total += x.total; if (x.ultimo > y.ultimo) y.ultimo = x.ultimo; if (x.mesesAtivos > y.mesesAtivos) y.mesesAtivos = x.mesesAtivos; }
    });
    var opTodas = Object.keys(opM).map(function (k) { return opM[k]; }).sort(function (a, b) { return b.total - a.total; });
    var lblP = P.fech.length === 1 ? mesLbl(P.fech[0]) : mesLbl(P.fech[0]) + ' a ' + mesLbl(P.fech[P.fech.length - 1]);
    var ast = P.trunc.length ? '*' : '';
    var html = '<div class="sec" style="margin-top:6px"><div><div class="sec-t">RANKING DE AGÊNCIAS · TRÊS PESCADORES</div><div class="sec-s">Bilhetes Trade de acesso por agência, ' + lblP +
      ' · agência = nome no bruto (ver observações) · comparação contra o mesmo período do ano anterior</div></div><span class="badge">' + ativas.length + ' agências</span></div>';
    html += '<div class="cli-kpis-ag">' + kpi('Bilhetes Trade (agências)', nf(totA) + ast, P.baseOk ? P.pares.length + ' meses comparáveis: ' + nf(totAp) + ' x ' + nf(totBp) + ' do ano anterior ' + pill(varPct(totAp, totBp)) : 'sem meses comparáveis com o ano anterior') +
      kpi('Agências ativas', nf(ativas.length), recorrentes.length + ' recorrentes (3+ meses com compra)') +
      kpi('Concentração top 5', pf(totA ? top5 / totA : null), 'das ' + nf(totA) + ' bilhetes do período') + kpi('Paradas há 6+ meses', nf(opTodas.length), 'sem compra há 6 meses ou mais (lista no fim da tela)') + '</div>';
    // evolução das 8 maiores
    html += '<div class="cc" style="margin-bottom:14px"><div class="cc-h"><div class="cc-t">Evolução mensal · 8 maiores agências do período</div><div class="cc-s">Bilhetes Trade por mês, meses fechados</div></div><div style="height:270px"><canvas id="tv2-c-3p-cli"></canvas></div></div>';
    html += '<div class="cc" style="overflow-x:auto"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-bottom:12px">' +
      controle('Buscar', '<input id="tv2-tres-busca" class="cli-select" style="background-image:none;padding-right:11px;min-width:200px" placeholder="nome da agência" value="' + esc(tresCli.busca) + '">') +
      '<button class="cli-seg-btn" style="background:var(--navy);color:#fff;border-color:var(--navy);margin-left:auto" id="tv2-tres-cli-xls">⬇️ Excel</button></div>';
    var ls = linhas.filter(function (l) { return !tresCli.busca || chave(l.n).indexOf(chave(tresCli.busca)) >= 0; });
    html += '<table class="cli-tbl"><thead><tr><th>#</th><th>Agência</th><th style="text-align:right">' + lblP + '</th><th style="text-align:right">Part.</th>' +
      '<th style="text-align:right" title="Soma só dos meses comparáveis (arquivo completo nos dois anos)">Comparável ano ant.</th><th style="text-align:right" title="Mesmos meses do período atual">Comparável atual</th><th style="text-align:right">Δ %</th>' +
      '<th style="text-align:right">Meses ativos</th><th>Última compra</th></tr></thead><tbody>';
    if (!ls.length) html += '<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:18px">Nenhuma agência para este filtro em ' + lblP + '. Limpe a busca ou escolha outro período.</td></tr>';
    ls.slice(0, 50).forEach(function (l, i) {
      html += '<tr><td style="color:var(--muted)">' + (i + 1) + '</td><td><strong' + tipAg(l.n, lblP + ' · Três Pescadores', Object.keys(l.gr).map(function (nn) { return { n: nn, v: t3pSoma(l.gr[nn], P.fech) }; })) + '>' + esc(l.n) + '</strong></td><td style="text-align:right"><strong>' + nf(l.va) + '</strong></td><td style="text-align:right">' + pf(totA ? l.va / totA : null) + '</td>' +
        '<td style="text-align:right">' + (P.baseOk ? nf(l.vbp) : '-') + '</td><td style="text-align:right">' + (P.baseOk ? nf(l.vap) : '-') + '</td>' +
        '<td style="text-align:right">' + (!P.baseOk ? '-' : l.vbp ? pill(varPct(l.vap, l.vbp)) : l.vap ? '<span class="cli-pill novo">novo</span>' : '-') + '</td>' +
        '<td style="text-align:right">' + l.ativos + '</td><td style="white-space:nowrap">' + mesLbl(l.ult) + '</td></tr>';
    });
    html += '</tbody></table>' + (ls.length > 50 ? '<div class="cc-s" style="margin-top:6px">Mostrando 50 de ' + ls.length + '. O Excel traz todas.</div>' : '') + '</div>';
    // oportunidades
    var op = opTodas.slice(0, 30);
    html += '<div class="sec" style="margin-top:18px"><div><div class="sec-t">AGÊNCIAS PARADAS HÁ MAIS DE 6 MESES</div><div class="sec-s">Já compraram Trade no 3P (jan/25 em diante) e não compram desde ' + mesLbl(op.length ? op.reduce(function (m, x) { return x.ultimo > m ? x.ultimo : m; }, '2000-01') : '2026-05') + ' ou antes</div></div><span class="badge">' + opTodas.length + ' agências</span></div>';
    html += '<div class="cc" style="overflow-x:auto"><table class="cli-tbl"><thead><tr><th>Agência</th><th>Última compra</th><th style="text-align:right">Bilhetes no histórico</th><th style="text-align:right">Meses com compra</th></tr></thead><tbody>' +
      op.map(function (x) { return '<tr><td><strong' + tipAg(x.n, 'Histórico desde jan/25 · Três Pescadores', dicComps(x.gr)) + '>' + esc(x.n) + '</strong></td><td>' + mesLbl(x.ultimo) + '</td><td style="text-align:right">' + nf(x.total) + '</td><td style="text-align:right">' + x.mesesAtivos + '</td></tr>'; }).join('') +
      '</tbody></table>' + (opTodas.length > 30 ? '<div class="cc-s" style="margin-top:6px">Mostrando 30 de ' + opTodas.length + ' (ordenadas pelo histórico).</div>' : '') + '</div>';
    // observações
    var dif = Object.keys(D3.cobertura || {}).filter(function (m) { return D3.cobertura[m].dif; }).sort();
    html += nota3p(P, true);
    html += aviso('ℹ️ <strong>Como ler:</strong> o ranking do 3P é pulverizado. Só poucas agências compram todo mês; o resto são grupos, paróquias, associações, escolas e pessoas físicas que aparecem em 1 a 3 meses. ' +
      'O Trade do 3P é pago por adiantamento e lançado no dia da visita. A agência é o nome do bruto (o código varia de formato); as variações de grafia foram unificadas e os acentos quebrados do bruto foram reparados na tela.');
    if (dif.length) html += aviso('⚠️ <strong>Jul a out/26 (tratado da Bia x bruto):</strong> o total do Trade nessas telas de Visão geral vem do tratado da Bia/Niko, e a lista de agências vem sempre do bruto. Diferença da soma das agências contra o Trade da Visão geral: ' +
      dif.map(function (m) { var c = D3.cobertura[m]; return mesLbl(m) + ' ' + sinal(c.dif, nf) + ' (' + nf(c.soma) + ' x ' + nf(c.b2b) + ')'; }).join(', ') + '.');
    box.innerHTML = html;
    // gráfico
    var top8 = ativas.slice(0, 8), lbl = P.fech.map(mesLbl);
    grafico('tv2-c-3p-cli', { type: 'line', data: { labels: lbl, datasets: top8.map(function (l, i) {
      return { label: l.n.length > 28 ? l.n.slice(0, 27) + '…' : l.n, data: P.fech.map(function (m) { return l.v[m] || 0; }), borderColor: PAL3P[i], backgroundColor: PAL3P[i], borderWidth: 2, tension: .25, pointRadius: 2 };
    }) }, options: { scales: eixos(), plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10.5 }, color: grade().txt } } } } });
    var t;
    el('tv2-tres-busca').oninput = function () { clearTimeout(t); var v = this.value; t = setTimeout(function () { tresCli.busca = v; renderTres(); var b = el('tv2-tres-busca'); if (b) { b.focus(); b.setSelectionRange(v.length, v.length); } }, 300); };
    el('tv2-tres-cli-xls').onclick = function () {
      if (typeof XLSX === 'undefined') return;
      var rows = [['Agência', lblP, 'Participação %', 'Comparável ano anterior', 'Comparável atual', 'Δ %', 'Meses ativos', 'Última compra']];
      ls.forEach(function (l) { rows.push([l.n, l.va, totA ? Math.round(l.va / totA * 1000) / 10 : '', P.baseOk ? l.vbp : '', P.baseOk ? l.vap : '', P.baseOk && l.vbp ? Math.round((l.vap / l.vbp - 1) * 1000) / 10 : P.baseOk && l.vap ? 'novo' : '', l.ativos, mesLbl(l.ult)]); });
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Agências 3P');
      XLSX.writeFile(wb, 'tres_pescadores_agencias_' + lblP.replace(/[\/ ]/g, '') + '.xlsx');
    };
  }

  // ================================================================ 3P > RECEITA
  function renderTresRec(box, D3, T, m0) {
    var M = T.meses, R = D3.receita, P = t3pPeriodo(T);
    var X = R[m0], A = R[mesAnoAnt(m0)], Pr = R[mesAnt(m0)];
    var bad = function (m) { return !m || !R[m] || (M[m] && (M[m].b2bIncompleto || M[m].parcial)); }; // arquivo incompleto ou parcial: sem comparação
    function cmpR(campo, f) {
      var sA = !bad(mesAnoAnt(m0)) && !bad(m0) ? 'vs ' + mesLbl(mesAnoAnt(m0)) + ' (' + f(A[campo]) + '): ' + pill(varPct(X[campo], A[campo])) : 'vs ' + mesLbl(mesAnoAnt(m0)) + ': base incompleta ou sem dado';
      var sP = !bad(mesAnt(m0)) && !bad(m0) ? 'vs ' + mesLbl(mesAnt(m0)) + ' (' + f(Pr[campo]) + '): ' + pill(varPct(X[campo], Pr[campo])) : 'vs ' + mesLbl(mesAnt(m0)) + ': base incompleta ou sem dado';
      return sA + '<br>' + sP;
    }
    var anoF = Number(m0.slice(0, 4)), mesF = Number(m0.slice(5, 7)), ac = { a: 0, t: 0, ap: 0, tp: 0, abp: 0, tbp: 0, inc: false }, msAc = [];
    for (var i = 0; i < mesF; i++) { var k1 = ym(anoF, i); if (R[k1]) { msAc.push(k1); ac.a += R[k1].acesso; ac.t += R[k1].trade; if (M[k1].b2bIncompleto) ac.inc = true; } }
    var parAc = anoF === 2026 ? t3pPares(M, msAc).filter(function (x) { return R[x[0]] && R[x[1]]; }) : [];
    parAc.forEach(function (x) { ac.ap += R[x[0]].acesso; ac.tp += R[x[0]].trade; ac.abp += R[x[1]].acesso; ac.tbp += R[x[1]].trade; });
    var lblAc = 'Jan-' + MES[mesF - 1] + '/' + String(anoF).slice(2), lblAc0 = 'Jan-' + MES[mesF - 1] + '/' + String(anoF - 1).slice(2);
    function cmpAcR(atual, base) { return parAc.length ? parAc.length + ' meses comparáveis: ' + moeda(atual) + ' x ' + moeda(base) + ' do ano anterior ' + pill(varPct(atual, base)) : 'sem meses comparáveis com o ano anterior'; }
    var html = '<div class="sec" style="margin-top:6px"><div><div class="sec-t">RECEITA · ' + mesLbl(m0).toUpperCase() + ' · TRÊS PESCADORES</div><div class="sec-s">Receita de acesso (Entrada Avulsa + Visitantes) do bruto, em R$. Balsa e alimentos ficam fora, como na visitação</div></div><span class="badge">Aparecida</span></div>';
    html += '<div class="cli-kpis-ag">' + kpi('Receita de acesso (parque)', moeda(X.acesso), cmpR('acesso', moeda)) + kpi('Receita Trade', moeda(X.trade), cmpR('trade', moeda), null, COR_3P.b2b) +
      kpi('Ticket médio Trade', moeda2(X.tq ? X.trade / X.tq : null), X.tq ? nf(X.tq) + ' bilhetes Trade no mês' : 'sem Trade no mês') +
      kpi('Trade na receita do parque', pf(X.acesso ? X.trade / X.acesso : null), 'ticket médio do parque: ' + moeda2(M[m0] && M[m0].total ? X.acesso / M[m0].total : null)) + '</div>';
    html += '<div class="sec" style="margin-top:18px"><div><div class="sec-t">ACUMULADO ' + lblAc.toUpperCase() + '</div><div class="sec-s">Soma dos meses de janeiro até ' + mesLbl(m0) + ' contra o mesmo período do ano anterior</div></div></div>';
    html += '<div class="cli-kpis-ag">' + kpi('Receita de acesso (parque)', moeda(ac.a) + (ac.inc ? '*' : ''), cmpAcR(ac.ap, ac.abp)) +
      kpi('Receita Trade', moeda(ac.t) + (ac.inc ? '*' : ''), cmpAcR(ac.tp, ac.tbp), null, COR_3P.b2b) + '</div>';
    html += '<div class="row2"><div class="cc"><div class="cc-h"><div class="cc-t">Receita Trade por mês</div><div class="cc-s">R$ de acesso dos bilhetes Trade · linha = ticket médio</div></div><div style="height:280px"><canvas id="tv2-c-3p-rec"></canvas></div></div>' +
      '<div class="cc"><div class="cc-h"><div class="cc-t">Receita de acesso do parque por mês</div><div class="cc-s">Total e parte do Trade</div></div><div style="height:280px"><canvas id="tv2-c-3p-rec2"></canvas></div></div></div>';
    html += '<div class="cc" style="margin:14px 0;overflow-x:auto"><div class="cc-h"><div class="cc-t">Detalhe mensal</div></div><table class="cli-tbl"><thead><tr><th>Mês</th><th style="text-align:right">Receita parque</th><th style="text-align:right">Receita Trade</th>' +
      '<th style="text-align:right">% Trade</th><th style="text-align:right">Bilhetes Trade</th><th style="text-align:right">Ticket médio Trade</th><th style="text-align:right">Balsa (fora do acesso)</th></tr></thead><tbody>' +
      P.ms.slice().reverse().filter(function (m) { return R[m]; }).map(function (m) {
        var r = R[m], fl = M[m].parcial ? ' <span class="cli-pill zero">parcial</span>' : '', as = M[m].b2bIncompleto ? '*' : '';
        return '<tr><td><strong>' + mesLbl(m) + '</strong>' + fl + '</td><td style="text-align:right">' + moeda(r.acesso) + as + '</td><td style="text-align:right"><strong>' + moeda(r.trade) + '</strong>' + as + '</td><td style="text-align:right">' + pf(r.acesso ? r.trade / r.acesso : null) + '</td>' +
          '<td style="text-align:right">' + nf(r.tq) + as + '</td><td style="text-align:right">' + moeda2(r.tq ? r.trade / r.tq : null) + '</td><td style="text-align:right;color:var(--muted)">' + moeda(r.balsa) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    html += nota3p(P);
    html += aviso('ℹ️ <strong>Como ler:</strong> o acumulado compara só os meses em que os dois anos têm arquivo completo (o total mostrado soma todos, e * indica piso). A receita vem do valor realizado de cada bilhete de acesso no bruto do parque, e a visitação é a da planilha. Meses marcados com * têm o arquivo do bruto incompleto, então a receita é piso e não entra nas comparações. ' +
      'O Trade do 3P tem ticket baixo (de R$ 14 a R$ 19) e a receita do parque inclui todos os canais, inclusive o Cross.');
    box.innerHTML = html;
    var ms = P.ms.filter(function (m) { return R[m]; }), lbl = ms.map(mesLbl), par = ms.map(function (m) { return !!M[m].parcial || !!M[m].b2bIncompleto; });
    grafico('tv2-c-3p-rec', { type: 'bar', data: { labels: lbl, datasets: [
      { type: 'line', label: 'Ticket médio Trade (R$)', data: ms.map(function (m) { return R[m].tq ? +(R[m].trade / R[m].tq).toFixed(2) : null; }), borderColor: tinta(), backgroundColor: tinta(), yAxisID: 'y2', borderWidth: 2, tension: .25, pointRadius: 2.5, order: 0 },
      { label: 'Receita Trade (R$)', data: ms.map(function (m) { return R[m].trade; }), backgroundColor: ms.map(function (m, i) { return par[i] ? 'rgba(31,122,140,.45)' : COR_3P.b2b; }), order: 1 }] },
      options: { scales: eixos({ y2: { position: 'right', beginAtZero: true, grid: { display: false }, ticks: { color: grade().txt, font: { size: 10 }, callback: function (v) { return 'R$ ' + v; } } } }),
        plugins: { tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + (c.dataset.yAxisID === 'y2' ? moeda2(c.raw) : moeda(c.raw)); } } } } } });
    grafico('tv2-c-3p-rec2', { type: 'bar', data: { labels: lbl, datasets: [
      { label: 'Demais canais (B2C)', data: ms.map(function (m) { return Math.round(R[m].acesso - R[m].trade); }), backgroundColor: ms.map(function (m, i) { return par[i] ? 'rgba(232,168,32,.45)' : COR_3P.b2c; }), stack: 's' },
      { label: 'Trade', data: ms.map(function (m) { return Math.round(R[m].trade); }), backgroundColor: ms.map(function (m, i) { return par[i] ? 'rgba(31,122,140,.45)' : COR_3P.b2b; }), stack: 's' }] },
      options: { scales: eixos({ x: { stacked: true, grid: { display: false }, ticks: { color: grade().txt, font: { size: 10 } } }, y: { stacked: true, beginAtZero: true, grid: { color: grade().grid }, ticks: { color: grade().txt, font: { size: 10 }, callback: function (v) { return 'R$ ' + nf(v / 1000) + ' mil'; } } } }),
        plugins: { tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + moeda(c.raw); } } } } } });
  }

  // ================================================================ 3P > BALSA E ACESSORIOS (02/12/2026, pedido do Paulo)
  // trade_3p_balsa.json (CARD Robo\trade_3p_balsa.py): receita da BALSA e dos outros acessorios do bruto do 3P (base do Flux), por mes.
  // O bruto so traz a linha BALSA a partir de jun/26 (2025 e jan-mai/26 nao tem), entao nao ha comparacao com o ano anterior.
  DADOS.t3b = null;
  getJSON('trade_3p_balsa.json', false).then(function (j) { DADOS.t3b = j; if (window.__tv2Pagina === 'tres' && tresEstado.sub === 'balsa') renderTres(); });
  function b3Outros(x) { var o = x && x.outros || {}; return Object.keys(o).reduce(function (s, k) { return s + o[k][1]; }, 0); }
  function renderTresBalsa(box, T, M, fechados, m0) {
    var B = DADOS.t3b;
    if (!B) { box.innerHTML = '<div class="cc" style="text-align:center;color:var(--muted);font-size:12px">Carregando a receita da balsa…</div>'; return; }
    var BM = B.meses, ok = function (m) { return BM[m] && BM[m].balsa && BM[m].balsa.rs > 0 && M[m] && !M[m].parcial; };
    var ms = Object.keys(BM).filter(ok).sort();
    if (!ms.length) { box.innerHTML = aviso('Ainda não há mês fechado com receita de balsa no bruto do 3P.'); return; }
    if (!ok(m0)) m0 = ms[ms.length - 1];
    var X = BM[m0], pm = ok(mesAnt(m0)) ? BM[mesAnt(m0)] : null, bal = X.balsa, outros = b3Outros(X), tot = bal.rs + outros;
    var cmpP = pm ? 'vs ' + mesLbl(mesAnt(m0)) + ' (' + moeda(pm.balsa.rs) + '): ' + pill(varPct(bal.rs, pm.balsa.rs)) : 'sem mês anterior com balsa para comparar';
    var html = '<div class="sec" style="margin-top:6px"><div><div class="sec-t">BALSA E ACESSÓRIOS · ' + mesLbl(m0).toUpperCase() + ' · TRÊS PESCADORES</div>' +
      '<div class="sec-s">Receita realizada da balsa e dos outros acessórios (bruto do 3P, base do Flux), por dia de utilização. O bruto só traz a balsa a partir de jun/26: não há comparação com 2025.</div></div><span class="badge">Aparecida</span></div>';
    html += '<div class="cli-kpis-ag">' + kpi('Receita da balsa', moeda(bal.rs), cmpP, null, COR_3P.b2c) +
      kpi('Bilhetes com balsa', nf(bal.q), pf(X.acesso.q ? bal.q / X.acesso.q : null) + ' dos ' + nf(X.acesso.q) + ' visitantes de acesso') +
      kpi('Receita por bilhete com balsa', bal.q ? moeda2(bal.rs / bal.q) : '-', 'receita da balsa ÷ bilhetes com balsa') +
      kpi('Balsa na receita do parque', pf(bal.rs + X.acesso.rs ? bal.rs / (bal.rs + X.acesso.rs) : null), 'acesso ' + moeda(X.acesso.rs) + ' + balsa ' + moeda(bal.rs)) +
      kpi('Total de acessórios', moeda(tot), outros ? 'balsa + churros e pipoca (' + moeda(outros) + ')' : 'só balsa: sem churros e pipoca no bruto deste mês') + '</div>';
    var ac = ms.filter(function (m) { return m <= m0; }), aB = 0, aO = 0, aA = 0;
    ac.forEach(function (m) { aB += BM[m].balsa.rs; aO += b3Outros(BM[m]); aA += BM[m].acesso.rs; });
    html += '<div class="sec" style="margin-top:18px"><div><div class="sec-t">ACUMULADO ' + mesLbl(ac[0]).toUpperCase() + ' A ' + mesLbl(m0).toUpperCase() + '</div><div class="sec-s">Meses fechados com receita de balsa no bruto</div></div></div>';
    html += '<div class="cli-kpis-ag">' + kpi('Receita da balsa', moeda(aB), ac.length + ' meses') + kpi('Churros e pipoca', moeda(aO), 'registrados só de jun a set/26') + kpi('Total de acessórios', moeda(aB + aO), 'balsa + churros e pipoca') +
      kpi('Balsa na receita do parque', pf(aB + aA ? aB / (aB + aA) : null), 'acesso ' + moeda(aA)) + '</div>';
    html += '<div class="row2"><div class="cc"><div class="cc-h"><div class="cc-t">Receita de acessórios por mês</div><div class="cc-s">R$ · balsa, churros e pipoca</div></div><div style="height:280px"><canvas id="tv2-c-3pb-1"></canvas></div></div>' +
      '<div class="cc"><div class="cc-h"><div class="cc-t">Balsa por dia · ' + mesLbl(m0) + '</div><div class="cc-s">R$ por dia de utilização</div></div><div style="height:280px"><canvas id="tv2-c-3pb-2"></canvas></div></div></div>';
    var prod = Object.keys(bal.produtos).map(function (k) { return [k, bal.produtos[k][0], bal.produtos[k][1]]; }).sort(function (a, b) { return b[2] - a[2]; });
    var can = Object.keys(bal.canal).map(function (k) { return [k, bal.canal[k][0], bal.canal[k][1]]; }).sort(function (a, b) { return b[2] - a[2]; });
    html += '<div class="row2" style="margin-top:14px"><div class="cc" style="overflow-x:auto"><div class="cc-h"><div class="cc-t">Balsa por bilhete · ' + mesLbl(m0) + '</div><div class="cc-s">Bilhete de acesso que traz a balsa</div></div><table class="cli-tbl"><thead><tr><th>Bilhete</th><th style="text-align:right">Receita da balsa</th><th style="text-align:right">%</th></tr></thead><tbody>' +
      prod.map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td style="text-align:right">' + moeda(x[2]) + '</td><td style="text-align:right">' + pf(bal.rs ? x[2] / bal.rs : null) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="cc" style="overflow-x:auto"><div class="cc-h"><div class="cc-t">Balsa por canal · ' + mesLbl(m0) + '</div><div class="cc-s">Trade = agência ou Portal de Agentes · Cross = vendas por Tick</div></div><table class="cli-tbl"><thead><tr><th>Canal</th><th style="text-align:right">Receita da balsa</th><th style="text-align:right">%</th></tr></thead><tbody>' +
      can.map(function (x) { return '<tr><td>' + esc(x[0].charAt(0) + x[0].slice(1).toLowerCase()) + '</td><td style="text-align:right">' + moeda(x[2]) + '</td><td style="text-align:right">' + pf(bal.rs ? x[2] / bal.rs : null) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
    var linhas = ms.slice().reverse().map(function (m) {
      var x = BM[m], b = x.balsa, ant = ok(mesAnt(m)) ? BM[mesAnt(m)] : null, tr = b.canal.TRADE ? b.canal.TRADE[1] : 0, ch = x.outros.CHURROS ? x.outros.CHURROS[1] : 0, pi = x.outros.PIPOCA ? x.outros.PIPOCA[1] : 0;
      return { m: m, rs: b.rs, d: ant ? varPct(b.rs, ant.balsa.rs) : null, q: b.q, pv: x.acesso.q ? b.q / x.acesso.q : null, tk: b.q ? b.rs / b.q : null, sh: b.rs + x.acesso.rs ? b.rs / (b.rs + x.acesso.rs) : null, tr: tr, ch: ch, pi: pi, tot: b.rs + b3Outros(x) };
    });
    html += '<div class="cc" style="margin:14px 0;overflow-x:auto"><div class="cc-h" style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><div class="cc-t">Detalhe mensal</div><div class="cc-s">Meses fechados com receita de balsa no bruto</div></div>' +
      '<button class="cli-seg-btn" style="background:var(--navy);color:#fff;border-color:var(--navy)" id="tv2-3pb-xls">⬇️ Excel</button></div><table class="cli-tbl"><thead><tr><th>Mês</th><th style="text-align:right">Receita da balsa</th><th style="text-align:right">vs mês anterior</th><th style="text-align:right">Bilhetes com balsa</th>' +
      '<th style="text-align:right">% dos visitantes</th><th style="text-align:right">Receita por bilhete</th><th style="text-align:right">Balsa na receita do parque</th><th style="text-align:right">Balsa via Trade</th><th style="text-align:right">Churros</th><th style="text-align:right">Pipoca</th><th style="text-align:right">Total acessórios</th></tr></thead><tbody>' +
      linhas.map(function (l) { return '<tr><td><strong>' + mesLbl(l.m) + '</strong></td><td style="text-align:right"><strong>' + moeda(l.rs) + '</strong></td><td style="text-align:right">' + (l.d == null ? '-' : pill(l.d)) + '</td><td style="text-align:right">' + nf(l.q) + '</td><td style="text-align:right">' + pf(l.pv) + '</td><td style="text-align:right">' + moeda2(l.tk) + '</td><td style="text-align:right">' + pf(l.sh) + '</td><td style="text-align:right">' + moeda(l.tr) + '</td><td style="text-align:right">' + (l.ch ? moeda(l.ch) : '-') + '</td><td style="text-align:right">' + (l.pi ? moeda(l.pi) : '-') + '</td><td style="text-align:right"><strong>' + moeda(l.tot) + '</strong></td></tr>'; }).join('') + '</tbody></table></div>';
    html += aviso('ℹ️ <strong>Como ler:</strong> a receita é o valor realizado do bruto do 3P (base do Flux), por dia de utilização. <strong>Bilhetes com balsa</strong> = bilhetes de acesso cujo nome traz Balsa (a linha BALSA do Flux vem sem quantidade). O bruto só traz a balsa a partir de jun/26 e churros e pipoca só de jun a set/26, por isso não há comparação com 2025 nem acumulado do ano inteiro. ' +
      'O mês em andamento fica de fora até fechar. Fonte: bruto do 3P no Drive, lido em ' + dataBR(B.geradoEm) + '.');
    box.innerHTML = html;
    var lbl = ms.map(mesLbl);
    grafico('tv2-c-3pb-1', { type: 'bar', data: { labels: lbl, datasets: [
      { label: 'Balsa', data: ms.map(function (m) { return Math.round(BM[m].balsa.rs); }), backgroundColor: COR_3P.b2b, stack: 's' },
      { label: 'Churros', data: ms.map(function (m) { var v = BM[m].outros.CHURROS; return v ? Math.round(v[1]) : 0; }), backgroundColor: '#E8A820', stack: 's' },
      { label: 'Pipoca', data: ms.map(function (m) { var v = BM[m].outros.PIPOCA; return v ? Math.round(v[1]) : 0; }), backgroundColor: '#C0392B', stack: 's' }] },
      options: { scales: eixos({ x: { stacked: true, grid: { display: false }, ticks: { color: grade().txt, font: { size: 10 } } }, y: { stacked: true, beginAtZero: true, grid: { color: grade().grid }, ticks: { color: grade().txt, font: { size: 10 }, callback: function (v) { return 'R$ ' + nf(v / 1000) + ' mil'; } } } }),
        plugins: { tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + moeda(c.raw); } } } } } });
    var dk = Object.keys(bal.dias).sort();
    grafico('tv2-c-3pb-2', { type: 'bar', data: { labels: dk.map(function (d) { return d.slice(8); }), datasets: [{ label: 'Receita da balsa', data: dk.map(function (d) { return Math.round(bal.dias[d][1]); }), backgroundColor: COR_3P.b2b, borderRadius: 3 }] },
      options: { scales: eixos(), plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return moeda(c.raw) + ' · ' + nf(bal.dias[dk[c.dataIndex]][0]) + ' linhas de balsa'; } } } } } });
    el('tv2-3pb-xls').onclick = function () {
      if (typeof XLSX === 'undefined') return;
      var rows = [['Mês', 'Receita da balsa (R$)', 'Δ vs mês anterior (%)', 'Bilhetes com balsa', '% dos visitantes de acesso', 'Receita por bilhete (R$)', 'Balsa na receita do parque (%)', 'Balsa via Trade (R$)', 'Churros (R$)', 'Pipoca (R$)', 'Total de acessórios (R$)']];
      linhas.slice().reverse().forEach(function (l) { rows.push([mesLbl(l.m), Math.round(l.rs * 100) / 100, l.d == null ? '' : Math.round(l.d * 1000) / 10, l.q, l.pv == null ? '' : Math.round(l.pv * 1000) / 10, l.tk == null ? '' : Math.round(l.tk * 100) / 100, l.sh == null ? '' : Math.round(l.sh * 1000) / 10, Math.round(l.tr * 100) / 100, l.ch, l.pi, Math.round(l.tot * 100) / 100]); });
      var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Balsa e acessórios'); XLSX.writeFile(wb, 'tres_pescadores_balsa_acessorios.xlsx');
    };
  }

  // ================================================================ 3P > ESCOLAR E PRODUTOS
  function renderTresEsc(box, D3, T) {
    var M = T.meses, P = t3pPeriodo(T), E = D3.escolar, ms = P.fech.filter(function (m) { return E.meses[m]; });
    var tot = function (c) { return ms.reduce(function (s, m) { return s + (E.meses[m][c] || 0); }, 0); };
    var html = '<div class="sec" style="margin-top:6px"><div><div class="sec-t">ESCOLAR · TRÊS PESCADORES</div><div class="sec-s">O 3P não tem a categoria ESCOLAR do AquaRio. Três leituras possíveis, mostradas lado a lado</div></div><span class="badge">com ressalva</span></div>';
    html += '<div class="cli-kpis-ag">' + kpi('Bilhete "Trade Escolar"', nf(tot('bil')), 'vendido na bilheteria, não no canal Trade (ago/26 em diante)') +
      kpi('Estudante, professor ou monitor no Trade', nf(tot('est')), 'categoria do bilhete, canal Trade') +
      kpi('Agências com nome de escola (Trade)', nf(tot('ag')), moeda(ms.reduce(function (s, m) { return s + (E.meses[m].agRS || 0); }, 0)) + ' em receita · pelo nome da agência (estimativa)') + '</div>';
    html += '<div class="cc" style="margin:14px 0;overflow-x:auto"><div class="cc-h"><div class="cc-t">Escolar por mês</div><div class="cc-s">Mostra só os meses do período com algum registro</div></div><table class="cli-tbl"><thead><tr><th>Mês</th><th style="text-align:right">Bilhete Trade Escolar</th>' +
      '<th style="text-align:right">Estudante/professor no Trade</th><th style="text-align:right">Agências de escola (bilhetes)</th><th style="text-align:right">Agências de escola (R$)</th></tr></thead><tbody>' +
      (function () {
        var linhas = ms.slice().reverse().filter(function (m) { var x = E.meses[m]; return x.bil || x.est || x.ag; });
        return linhas.length ? linhas.map(function (m) { var x = E.meses[m]; return '<tr><td><strong>' + mesLbl(m) + '</strong></td><td style="text-align:right">' + nf(x.bil) + '</td><td style="text-align:right">' + nf(x.est) + '</td><td style="text-align:right">' + nf(x.ag) + '</td><td style="text-align:right">' + moeda(x.agRS) + '</td></tr>'; }).join('')
          : '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:18px">Nenhum registro escolar no período escolhido.</td></tr>';
      })() + '</tbody></table></div>';
    var escM = {};
    Object.keys(E.agencias || {}).forEach(function (n0) {
      var n = rep3p(n0), k = chave(n), y = escM[k];
      if (!y) escM[k] = { n: n, q: E.agencias[n0], mx: E.agencias[n0], gr: {} };
      escM[k].gr[n] = (escM[k].gr[n] || 0) + E.agencias[n0];
      if (y) { y.q += E.agencias[n0]; if (E.agencias[n0] > y.mx) { y.mx = E.agencias[n0]; y.n = n; } }
    });
    var escolas = Object.keys(escM).sort(function (a, b) { return escM[b].q - escM[a].q; });
    if (escolas.length) html += '<div class="cc" style="margin-bottom:14px;overflow-x:auto"><div class="cc-h"><div class="cc-t">Agências com nome de escola, colégio ou estudos do meio</div><div class="cc-s">Bilhetes Trade em todo o histórico (jan/25 em diante) · critério pelo nome da agência</div></div><table class="cli-tbl"><thead><tr><th>Agência</th><th style="text-align:right">Bilhetes</th></tr></thead><tbody>' +
      escolas.map(function (k) { return '<tr><td><strong' + tipAg(escM[k].n, 'Histórico desde jan/25 · Três Pescadores', dicComps(escM[k].gr)) + '>' + esc(escM[k].n) + '</strong></td><td style="text-align:right">' + nf(escM[k].q) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    // produtos
    var pm = {};
    ms.forEach(function (m) { var d = D3.produtos[m] || {}; Object.keys(d).forEach(function (k) { pm[rep3p(k)] = (pm[rep3p(k)] || 0) + d[k]; }); });
    var ordP = Object.keys(pm).sort(function (a, b) { return pm[b] - pm[a]; });
    var cat = {}; ms.forEach(function (m) { var d = D3.categorias[m] || {}; Object.keys(d).forEach(function (k) { cat[rep3p(k)] = (cat[rep3p(k)] || 0) + d[k]; }); });
    var totP = ordP.reduce(function (s, k) { return s + pm[k]; }, 0);
    html += '<div class="sec" style="margin-top:18px"><div><div class="sec-t">PRODUTOS DO TRADE</div><div class="sec-s">Bilhetes Trade de acesso por produto e por categoria, no período escolhido</div></div></div>';
    html += '<div class="cc" style="margin-bottom:14px"><div class="cc-h"><div class="cc-t">Produtos por mês</div><div class="cc-s">Bilhetes Trade por produto vendido</div></div><div style="height:280px"><canvas id="tv2-c-3p-prod"></canvas></div></div>';
    html += '<div class="row2"><div class="cc" style="overflow-x:auto"><div class="cc-h"><div class="cc-t">Produto</div></div><table class="cli-tbl"><thead><tr><th>Produto</th><th style="text-align:right">Bilhetes</th><th style="text-align:right">%</th></tr></thead><tbody>' +
      ordP.map(function (k) { return '<tr><td>' + esc(k) + '</td><td style="text-align:right">' + nf(pm[k]) + '</td><td style="text-align:right">' + pf(totP ? pm[k] / totP : null) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="cc" style="overflow-x:auto"><div class="cc-h"><div class="cc-t">Categoria do bilhete</div></div><table class="cli-tbl"><thead><tr><th>Categoria</th><th style="text-align:right">Bilhetes</th></tr></thead><tbody>' +
      Object.keys(cat).sort(function (a, b) { return cat[b] - cat[a]; }).map(function (k) { return '<tr><td>' + esc(k) + '</td><td style="text-align:right">' + nf(cat[k]) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
    var fp = D3.formaPagto || {}, totF = Object.keys(fp).reduce(function (s, k) { return s + fp[k]; }, 0);
    html += '<div class="cc" style="margin:14px 0;overflow-x:auto"><div class="cc-h"><div class="cc-t">Forma de pagamento do Trade</div><div class="cc-s">Todo o histórico (jan/25 em diante). Adiantamento = a agência paga antes e o bilhete é lançado no dia</div></div><table class="cli-tbl"><thead><tr><th>Forma</th><th style="text-align:right">Bilhetes</th><th style="text-align:right">%</th></tr></thead><tbody>' +
      Object.keys(fp).sort(function (a, b) { return fp[b] - fp[a]; }).map(function (k) { return '<tr><td>' + esc(rep3p(k) || 'não informada') + '</td><td style="text-align:right">' + nf(fp[k]) + '</td><td style="text-align:right">' + pf(totF ? fp[k] / totF : null) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    html += nota3p(P);
    html += aviso('⚠️ <strong>Escolar no 3P tem ressalva:</strong> não existe categoria ESCOLAR como no AquaRio. O bilhete "Passeio no Parque + Balsa - Trade Escolar" existe só em ago/26 e out/26 e foi vendido na bilheteria (nenhum no canal Trade). ' +
      'A leitura por categoria (estudante, professor, monitor) e a por nome da agência (escola, colégio, instituição, estudos do meio) são aproximações. Quando houver uma definição oficial de escolar para o parque, é só trocar a regra.');
    box.innerHTML = html;
    var top = ordP.slice(0, 6), outros = ordP.slice(6), lbl = ms.map(mesLbl);
    var ds = top.map(function (k, i) {
      return { label: k, data: ms.map(function (m) { var d = D3.produtos[m] || {}, s = 0; Object.keys(d).forEach(function (x) { if (rep3p(x) === k) s += d[x]; }); return s; }), backgroundColor: PAL3P[i], stack: 's' };
    });
    if (outros.length) ds.push({ label: 'Outros', data: ms.map(function (m) { var d = D3.produtos[m] || {}, s = 0; Object.keys(d).forEach(function (x) { if (outros.indexOf(rep3p(x)) >= 0) s += d[x]; }); return s; }), backgroundColor: '#B8C4CC', stack: 's' });
    grafico('tv2-c-3p-prod', { type: 'bar', data: { labels: lbl, datasets: ds }, options: { scales: eixos({ x: { stacked: true, grid: { display: false }, ticks: { color: grade().txt, font: { size: 10 } } }, y: { stacked: true, beginAtZero: true, grid: { color: grade().grid }, ticks: { color: grade().txt, font: { size: 10 }, callback: function (v) { return nf(v); } } } }), plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10.5 }, color: grade().txt } } } } });
  }

  // ================================================================ 3P > DIAS E ORIGEM
  function renderTresDia(box, D3, T) {
    var M = T.meses, P = t3pPeriodo(T), ms = P.fech.filter(function (m) { return D3.tipoDia[m]; });
    var G = { du: { n: 0, tot: 0, tr: 0 }, fds: { n: 0, tot: 0, tr: 0 }, fer: { n: 0, tot: 0, tr: 0 } };
    ms.forEach(function (m) { Object.keys(G).forEach(function (t) { var x = (D3.tipoDia[m] || {})[t]; if (x) { G[t].n += x.dias; G[t].tot += x.total; G[t].tr += x.trade; } }); });
    var NOM = { du: 'Dia útil', fds: 'Fim de semana', fer: 'Feriado prolongado' }, totG = G.du.tot + G.fds.tot + G.fer.tot, mdDu = G.du.n ? G.du.tot / G.du.n : null;
    var html = '<div class="sec" style="margin-top:6px"><div><div class="sec-t">DIA ÚTIL X FIM DE SEMANA X FERIADO · TRÊS PESCADORES</div><div class="sec-s">Média diária (cada grupo tem um número de dias diferente). Calendário de Aparecida e SP: feriados nacionais, São Benedito, aniversário de Aparecida e 9 de julho. Acesso do bruto, meses fechados</div></div></div>';
    html += '<div class="cc" style="margin-bottom:14px;overflow-x:auto"><table class="cli-tbl"><thead><tr><th>Tipo de dia</th><th style="text-align:right">Dias</th><th style="text-align:right">Média diária total</th><th style="text-align:right">Média diária Trade</th><th style="text-align:right">Share Trade</th>' +
      '<th style="text-align:right">Volume total</th><th style="text-align:right">% do volume</th><th style="text-align:right">Índice vs dia útil</th></tr></thead><tbody>' +
      ['du', 'fds', 'fer'].map(function (t) {
        var g = G[t], md = g.n ? g.tot / g.n : null;
        return '<tr><td><strong>' + NOM[t] + '</strong></td><td style="text-align:right">' + g.n + '</td><td style="text-align:right"><strong>' + nf(md) + '</strong></td><td style="text-align:right">' + (g.n ? (g.tr / g.n).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '-') + '</td><td style="text-align:right">' + pf(g.tot ? g.tr / g.tot : null) + '</td>' +
          '<td style="text-align:right">' + nf(g.tot) + '</td><td style="text-align:right">' + pf(totG ? g.tot / totG : null) + '</td><td style="text-align:right">' + (md && mdDu ? (md / mdDu).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + 'x' : '-') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    // origem
    var uf = topDic(somaDic(D3.origem, 'uf', ms), 10), ufT = topDic(somaDic(D3.origem, 'ufTrade', ms), 10), pais = somaDic(D3.origem, 'pais', ms);
    var ufAll = somaDic(D3.origem, 'uf', ms), ufTAll = somaDic(D3.origem, 'ufTrade', ms);
    var totUfA = Object.keys(ufAll).reduce(function (s, k) { return s + ufAll[k]; }, 0), totUfT = Object.keys(ufTAll).reduce(function (s, k) { return s + ufTAll[k]; }, 0);
    var totPais = Object.keys(pais).reduce(function (s, k) { return s + pais[k]; }, 0), br = pais['BRASIL'] || 0;
    var estr = topDic(pais, 8, /^(BRASIL|\(vazio\))$|afeganist|alb[aâ]nia|[aá]frica do sul/i);
    var msMun = ms.filter(function (m) { return (D3.origem[m] || {}).cobMun > 0; }), mun = somaDic(D3.origem, 'mun', msMun), vazio = mun['(vazio)'] || 0, totMun = Object.keys(mun).reduce(function (s, k) { return s + mun[k]; }, 0);
    var lin = function (lista, tot) { return lista.map(function (x) { return '<tr><td>' + esc(rep3p(x[0]).replace('(vazio)', 'sem informação')) + '</td><td style="text-align:right">' + nf(x[1]) + '</td><td style="text-align:right">' + pf(tot ? x[1] / tot : null) + '</td></tr>'; }).join(''); };
    var tab = function (tit, sub, corpo) { return '<div class="cc" style="overflow-x:auto"><div class="cc-h"><div class="cc-t">' + tit + '</div><div class="cc-s">' + sub + '</div></div><table class="cli-tbl"><thead><tr><th></th><th style="text-align:right">Bilhetes</th><th style="text-align:right">%</th></tr></thead><tbody>' + corpo + '</tbody></table></div>'; };
    html += '<div class="sec" style="margin-top:18px"><div><div class="sec-t">ORIGEM DOS VISITANTES · TRÊS PESCADORES</div><div class="sec-s">UF, país e município do bilhete no bruto, no período escolhido</div></div></div>';
    html += '<div class="row2">' + tab('Estado (UF) · parque', 'Top 10 do total de acessos', lin(uf, totUfA)) + tab('Estado (UF) · Trade', 'Top 10 dos bilhetes Trade', lin(ufT, totUfT)) + '</div>';
    html += '<div class="row2" style="margin-top:14px">' + tab('Estrangeiros por país', 'Brasil: ' + pf(totPais ? br / totPais : null) + ' dos acessos. Top estrangeiros (países que são erro de cadastro do PDV ficam de fora)', estr.length ? lin(estr, totPais) : '<tr><td colspan="3" style="color:var(--muted);text-align:center;padding:14px">Sem estrangeiros no período.</td></tr>') +
      tab('Município · parque', msMun.length ? 'Só a partir de ' + mesLbl(msMun[0]) + ' (' + pf(totMun ? 1 - vazio / totMun : null) + ' preenchido)' : 'O bruto só traz município a partir de jun/26', msMun.length ? lin(topDic(mun, 10, /^\(vazio\)$/), totMun) : '<tr><td colspan="3" style="color:var(--muted);text-align:center;padding:14px">Sem município no período.</td></tr>') + '</div>';
    html += nota3p(P);
    html += aviso('ℹ️ <strong>Como ler:</strong> a UF vem preenchida em quase todos os bilhetes; o país é quase sempre Brasil (estrangeiros abaixo de 2%) e o município só existe a partir de jun/26. ' +
      '<strong>Antecedência de compra não é mostrada:</strong> o Trade do 3P é pago por adiantamento e lançado no dia da visita (média de menos de 1 dia), então o indicador não diferencia nada. Para estrangeiros, a fonte mais completa continua sendo o Visitantes por País GC.');
    box.innerHTML = html;
  }

  // ================================================================ CUPONS DE DESCONTO (AquaRio)
  // 25/11/2026 (pedido do Paulo): todos os cupons usados no AquaRio, com os do Trade em destaque (só BUSER e DUOGOURMET, pelo começo
  // do código). trade_cupons.json (CARD Robo\trade_cupons.py): bilhete com cupom, aprovado e utilizado, por dia de utilização.
  var cupEstado = { mes: '', tipo: 't' };
  DADOS.cup = null;
  getJSON('trade_cupons.json', true).then(function (j) { DADOS.cup = j; if (window.__tv2Pagina === 'cup') renderCup(); });
  // total de um cupom nos dias escolhidos: bilhetes, valor, primeiro e último uso
  function cupSoma(c, mes) {
    var o = { b: 0, v: 0, pri: '', ult: '' };
    Object.keys(c.dias).sort().forEach(function (d) {
      if (mes && d.slice(0, 7) !== mes) return;
      o.b += c.dias[d][0]; o.v += c.dias[d][2];
      if (!o.pri) o.pri = d;
      o.ult = d;
    });
    return o;
  }
  function brl(v) { return 'R$ ' + (v == null || isNaN(v) ? '-' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })); }
  function pillCup(trade) {
    return trade ? '<span class="cli-pill" style="background:#E8A820;color:#3b2a00;font-weight:800;letter-spacing:.4px;white-space:nowrap">TRADE</span>'
      : '<span class="cli-pill" style="background:color-mix(in srgb,var(--muted) 14%,var(--white));color:var(--muted);white-space:nowrap">Outros</span>';
  }
  function cupMeses(J) {
    var m = {};
    Object.keys(J.cupons).forEach(function (k) { Object.keys(J.cupons[k].dias).forEach(function (d) { m[d.slice(0, 7)] = 1; }); });
    return Object.keys(m).sort();
  }
  function renderCup() {
    var corpo = el('tv2-cup-corpo');
    if (!corpo) return;
    var J = DADOS.cup;
    if (!J) { carregando('tv2-cup-corpo', 'trade_cupons.json'); return; }
    var meses = cupMeses(J), mes = meses.indexOf(cupEstado.mes) >= 0 ? cupEstado.mes : '';
    var sel = el('tv2-cup-mes');
    if (sel) {
      sel.innerHTML = '<option value="">Todo o período (' + mesLbl(meses[0]) + ' a ' + mesLbl(meses[meses.length - 1]) + ')</option>' +
        meses.slice().reverse().map(function (m) { return '<option value="' + m + '"' + (m === mes ? ' selected' : '') + '>' + mesLbl(m) + '</option>'; }).join('');
      sel.onchange = function () { cupEstado.mes = this.value; renderCup(); };
    }
    var linhas = Object.keys(J.cupons).map(function (k) { var c = J.cupons[k], t = cupSoma(c, mes); return { k: k, c: c, t: t, trade: !!c.trade }; })
      .filter(function (l) { return l.t.b > 0; });
    var tot = linhas.reduce(function (a, l) { return { b: a.b + l.t.b, v: a.v + l.t.v }; }, { b: 0, v: 0 });
    var trd = linhas.filter(function (l) { return l.trade; });
    var tb = trd.reduce(function (a, l) { return a + l.t.b; }, 0), tv = trd.reduce(function (a, l) { return a + l.t.v; }, 0);
    var vis = linhas.filter(function (l) { return cupEstado.tipo === 't' || (cupEstado.tipo === 'trade' ? l.trade : !l.trade); })
      .sort(function (a, b) { return (b.trade - a.trade) || (b.t.b - a.t.b); });
    var per = mes ? mesLbl(mes) : mesLbl(meses[0]) + ' a ' + mesLbl(meses[meses.length - 1]);
    var html = '<div class="cli-kpis-ag">' + kpi('Cupons usados', nf(linhas.length), per + ' · AquaRio') +
      kpi('Bilhetes com cupom', nf(tot.b), 'aprovados e utilizados') + kpi('Valor pago nesses bilhetes', brl(tot.v), 'já com o desconto aplicado') +
      kpi('Cupons do Trade', nf(tb) + ' bilhetes', trd.length ? pf(tot.b ? tb / tot.b : null) + ' dos bilhetes com cupom · ' + brl(tv) : 'nenhum uso em ' + per, null, '#B45309') + '</div>';
    // destaque do Trade
    html += '<div class="cc" style="border:2px solid #E8A820;background:color-mix(in srgb,#E8A820 9%,var(--white));margin-bottom:14px"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
      pillCup(true) + '<strong style="font-size:14px">Cupons do Trade: ' + (J.tradePrefixos || []).join(' e ') + '</strong></div>' +
      '<div style="display:flex;gap:12px;flex-wrap:wrap">' + (function () {
        var ls = Object.keys(J.cupons).filter(function (k) { return J.cupons[k].trade; }).map(function (k) { return { k: k, t: cupSoma(J.cupons[k], mes), c: J.cupons[k] }; })
          .sort(function (a, b) { return b.t.b - a.t.b; });
        return ls.length ? ls.map(function (l) {
          return '<div style="flex:1 1 220px;background:var(--white);border:1px solid var(--border);border-radius:10px;padding:10px 12px"><div style="font-weight:800;font-size:13px">' + esc(l.k) + '</div>' +
            '<div style="font-family:Bebas Neue,sans-serif;font-size:26px;line-height:1.1">' + nf(l.t.b) + ' <span style="font-size:13px;font-family:inherit;color:var(--muted)">bilhetes</span></div>' +
            '<div class="cc-s">' + brl(l.t.v) + (l.t.b ? ' · de ' + dataBR(l.t.pri) + ' a ' + dataBR(l.t.ult) : ' · sem uso em ' + per) + '</div></div>';
        }).join('') : '<div class="cc-s">Nenhum cupom do Trade com uso.</div>';
      })() + '</div></div>';
    // controles da tabela
    html += '<div class="cc" style="padding:12px 14px;margin-bottom:14px;display:flex;gap:14px;flex-wrap:wrap;align-items:flex-end">' +
      controle('Mostrar', seg('tv2-cup-tipo', [['t', 'Todos'], ['trade', 'Só Trade'], ['out', 'Outros']], cupEstado.tipo, function (v) { cupEstado.tipo = v; renderCup(); })) +
      '<button class="cli-seg-btn" style="background:var(--navy);color:#fff;border-color:var(--navy);margin-left:auto;min-height:32px;padding:6px 14px" id="tv2-cup-xls">⬇️ Excel</button></div>';
    // gráfico por mês
    html += '<div class="cc" style="margin-bottom:14px"><div class="cc-t">Bilhetes com cupom por mês</div><div class="cc-s">Dia da utilização · cupons do Trade em cores quentes</div>' +
      '<div style="position:relative;height:260px;margin-top:8px"><canvas id="tv2-cup-g"></canvas></div></div>';
    // tabela
    html += '<div class="cc" style="overflow-x:auto"><table class="cli-tbl"><thead><tr><th>Cupom</th><th>Tipo</th><th style="text-align:right">Desconto no nome</th><th style="text-align:right">Bilhetes</th>' +
      '<th style="text-align:right">% dos bilhetes com cupom</th><th style="text-align:right">Valor pago</th><th>Primeiro uso</th><th>Último uso</th></tr></thead><tbody>' +
      (vis.length ? vis : [null]).map(function (l) {
        if (!l) return '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:18px">Nenhum cupom para este filtro em ' + per + '.</td></tr>';
        var st = l.trade ? ' style="background:color-mix(in srgb,#E8A820 14%,var(--white));box-shadow:inset 4px 0 0 #E8A820"' : '';
        return '<tr' + st + '><td><strong>' + esc(l.k) + '</strong></td><td>' + pillCup(l.trade) + '</td><td style="text-align:right">' + (l.c.pct ? l.c.pct + '%' : '-') + '</td>' +
          '<td style="text-align:right"><strong>' + nf(l.t.b) + '</strong></td><td style="text-align:right">' + pf(tot.b ? l.t.b / tot.b : null) + '</td><td style="text-align:right">' + brl(l.t.v) + '</td>' +
          '<td style="white-space:nowrap">' + dataBR(l.t.pri) + '</td><td style="white-space:nowrap">' + dataBR(l.t.ult) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    html += aviso('ℹ️ <strong>Como ler:</strong> só o <strong>AquaRio</strong>. Conta bilhete com cupom de desconto, aprovado e já utilizado, pelo dia da utilização (mesma regra da planilha de cupons enviada em 25/11/2026, que bate com este painel até 26/08). ' +
      'Valor = o que o cliente pagou, já com o desconto. "Desconto no nome" é o número que está no código do cupom, e não um desconto calculado. ' +
      'São do Trade só os cupons que começam com <strong>' + (J.tradePrefixos || []).join('</strong> ou <strong>') + '</strong>; os demais ficam como "Outros" até serem sinalizados. ' +
      'Dados de 2026 (jan/26 em diante), lidos do CARD até ' + dataBR(J.ate) + '.');
    corpo.innerHTML = html;
    // gráfico empilhado por mês e por cupom
    var ordem = Object.keys(J.cupons).sort(function (a, b) { return (J.cupons[b].trade - J.cupons[a].trade) || (cupSoma(J.cupons[b]).b - cupSoma(J.cupons[a]).b); })
      .filter(function (k) { return cupEstado.tipo === 't' || (cupEstado.tipo === 'trade' ? J.cupons[k].trade : !J.cupons[k].trade); });
    var QUENTES = ['#E8A820', '#B45309', '#F2C14E', '#8A4B08'], FRIAS = ['#1F7A8C', '#6B8A9E', '#56C354', '#9AA9B4', '#005F8E', '#2D6A2B', '#7a5aa6', '#B8C4CC'], qi = 0, fi = 0;
    var ds = ordem.map(function (k) {
      var c = J.cupons[k], cor = c.trade ? QUENTES[qi++ % QUENTES.length] : FRIAS[fi++ % FRIAS.length];
      return { label: k + (c.trade ? ' (Trade)' : ''), backgroundColor: cor, data: meses.map(function (m) { return cupSoma(c, m).b; }), stack: 's' };
    });
    var EX = eixos(); EX.x.stacked = true; EX.y.stacked = true;
    grafico('tv2-cup-g', { type: 'bar', data: { labels: meses.map(mesLbl), datasets: ds },
      options: { scales: EX, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10.5 }, color: grade().txt } } } } });
    el('tv2-cup-xls').onclick = function () {
      if (typeof XLSX === 'undefined') return;
      var wb = XLSX.utils.book_new();
      var r1 = [['Cupom', 'Tipo', 'Desconto no nome (%)', 'Bilhetes', '% dos bilhetes com cupom', 'Valor pago (R$)', 'Primeiro uso', 'Último uso']];
      vis.forEach(function (l) { r1.push([l.k, l.trade ? 'TRADE' : 'Outros', l.c.pct || '', l.t.b, tot.b ? Math.round(l.t.b / tot.b * 1000) / 10 : '', Math.round(l.t.v * 100) / 100, dataBR(l.t.pri), dataBR(l.t.ult)]); });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(r1), 'Cupons');
      var r2 = [['Cupom', 'Tipo'].concat(meses.map(mesLbl))];
      ordem.forEach(function (k) { r2.push([k, J.cupons[k].trade ? 'TRADE' : 'Outros'].concat(meses.map(function (m) { return cupSoma(J.cupons[k], m).b; }))); });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(r2), 'Bilhetes por mês');
      var r3 = [['Cupom', 'Tipo', 'Dia da utilização', 'Bilhetes', 'Pedidos', 'Valor pago (R$)']];
      ordem.forEach(function (k) { Object.keys(J.cupons[k].dias).sort().forEach(function (d) { var v = J.cupons[k].dias[d]; r3.push([k, J.cupons[k].trade ? 'TRADE' : 'Outros', dataBR(d), v[0], v[1], v[2]]); }); });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(r3), 'Por dia');
      XLSX.writeFile(wb, 'cupons_aquario_' + (mes || 'todo_periodo') + '.xlsx');
    };
  }

  // ================================================================ ESCOLAS - TRADE (01/12/2026, pedido do Paulo)
  // Aba com tudo que e Escolar (AquaRio): meta OBZ, receita, share e as escolas atendidas. Reune os blocos que estavam em OBZ, no
  // Mes e no Acumulado (que sairam de la). Todo bilhete de categoria escolar e Trade (regra do Paulo). Sem meta de receita.
  // Bilhetes e share = planilha TRADE (D); receita Escolar = CARD (trade_extra.json); receita do Trade = planilha (hist26 / receita2025).
  var escEstado = { sub: 'mes', mes: null, busca: '', tipo: 'pag', ord: 'visitas' };
  var ESC_SUBS = [['mes', '📅 Mês'], ['meta', '🎯 Meta (OBZ)'], ['hist', '📈 Histórico e acumulado'], ['rec', '💰 Receita'], ['lista', '🏫 Escolas atendidas']];
  DADOS.escLista = null;
  getJSON('trade_escolas_lista.json', false).then(function (j) { DADOS.escLista = j; if (window.__tv2Pagina === 'esc') renderEsc(); });
  function brl0(v) { return v == null || isNaN(v) ? '-' : 'R$ ' + Math.round(v).toLocaleString('pt-BR'); }
  function brlK(v) { return v == null || isNaN(v) ? '-' : v >= 1e6 ? 'R$ ' + (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mi' : v >= 1e3 ? 'R$ ' + (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : brl(v); }
  function escSerie(ano, i) { var S = (D.appaiEscolarHist || {}).serie || []; return (S[(ano - 2025) * 12 + i] || {}).aqua || null; }
  function escBil(ano, i) { var a = escSerie(ano, i); return a ? a.escolas : null; }
  function escTrade(ano, i) { var a = escSerie(ano, i); return a ? a.trade : null; }
  function escParque(ano, i) { var a = escSerie(ano, i); return a ? a.parque : null; }
  // receita Escolar do mes (R$) e bilhetes do CARD, somando os dias do trade_extra.json
  function escRec(ano, i) {
    var dias = DADOS.extra && DADOS.extra.aquario && DADOS.extra.aquario.dias;
    if (!dias) return null;
    var pre = ano + '-' + String(i + 1).padStart(2, '0'), v = 0, q = 0, tem = false;
    Object.keys(dias).forEach(function (d) { if (d.indexOf(pre) === 0) { v += dias[d][1] || 0; q += dias[d][0] || 0; tem = true; } });
    return tem ? { v: v, q: q } : null;
  }
  // receita do Trade AquaRio do mes (planilha): 2026 = hist26.receita_aqua, 2025 = receita2025.mensal.aqua
  function escRecTrade(ano, i) {
    var v = ano === 2026 ? (D.hist26 || {}).receita_aqua : ((D.receita2025 || {}).mensal || {}).aqua;
    return v && v[i] ? v[i] : null;
  }
  function escFechados() { var u = carUltFechado(), l = []; for (var i = 0; i <= u; i++) l.push(i); return l; }
  function escCab() {
    return '<div class="cc" style="padding:10px 14px;margin-bottom:14px">' + seg('tv2-esc-sub', ESC_SUBS, escEstado.sub, function (v) { escEstado.sub = v; renderEsc(); }) + '</div>';
  }
  function renderEsc() {
    var box = el('tv2-esc-corpo');
    if (!box) return;
    if (!DADOS.carregado || !D.appaiEscolarHist) { carregando('tv2-esc-corpo', 'trade_indicadores.json'); return; }
    ['tv2-esc-g1', 'tv2-esc-g2', 'tv2-esc-g3', 'tv2-c-esc'].forEach(kill);
    ({ mes: escVMes, meta: escVMeta, hist: escVHist, rec: escVRec, lista: escVLista }[escEstado.sub] || escVMes)(box);
  }
  // ---- Mes
  function escVMes(box) {
    var fech = escFechados(), mi = escEstado.mes == null ? IDX : Number(escEstado.mes);
    if (mi > IDX) mi = IDX;
    var o = escMes(mi), r = escRec(2026, mi), r25 = escRec(2025, mi), tr = escTrade(2026, mi), pq = escParque(2026, mi), rt = escRecTrade(2026, mi), rt25 = escRecTrade(2025, mi);
    var parcial = !o.fechado;
    var html = escCab() + '<div class="cc" style="padding:12px 14px;margin-bottom:14px;display:flex;gap:14px;flex-wrap:wrap;align-items:flex-end">' +
      controle('Mês', '<select class="cli-select" id="tv2-esc-mes">' + (function () { var h = ''; for (var i = IDX; i >= 0; i--) h += '<option value="' + i + '"' + (i === mi ? ' selected' : '') + '>' + MES[i] + '/26' + (i === IDX && !MA.isFechado ? ' (parcial)' : '') + '</option>'; return h; })() + '</select>') +
      '<div class="cc-s" style="max-width:520px">' + (parcial ? 'Mês em andamento (' + REF_TXT + '): sem comparação com 2025 inteiro, para não comparar parcial com mês fechado.' : 'Mês fechado.') + '</div></div>';
    html += '<div class="cli-kpis-ag" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">' + saldoCard('Bilhetes escolares · AquaRio', o, '#E8A820', 'escolares') + '</div>';
    html += '<div class="cli-kpis-ag">' +
      kpi('Bilhetes escolares', nf(o.real), parcial ? 'parcial até dia ' + o.dia : (o.r25 ? 'vs ' + nf(o.r25) + ' em ' + MES[mi] + '/25' : ''), parcial ? null : (o.r25 ? pill(varPct(o.real, o.r25)) : null)) +
      kpi('% do Trade', tr ? pf(o.real / tr) : '-', 'de ' + nf(tr) + ' bilhetes do Trade') +
      kpi('% do parque', pq ? pf(o.real / pq) : '-', 'de ' + nf(pq) + ' visitantes do AquaRio') +
      kpi('Receita escolar', r ? brlK(r.v) : '-', r && !parcial && r25 ? 'vs ' + brlK(r25.v) + ' em ' + MES[mi] + '/25' : (r ? 'preço pago pelos bilhetes escolares' : ''), r && !parcial && r25 ? pill(varPct(r.v, r25.v)) : null) +
      kpi('% da receita do Trade', r && rt ? pf(r.v / rt) : '-', rt ? 'de ' + brlK(rt) + ' de receita do Trade' : '') +
      kpi('Valor médio por bilhete', r && r.q ? brl(r.v / r.q) : '-', r ? 'receita ÷ ' + nf(r.q) + ' bilhetes (CARD)' : '') + '</div>';
    html += '<div class="cc" style="margin-bottom:14px"><div class="cc-t">Bilhetes escolares por dia · ' + MES[mi] + '/26</div><div class="cc-s">Dia da utilização · pico em dia útil, quase nada no fim de semana</div><div style="height:240px"><canvas id="tv2-esc-g1"></canvas></div></div>';
    html += aviso('ℹ️ <strong>Escolar = bilhete de categoria escolar, e todo bilhete escolar é Trade.</strong> Bilhetes e % vêm da planilha TRADE; receita e valor por bilhete do CARD (preço pago, por dia de utilização). Não existe meta de receita.');
    box.innerHTML = html;
    el('tv2-esc-mes').onchange = function () { escEstado.mes = this.value; renderEsc(); };
    var dias = (DADOS.extra && DADOS.extra.aquario && DADOS.extra.aquario.dias) || {}, pre = '2026-' + String(mi + 1).padStart(2, '0'), ks = Object.keys(dias).filter(function (d) { return d.indexOf(pre) === 0; }).sort();
    grafico('tv2-esc-g1', { type: 'bar', data: { labels: ks.map(function (d) { return d.slice(8) ; }), datasets: [{ label: 'Bilhetes escolares', data: ks.map(function (d) { return dias[d][0] || 0; }), backgroundColor: '#E8A820', borderRadius: 3 }] },
      options: { scales: eixos(), plugins: { legend: { display: false }, tooltip: { callbacks: { afterBody: function (it) { var v = dias[ks[it[0].dataIndex]][1]; return v == null ? '' : 'Receita: ' + brl0(v); } } } } } });
  }
  // ---- Meta (OBZ)
  function escVMeta(box) {
    var es = [];
    for (var j = 0; j <= IDX; j++) es.push(escMes(j));
    var html = escCab() + '<div class="sec" style="margin-top:6px"><div><div class="sec-t">META ESCOLAR (OBZ) · AQUARIO · ' + (MA.nome || '') + '</div>' +
      '<div class="sec-s">Meta = linha "Meta trade 26" da coluna Escolas da planilha TRADE. Saldo = meta − realizado; meta batida aparece como "acima".</div></div><span class="badge">' + REF_TXT + '</span></div>';
    html += '<div class="cli-kpis-ag" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">' + saldoCard('Visitação Escolar · AquaRio', escMes(IDX), '#E8A820', 'escolares') + '</div>';
    html += '<div class="cc" style="margin-bottom:14px"><div class="cc-h"><div class="cc-t">Escolar realizado x meta · AquaRio · 2026</div><div class="cc-s">Verde: meta batida · âmbar: 95 a 99,9% · vermelho: abaixo de 95% · linha = meta · tracejado = 2025 · meses sem meta ficam sem atingimento</div></div>' +
      '<div style="height:260px"><canvas id="tv2-c-esc"></canvas></div></div>';
    html += tabelaOBZ(es, function (o) { return anteriorEsc(o.i); }, 'Escolar');
    html += aviso('ℹ️ <strong>Como ler:</strong> o mês em andamento é comparado com 2025 até o mesmo dia e com o mês anterior pela média diária, para não comparar parcial com mês inteiro. BioParque fica fora: saiu do grupo em ago/26.');
    box.innerHTML = html;
    var coresE = es.map(function (o) { return corAting(o); });
    grafico('tv2-c-esc', { type: 'bar', data: { labels: es.map(function (o) { return MES[o.i]; }), datasets: [
      { type: 'line', label: 'Meta', data: es.map(function (o) { return o.meta || null; }), borderColor: tinta(), borderWidth: 2, pointRadius: 3, order: 0 },
      { type: 'line', label: '2025 (mesmo período)', data: es.map(function (o) { return o.r25 || null; }), borderColor: '#9AA9B4', borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0, order: 1 },
      { label: 'Escolar 2026', data: es.map(function (o) { return o.real; }), backgroundColor: coresE, borderRadius: 4, order: 2 }] }, options: { scales: eixos() } });
  }
  // ---- Historico e acumulado (so meses fechados)
  function escVHist(box) {
    var fe = escFechados(), a26 = 0, a25 = 0, t26 = 0, t25 = 0, p26 = 0, p25 = 0;
    fe.forEach(function (i) { a26 += escBil(2026, i) || 0; a25 += escBil(2025, i) || 0; t26 += escTrade(2026, i) || 0; t25 += escTrade(2025, i) || 0; p26 += escParque(2026, i) || 0; p25 += escParque(2025, i) || 0; });
    var per = fe.length ? 'Jan-' + MES[fe[fe.length - 1]] : '';
    var html = escCab() + '<div class="sec" style="margin-top:6px"><div><div class="sec-t">HISTÓRICO E ACUMULADO · ESCOLAR · AQUARIO</div><div class="sec-s">Só meses fechados (o mês em andamento entra quando fechar), 2026 contra o mesmo mês de 2025.</div></div><span class="badge">' + per + '/26</span></div>';
    html += '<div class="cli-kpis-ag">' + kpi('Acumulado ' + per + '/26', nf(a26), 'bilhetes escolares', pill(varPct(a26, a25))) + kpi('Acumulado ' + per + '/25', nf(a25), 'mesmo período do ano anterior') +
      kpi('% do Trade (acumulado)', pf(t26 ? a26 / t26 : null), 'em 2025: ' + pf(t25 ? a25 / t25 : null)) + kpi('% do parque (acumulado)', pf(p26 ? a26 / p26 : null), 'em 2025: ' + pf(p25 ? a25 / p25 : null)) + '</div>';
    html += '<div class="row2" style="margin-bottom:14px"><div class="cc"><div class="cc-t">Bilhetes escolares por mês</div><div class="cc-s">2025 e 2026</div><div style="height:240px"><canvas id="tv2-esc-g1"></canvas></div></div>' +
      '<div class="cc"><div class="cc-t">% do Trade por mês</div><div class="cc-s">Escolar ÷ Trade, 2025 e 2026</div><div style="height:240px"><canvas id="tv2-esc-g2"></canvas></div></div></div>';
    html += '<div class="cc" style="overflow-x:auto"><div style="display:flex;justify-content:flex-end;margin-bottom:8px"><button class="cli-seg-btn" style="background:var(--navy);color:#fff;border-color:var(--navy)" id="tv2-esc-xls">⬇️ Excel</button></div><table class="cli-tbl"><thead><tr><th>Mês</th><th style="text-align:right">Bilhetes 2026</th><th style="text-align:right">2025</th><th style="text-align:right">Δ %</th>' +
      '<th style="text-align:right">% Trade 2026</th><th style="text-align:right">% Trade 2025</th><th style="text-align:right">Δ pp</th><th style="text-align:right">% parque 2026</th><th style="text-align:right">% parque 2025</th><th style="text-align:right">Δ pp</th></tr></thead><tbody>';
    var linhas = [['Acumulado ' + per, a26, a25, t26, t25, p26, p25, true]];
    fe.slice().reverse().forEach(function (i) { linhas.push([MES[i] + '/26', escBil(2026, i), escBil(2025, i), escTrade(2026, i), escTrade(2025, i), escParque(2026, i), escParque(2025, i), false]); });
    var xl = [['Mês', 'Bilhetes 2026', 'Bilhetes 2025', 'Δ %', '% Trade 2026', '% Trade 2025', '% parque 2026', '% parque 2025']];
    linhas.forEach(function (l) {
      var s26 = l[3] ? l[1] / l[3] : null, s25 = l[4] ? l[2] / l[4] : null, q26 = l[5] ? l[1] / l[5] : null, q25 = l[6] ? l[2] / l[6] : null;
      html += '<tr' + (l[7] ? ' style="font-weight:700;background:color-mix(in srgb,#E8A820 10%,var(--white))"' : '') + '><td>' + l[0] + '</td><td style="text-align:right">' + nf(l[1]) + '</td><td style="text-align:right">' + nf(l[2]) + '</td><td style="text-align:right">' + pill(varPct(l[1], l[2])) + '</td>' +
        '<td style="text-align:right">' + pf(s26) + '</td><td style="text-align:right">' + pf(s25) + '</td><td style="text-align:right">' + (s26 != null && s25 != null ? sinal((s26 - s25) * 100, function (x) { return x.toFixed(1).replace('.', ','); }) + ' pp' : '-') + '</td>' +
        '<td style="text-align:right">' + pf(q26) + '</td><td style="text-align:right">' + pf(q25) + '</td><td style="text-align:right">' + (q26 != null && q25 != null ? sinal((q26 - q25) * 100, function (x) { return x.toFixed(1).replace('.', ','); }) + ' pp' : '-') + '</td></tr>';
      xl.push([l[0], l[1], l[2], l[2] ? Math.round((l[1] / l[2] - 1) * 1000) / 10 : '', s26 == null ? '' : Math.round(s26 * 1000) / 10, s25 == null ? '' : Math.round(s25 * 1000) / 10, q26 == null ? '' : Math.round(q26 * 1000) / 10, q25 == null ? '' : Math.round(q25 * 1000) / 10]);
    });
    html += '</tbody></table></div>';
    box.innerHTML = html;
    var S = (D.appaiEscolarHist || {}).serie || [], lab = S.map(function (x) { return x.label; });
    grafico('tv2-esc-g1', { type: 'line', data: { labels: lab, datasets: [{ label: 'Bilhetes escolares', data: S.map(function (x) { return x.aqua ? x.aqua.escolas : null; }), borderColor: '#E8A820', backgroundColor: '#E8A820', borderWidth: 2, pointRadius: 3, tension: .25 }] }, options: { scales: eixos(), plugins: { legend: { display: false } } } });
    grafico('tv2-esc-g2', { type: 'line', data: { labels: lab, datasets: [{ label: '% do Trade', data: S.map(function (x) { return x.aqua ? x.aqua.escShareTrade : null; }), borderColor: '#1F7A8C', backgroundColor: '#1F7A8C', borderWidth: 2, pointRadius: 3, tension: .25 }] },
      options: { scales: eixos({ y: { beginAtZero: true, grid: { color: grade().grid }, ticks: { color: grade().txt, font: { size: 10 }, callback: function (v) { return v + '%'; } } } }), plugins: { legend: { display: false } } } });
    el('tv2-esc-xls').onclick = function () { if (typeof XLSX === 'undefined') return; var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(xl), 'Escolar'); XLSX.writeFile(wb, 'escolas_trade_historico.xlsx'); };
  }
  // ---- Receita
  function escVRec(box) {
    var fe = escFechados(), r26 = 0, r25 = 0, t26 = 0, t25 = 0, q26 = 0;
    fe.forEach(function (i) { var a = escRec(2026, i), b = escRec(2025, i); r26 += a ? a.v : 0; q26 += a ? a.q : 0; r25 += b ? b.v : 0; t26 += escRecTrade(2026, i) || 0; t25 += escRecTrade(2025, i) || 0; });
    var per = fe.length ? 'Jan-' + MES[fe[fe.length - 1]] : '';
    var html = escCab() + '<div class="sec" style="margin-top:6px"><div><div class="sec-t">RECEITA ESCOLAR · AQUARIO</div><div class="sec-s">Preço pago pelos bilhetes de categoria escolar (CARD), por dia de utilização. Só meses fechados. Não há meta de receita.</div></div><span class="badge">' + per + '/26</span></div>';
    html += '<div class="cli-kpis-ag">' + kpi('Receita ' + per + '/26', brlK(r26), 'bilhetes escolares', pill(varPct(r26, r25))) + kpi('Receita ' + per + '/25', brlK(r25), 'mesmo período do ano anterior') +
      kpi('% da receita do Trade', pf(t26 ? r26 / t26 : null), 'em 2025: ' + pf(t25 ? r25 / t25 : null)) + kpi('Valor médio por bilhete', q26 ? brl(r26 / q26) : '-', 'receita ÷ ' + nf(q26) + ' bilhetes (CARD)') + '</div>';
    html += '<div class="cc" style="margin-bottom:14px"><div class="cc-t">Receita escolar por mês</div><div class="cc-s">R$ · 2025 e 2026</div><div style="height:260px"><canvas id="tv2-esc-g1"></canvas></div></div>';
    html += '<div class="cc" style="overflow-x:auto"><div style="display:flex;justify-content:flex-end;margin-bottom:8px"><button class="cli-seg-btn" style="background:var(--navy);color:#fff;border-color:var(--navy)" id="tv2-esc-xls">⬇️ Excel</button></div><table class="cli-tbl"><thead><tr><th>Mês</th><th style="text-align:right">Receita 2026</th><th style="text-align:right">2025</th><th style="text-align:right">Δ %</th>' +
      '<th style="text-align:right">% receita Trade 2026</th><th style="text-align:right">% receita Trade 2025</th><th style="text-align:right">Valor médio por bilhete 2026</th></tr></thead><tbody>';
    var xl = [['Mês', 'Receita 2026 (R$)', 'Receita 2025 (R$)', 'Δ %', '% receita Trade 2026', '% receita Trade 2025', 'Valor médio por bilhete 2026 (R$)']];
    var linhas = [{ n: 'Acumulado ' + per, a: r26, b: r25, ta: t26, tb: t25, q: q26, tot: true }];
    fe.slice().reverse().forEach(function (i) { var a = escRec(2026, i), b = escRec(2025, i); linhas.push({ n: MES[i] + '/26', a: a ? a.v : null, b: b ? b.v : null, ta: escRecTrade(2026, i), tb: escRecTrade(2025, i), q: a ? a.q : 0 }); });
    linhas.forEach(function (l) {
      var s26 = l.ta && l.a != null ? l.a / l.ta : null, s25 = l.tb && l.b != null ? l.b / l.tb : null;
      html += '<tr' + (l.tot ? ' style="font-weight:700;background:color-mix(in srgb,#E8A820 10%,var(--white))"' : '') + '><td>' + l.n + '</td><td style="text-align:right">' + (l.a == null ? '-' : brl0(l.a)) + '</td><td style="text-align:right">' + (l.b == null ? '-' : brl0(l.b)) + '</td><td style="text-align:right">' + pill(varPct(l.a, l.b)) + '</td>' +
        '<td style="text-align:right">' + pf(s26) + '</td><td style="text-align:right">' + pf(s25) + '</td><td style="text-align:right">' + (l.q && l.a != null ? brl(l.a / l.q) : '-') + '</td></tr>';
      xl.push([l.n, l.a == null ? '' : Math.round(l.a * 100) / 100, l.b == null ? '' : Math.round(l.b * 100) / 100, l.b ? Math.round((l.a / l.b - 1) * 1000) / 10 : '', s26 == null ? '' : Math.round(s26 * 1000) / 10, s25 == null ? '' : Math.round(s25 * 1000) / 10, l.q && l.a != null ? Math.round(l.a / l.q * 100) / 100 : '']);
    });
    html += '</tbody></table></div>' + aviso('ℹ️ <strong>% da receita do Trade</strong> usa a receita do Trade da planilha (a mesma do resto do Dash). Receita escolar = preço pago dos bilhetes escolares no CARD.');
    box.innerHTML = html;
    var m = fe.map(function (i) { return MES[i]; });
    grafico('tv2-esc-g1', { type: 'bar', data: { labels: m, datasets: [
      { label: '2025', data: fe.map(function (i) { var b = escRec(2025, i); return b ? b.v : null; }), backgroundColor: '#B8C4CC', borderRadius: 3 },
      { label: '2026', data: fe.map(function (i) { var a = escRec(2026, i); return a ? a.v : null; }), backgroundColor: '#E8A820', borderRadius: 3 }] },
      options: { scales: eixos({ y: { beginAtZero: true, grid: { color: grade().grid }, ticks: { color: grade().txt, font: { size: 10 }, callback: function (v) { return 'R$ ' + nf(v / 1000) + ' mil'; } } } }) } });
    el('tv2-esc-xls').onclick = function () { if (typeof XLSX === 'undefined') return; var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(xl), 'Receita escolar'); XLSX.writeFile(wb, 'escolas_trade_receita.xlsx'); };
  }
  // ---- Escolas atendidas (listagem)
  function escVLista(box) {
    var L = DADOS.escLista;
    if (!L) { box.innerHTML = escCab() + '<div class="cc" style="text-align:center;color:var(--muted);font-size:12px">Carregando a listagem…</div>'; return; }
    var busca = chave(escEstado.busca);
    var base = L.escolas.filter(function (e) { return escEstado.tipo === 'todas' || e.pagante; });
    var ls = base.filter(function (e) { return !busca || chave(e.escola).indexOf(busca) >= 0 || e.agencias.some(function (a) { return chave(a).indexOf(busca) >= 0; }); });
    ls = ls.slice().sort(function (a, b) { return escEstado.ord === 'ultima' ? (a.ultima < b.ultima ? 1 : -1) : escEstado.ord === 'ingr' ? b.ingressos - a.ingressos : (b.visitas - a.visitas) || (a.escola < b.escola ? -1 : 1); });
    var tv = ls.reduce(function (s, e) { return s + e.visitas; }, 0), ti = ls.reduce(function (s, e) { return s + e.ingressos; }, 0);
    var html = escCab() + '<div class="sec" style="margin-top:6px"><div><div class="sec-t">ESCOLAS QUE JÁ VISITARAM O AQUARIO</div><div class="sec-s">Da planilha de agendamento de visitas escolares, aba Base de Dados (2025 e 2026), visitas realizadas até ' + dataBR(L.ate) + '.</div></div><span class="badge">' + nf(ls.length) + ' escolas</span></div>';
    html += '<div class="cli-kpis-ag">' + kpi('Escolas', nf(ls.length), escEstado.tipo === 'todas' ? 'todos os tipos de visita' : 'visitas Avulsas e Pedagógicas (Trade e Escola)') + kpi('Visitas', nf(tv), 'dias distintos de visita por escola') + kpi('Ingressos concedidos', nf(ti), 'alunos e professores') + '</div>';
    html += '<div class="cc" style="padding:12px 14px;margin-bottom:14px;display:flex;gap:14px;flex-wrap:wrap;align-items:flex-end">' +
      controle('Buscar', '<input id="tv2-esc-busca" class="cli-select" style="background-image:none;padding-right:11px;min-width:220px" placeholder="escola ou agência" value="' + esc(escEstado.busca) + '">') +
      controle('Tipo de visita', seg('tv2-esc-tipo', [['pag', 'Avulsas e Pedagógicas'], ['todas', 'Todas']], escEstado.tipo, function (v) { escEstado.tipo = v; renderEsc(); })) +
      controle('Ordenar por', '<select class="cli-select" id="tv2-esc-ord">' + [['visitas', 'Mais visitas'], ['ingr', 'Mais ingressos'], ['ultima', 'Visita mais recente']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === escEstado.ord ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>') +
      '<button class="cli-seg-btn" style="background:var(--navy);color:#fff;border-color:var(--navy);margin-left:auto;min-height:32px;padding:6px 14px" id="tv2-esc-xls">⬇️ Excel</button></div>';
    html += '<div class="cc" style="overflow-x:auto"><table class="cli-tbl"><thead><tr><th>Escola</th><th>Tipos de visita</th><th>Agências</th><th style="text-align:right">Visitas</th><th style="text-align:right">Ingressos</th><th>Primeira visita</th><th>Última visita</th></tr></thead><tbody>' +
      (ls.length ? ls.slice(0, 300) : [null]).map(function (e) {
        if (!e) return '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:18px">Nenhuma escola para este filtro.</td></tr>';
        return '<tr><td><strong>' + esc(e.escola) + '</strong></td><td style="font-size:11px">' + esc(e.tipos.join(' · ')) + '</td><td style="font-size:11px;color:var(--muted)">' + (e.agencias.length ? esc(e.agencias.slice(0, 2).join(' · ')) + (e.agencias.length > 2 ? ' +' + (e.agencias.length - 2) : '') : '-') + '</td>' +
          '<td style="text-align:right"><strong>' + nf(e.visitas) + '</strong></td><td style="text-align:right">' + nf(e.ingressos) + '</td><td style="white-space:nowrap">' + dataBR(e.primeira) + '</td><td style="white-space:nowrap">' + dataBR(e.ultima) + '</td></tr>';
      }).join('') + '</tbody></table>' + (ls.length > 300 ? '<div class="cc-s" style="margin-top:6px">Mostrando 300 de ' + nf(ls.length) + '. O Excel traz todas.</div>' : '') + '</div>';
    html += aviso('ℹ️ <strong>Como ler:</strong> retrato da planilha na data de geração (' + dataBR(String(L.geradoEm).slice(0, 10)) + '), com visitas realizadas até ' + dataBR(L.ate) + '; novembro entra quando a base for atualizada. ' +
      'Visita = dia distinto da escola; ingressos = total concedido na base. Sem telefone, e-mail ou responsável. A mesma escola com grafias diferentes na planilha pode aparecer mais de uma vez. O preenchimento por horário das abas mensais não é usado.');
    box.innerHTML = html;
    var t;
    el('tv2-esc-busca').oninput = function () { clearTimeout(t); var v = this.value; t = setTimeout(function () { escEstado.busca = v; renderEsc(); var b = el('tv2-esc-busca'); b.focus(); b.setSelectionRange(v.length, v.length); }, 300); };
    el('tv2-esc-ord').onchange = function () { escEstado.ord = this.value; renderEsc(); };
    el('tv2-esc-xls').onclick = function () {
      if (typeof XLSX === 'undefined') return;
      var rows = [['Escola', 'Tipos de visita', 'Agências', 'Visitas', 'Horários (linhas)', 'Ingressos', 'Primeira visita', 'Última visita']];
      ls.forEach(function (e) { rows.push([e.escola, e.tipos.join(' | '), e.agencias.join(' | '), e.visitas, e.horarios, e.ingressos, dataBR(e.primeira), dataBR(e.ultima)]); });
      var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Escolas'); XLSX.writeFile(wb, 'escolas_que_visitaram_o_aquario.xlsx');
    };
  }
  // os blocos escolares que ficavam no Mes e no Acumulado agora vivem na aba Escolas - Trade
  function ocultarEscolarAntigo() {
    ['ea_aqua_esc_titulo', 'tx_aqua_rec_t', 'ea_bio_esc_titulo', 'tx_bio_rec_t'].forEach(function (id) {
      var e = el(id), s = e && e.closest('.ea-sect');
      if (s && s.style.display !== 'none') s.style.display = 'none';
    });
    Array.prototype.forEach.call(document.querySelectorAll('#pg-acum .sec-t'), function (t) {
      if (/ESCOLAR: Hist/.test(t.textContent)) {
        var sec = t.closest('.sec'), lay = sec && sec.nextElementSibling;
        if (sec && sec.style.display !== 'none') sec.style.display = 'none';
        if (lay && /ae-hist-layout/.test(lay.className) && lay.style.display !== 'none') lay.style.display = 'none';
      }
    });
    var k = el('ac_aqua_appai');
    if (k && /Escolas:/.test(k.textContent)) k.textContent = k.textContent.replace(/\s*[^\sA-Za-z0-9:.]{1,3}\s*Escolas:\s*[\d.]+/, '');
  }
  ocultarEscolarAntigo();
  new MutationObserver(function () { ocultarEscolarAntigo(); }).observe(document.body, { childList: true, subtree: true, characterData: true });

  // ================================================================ páginas e navegação
  var PAGINAS = [
    ['obz', '🎯 OBZ', '🎯 OBZ', 'OBZ · TRADE', 'Realizado x meta OBZ, comparativos e quanto falta para a meta do mês'],
    ['ind', '🏞️ Indicadores Parques', '🏞️ Indic.', 'INDICADORES PARQUES', 'B2B x B2C, tipo de dia, eventos e antecedência de compra'],
    ['ori', '🌎 Origem', '🌎 Origem', 'ORIGEM DOS VISITANTES', 'Share e antecedência por país e feriados dos mercados principais'],
    ['op', '💡 Oportunidades', '💡 Oport.', 'OPORTUNIDADES', 'Agências que já compraram e estão paradas há mais de 6 meses'],
    ['canc', '🚫 Cancelamento', '🚫 Cancel.', 'CANCELAMENTO E NO-SHOW · TRADE', '% de bilhetes Trade cancelados e não utilizados, por mês, agência e clima'],
    ['tres', '⛵ Três Pescadores', '⛵ 3P', 'TRÊS PESCADORES · B2B E B2C', 'Visitação do parque de Aparecida separada em Trade (B2B) e demais canais (B2C)'],
    ['esc', '🎒 Escolas - Trade', '🎒 Escolas', 'ESCOLAS · TRADE', 'Bilhetes de categoria Escolar do AquaRio: meta, receita, share e escolas atendidas'],
    ['cup', '🎟️ Cupons', '🎟️ Cupons', 'CUPONS DE DESCONTO · AQUARIO', 'Todos os cupons usados no AquaRio, com os do Trade (BUSER e DUOGOURMET) em destaque']
  ];
  window.__tv2CancMes = function (v) { cancEstado.mes = v; renderCanc(); };
  var RENDER = { obz: renderOBZ, ind: renderInd, ori: renderOri, op: renderOp, canc: renderCanc, tres: renderTres, cup: renderCup, esc: renderEsc };
  function filtros(id) {
    if (id === 'obz') return controle('Parque do gráfico', seg('tv2-obz-k', [['t', 'AquaRio + Paineiras'], ['a', 'AquaRio'], ['p', 'Paineiras']], obzEstado.k, function (v) { obzEstado.k = v; renderOBZ(); }));
    if (id === 'ind') return controle('Parque', seg('tv2-ind-k', [['t', 'Os dois'], ['a', 'AquaRio'], ['p', 'Paineiras']], indEstado.k, function (v) { indEstado.k = v; renderInd(); })) +
      controle('Período', seg('tv2-ind-per', PERIODOS, indEstado.per, function (v) { indEstado.per = v; renderInd(); }));
    if (id === 'canc') return controle('Parque', seg('tv2-canc-k', [['t', 'Os dois'], ['a', 'AquaRio'], ['p', 'Paineiras']], cancEstado.k, function (v) { cancEstado.k = v; renderCanc(); })) +
      controle('Mês dos indicadores', '<select class="cli-select" id="tv2-canc-mes" onchange="window.__tv2CancMes(this.value)"></select>');
    if (id === 'tres') return controle('Período', seg('tv2-tres-per', PERIODOS, tresEstado.per, function (v) { tresEstado.per = v; renderTres(); })) +
      controle('Mês em foco', '<select class="cli-select" id="tv2-tres-mes" onchange="window.__tv2TresMes(this.value)"></select>');
    if (id === 'cup') return controle('Período', '<select class="cli-select" id="tv2-cup-mes"></select>');
    if (id === 'ori') return controle('Parque', seg('tv2-ori-k', [['t', 'Os dois'], ['a', 'AquaRio'], ['p', 'Paineiras']], oriEstado.k, function (v) { oriEstado.k = v; renderOri(); })) +
      controle('Período', seg('tv2-ori-per', PERIODOS, oriEstado.per, function (v) { oriEstado.per = v; renderOri(); })) +
      controle('Canal', seg('tv2-ori-seg', [['tot', 'Total'], ['b2b', 'B2B'], ['b2c', 'B2C']], oriEstado.seg, function (v) { oriEstado.seg = v; renderOri(); })) +
      controle('Brasil', seg('tv2-ori-br', [['0', 'Com'], ['1', 'Sem']], oriEstado.semBR, function (v) { oriEstado.semBR = v; renderOri(); }));
    return '';
  }
  function montarPaginas() {
    var ultima = el('pg-imm');
    if (!ultima) return false;
    // no celular o index.html esconde todo filho de .page que não seja .mob-content (regra com 2 ids);
    // o bloco das abas novas precisa de especificidade maior para aparecer
    var css = document.createElement('style');
    css.textContent = '@media (max-width:860px){' + PAGINAS.map(function (p) { return 'body #pg-' + p[0] + ':not(#tv2-x):not(#tv2-y) > .tv2-wrap'; }).join(',') +
      '{display:block!important}.tv2-wrap .cli-hdr{flex-direction:column;align-items:stretch}.tv2-wrap .cli-controls{gap:10px}.tv2-wrap .cli-seg{flex-wrap:wrap}.tv2-wrap .row2{grid-template-columns:1fr}.tv2-car-bar>*{flex:1 1 100%}.tv2-car-bar .cli-seg-btn{min-height:44px;flex:1 1 auto}.tv2-car-bar #tv2-car-xls{margin-left:0!important;min-height:44px!important}}';
    document.head.appendChild(css);
    PAGINAS.forEach(function (p) {
      if (el('pg-' + p[0])) return;
      var d = document.createElement('div');
      d.id = 'pg-' + p[0];
      d.className = 'page';
      d.innerHTML = '<div class="tv2-wrap"><div class="cli-hdr" style="margin-top:16px"><div><div class="cli-title">' + p[3] + '</div><div class="sec-s">' + p[4] + ' · dados até ' + (MA.dataFmt || '') + '</div></div>' +
        '<div class="cli-controls">' + filtros(p[0]) + '</div></div><div id="tv2-' + p[0] + '-corpo"></div></div>';
      ultima.parentNode.insertBefore(d, ultima.nextSibling);
      ultima = d;
    });
    // botões (desktop e mobile), depois do Intel. Mercado
    var bImm = document.querySelector('.topbar .np[onclick*="\'imm\'"]');
    var mImm = document.querySelector('.mob-nav2-btn[data-page="imm"]');
    var antD = bImm, antM = mImm;
    PAGINAS.forEach(function (p) {
      if (bImm && !document.querySelector('.topbar .np[onclick*="\'' + p[0] + '\'"]')) {
        var b = document.createElement('button');
        b.className = 'np'; b.setAttribute('onclick', "nav(this,'" + p[0] + "')"); b.textContent = p[1];
        antD.parentNode.insertBefore(b, antD.nextSibling); antD = b;
      }
      if (mImm && !document.querySelector('.mob-nav2-btn[data-page="' + p[0] + '"]')) {
        var m = document.createElement('button');
        m.className = 'mob-nav2-btn'; m.setAttribute('onclick', "mobNav2(this,'" + p[0] + "')"); m.setAttribute('data-page', p[0]); m.textContent = p[2];
        antM.parentNode.insertBefore(m, antM.nextSibling); antM = m;
      }
    });
    // subabas do Top Clientes (13/11/2026, pedido da Paula): a Carteira vira a primeira e a aberta por padrão (absorveu o
    // Ranking + Delta) e a Por Agência sai. Os painéis antigos ficam no HTML, ocultos: o script principal ainda referencia
    // os elementos deles (cliRenderRanking, cliRenderAgencia, exportação) e o index.html é regerado todo dia pelo Apps Script.
    var barra = document.querySelector('#pg-cli .cli-tab-bar');
    var painelIns = el('cli-panel-insights');
    if (barra && painelIns && !el('cli-panel-carteira')) {
      Array.prototype.slice.call(barra.querySelectorAll('.cli-tab')).forEach(function (b) {
        if (/cliSetTab\('(ranking|agencia)'/.test(b.getAttribute('onclick') || '')) barra.removeChild(b); else b.classList.remove('on');
      });
      var bt = document.createElement('button');
      bt.className = 'cli-tab on'; bt.textContent = '🗺️ Carteira'; bt.setAttribute('onclick', "cliSetTab('carteira',this)");
      barra.insertBefore(bt, barra.firstChild);
      var pn = document.createElement('div');
      pn.id = 'cli-panel-carteira';
      painelIns.parentNode.insertBefore(pn, painelIns.nextSibling);
      ['ranking', 'agencia', 'share', 'insights'].forEach(function (x) { var p = el('cli-panel-' + x); if (p) p.style.display = 'none'; });
    }
    return true;
  }
  if (!montarPaginas()) return;
  // celular: entram no menu "Mais" da barra inferior (trade_patch.js lê window.__tpmMaisExtra ao abrir)
  window.__tpmMaisExtra = PAGINAS.map(function (p) { return { id: p[0], rot: p[1].replace(/^\S+\s/, '') }; });
  // navegação: as abas novas não passam pelo initCharts do script principal
  // as abas novas não usam o mês do topo (têm filtro de período próprio): o seletor some enquanto elas estão abertas
  function seletorMes(mostrar) {
    ['mesSeletor', 'mobMesSel'].forEach(function (id) { var e = el(id); if (e) e.style.visibility = mostrar ? '' : 'hidden'; });
  }
  var initOrig = window.initCharts;
  window.initCharts = function (id, md) {
    seletorMes(!RENDER[id]);
    if (RENDER[id]) { window.__tv2Pagina = id; return RENDER[id](); }
    window.__tv2Pagina = null;
    return initOrig(id, md);
  };
  var mobOrig = window.buildMobContent;
  if (typeof mobOrig === 'function') window.buildMobContent = function (id, md) { if (RENDER[id]) return; return mobOrig(id, md); };
  // a Carteira tem período e base próprios: esconde a faixa de período e os filtros de parque/período do Ranking
  function controlesCli(mostrar) {
    ['cli-period-info'].forEach(function (id) { var e = el(id); if (e) e.style.visibility = mostrar ? '' : 'hidden'; });
    var c = document.querySelector('#pg-cli .cli-controls');
    if (c) Array.prototype.forEach.call(c.children, function (ch) { if (!/Exportar/.test(ch.textContent)) ch.style.display = mostrar ? '' : 'none'; });
  }
  var setTabOrig = window.cliSetTab;
  if (typeof setTabOrig === 'function') {
    window.cliSetTab = function (tab, btn) {
      var pn = el('cli-panel-carteira');
      if (tab === 'carteira') {
        document.querySelectorAll('.cli-tab').forEach(function (b) { b.classList.remove('on'); });
        btn.classList.add('on');
        ['ranking', 'agencia', 'share', 'insights'].forEach(function (x) { var p = el('cli-panel-' + x); if (p) p.style.display = 'none'; });
        pn.style.display = '';
        controlesCli(false);
        renderCarteira();
        return;
      }
      if (pn) pn.style.display = 'none';
      controlesCli(true);
      return setTabOrig(tab, btn);
    };
  }
  // Carteira é a subaba aberta por padrão: com ela aberta, todo re-render do Top Clientes (abrir a página, filtro de parque,
  // Bio, tema) redesenha a Carteira em vez do Ranking/Por Agência que o script principal chamaria
  var ativoOrig = window.cliRenderAtivo;
  if (typeof ativoOrig === 'function') {
    window.cliRenderAtivo = function () {
      var on = document.querySelector('#pg-cli .cli-tab.on');
      if (on && /cliSetTab\('carteira'/.test(on.getAttribute('onclick') || '')) { controlesCli(false); return renderCarteira(); }
      return ativoOrig.apply(this, arguments);
    };
    if (window.curPage === 'cli') window.cliRenderAtivo();
  }
  // ================================================================ base única do Trade (26/10/2026)
  // O painel APPAI/Escolar usava como "Trade" a soma dos dias sem a linha Extras (ex.: jan/26 18.475), enquanto
  // todas as outras abas usam o Trade oficial da linha "Parcial:" (18.673). Os % de APPAI e Escolar sobre o
  // Trade passam a usar o oficial, o mesmo número da aba do mês, do Acumulado e do Histórico.
  (function () {
    var pct = function (n, d) { return d > 0 ? Math.round(n / d * 1000) / 10 : 0; };
    var mudou = false;
    function alinhar(o, trade) {
      if (!o || typeof trade !== 'number' || o.trade === trade) return;
      o.trade = trade;
      if ('esc26' in o) { o.escShareTrade = pct(o.esc26, trade); o.appShareTrade = pct(o.app26, trade); }
      if ('escolas' in o) { o.escShareTrade = pct(o.escolas, trade); o.appShareTrade = pct(o.appai, trade); }
      mudou = true;
    }
    (D.meses || []).forEach(function (m, i) { if (m.escolarAppai) alinhar(m.escolarAppai.aqua, (D.hist26.aqua || [])[i]); });
    ((D.appaiEscolarHist || {}).serie || []).forEach(function (x) {
      var mm = /^(\w{3})\/26$/.exec(x.label || '');
      if (!mm) return;
      var i = MES.indexOf(mm[1]);
      if (i >= 0) alinhar(x.aqua, (D.hist26.aqua || [])[i]);
    });
    if (mudou) setTimeout(function () {
      try { if (typeof window.renderMes === 'function' && (!window.curPage || window.curPage === 'mar')) window.renderMes(window.mesSelecionado && window.mesSelecionado.aqua ? window.mesSelecionado : D.meses[IDX]); } catch (e) { }
    }, 400);
  })();

  // ================================================================ abas antigas: números que precisam bater (26/10/2026)
  (function () {
    var mudou = false;
    // (a) Escolar de jan/26: a linha "Parcial:" da planilha marca 0, mas os dias somam 85 (Paulo: vale 85).
    // Regra geral: quando a soma dos dias (escolarAppai) diverge do resumo do mês, vale a soma dos dias.
    (D.meses || []).forEach(function (m, i) {
      var e = m.escolarAppai && m.escolarAppai.aqua;
      if (!e || typeof e.esc26 !== 'number') return;
      var atual = (D.hist26.escolas_aqua || [])[i];
      if (typeof atual === 'number' && atual !== e.esc26) {
        var dif = e.esc26 - atual;
        D.hist26.escolas_aqua[i] = e.esc26;
        if (m.aqua) m.aqua.escolas = e.esc26;
        for (var j = i; j < D.meses.length; j++) { var a = D.meses[j].acum && D.meses[j].acum.aqua; if (a && typeof a.escolas === 'number') a.escolas += dif; }
        if (i === IDX && D.mesAtual && D.mesAtual.aqua) D.mesAtual.aqua.escolas = e.esc26;
        mudou = true;
      }
    });
    // (b) APPAI no Top 10 do mês: mesmo número da coluna APPAI da planilha (o ranking contava 2 bilhetes a mais)
    (D.meses || []).forEach(function (m, i) {
      var tp = m.topClientesPainel && m.topClientesPainel.aqua, ap = (D.hist26.appai_aqua || [])[i];
      if (!tp || typeof ap !== 'number' || !ap) return;
      tp.forEach(function (c) { if (c.n === 'APPAI' && c.v26 !== ap) { c.v26 = ap; if (c.v25) c.delta = Math.round((ap / c.v25 - 1) * 1000) / 10; mudou = true; } });
    });
    if (mudou) setTimeout(function () {
      try { if (typeof window.renderMes === 'function' && (!window.curPage || window.curPage === 'mar')) window.renderMes(window.mesSelecionado && window.mesSelecionado.aqua ? window.mesSelecionado : D.meses[IDX]); } catch (e) { }
    }, 450);

    var fmtN = function (v) { return v == null ? '-' : Math.round(v).toLocaleString('pt-BR'); };
    var fmtR = function (v) { return v == null ? '-' : 'R$ ' + (v / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' mil'; };
    var fmtP = function (v) { return v == null ? '-' : (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'; };
    function delta(a, b, pp) {
      if (a == null || b == null || (!pp && !b)) return '';
      var d = pp ? (a - b) * 100 : (a / b - 1) * 100;
      var t = Math.abs(d).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + (pp ? 'pp' : '%');
      return ' <span class="ae-cdelta ' + (d >= 0 ? 'up' : 'dn') + '">' + (d >= 0 ? '▲' : '▼') + t + '</span>';
    }
    // (c) Acumulado > Escolar: o mês em andamento comparava com o mesmo mês de 2025 INTEIRO (out: 2.815 x 2.649).
    // Agora o lado 2025 do mês corrente e do acumulado é o mesmo período (1 a 25/10/25), com receita do trade_extra.json.
    function escolarHist() {
      var tb = el('escolarHistTable');
      var tx = DADOS.extra;
      if (!tb || tb.dataset.tv2 === '1' || MA.isFechado || !tx || !tx.aquario) return;
      var e = MA.escolarAppai && MA.escolarAppai.aqua;
      if (!e) return;
      var dias = tx.aquario.dias || {}, pref = '2025-' + String(IDX + 1).padStart(2, '0') + '-';
      var p25 = { escV: 0, tradeV: 0, parqueV: 0 }, full25 = { escV: 0, tradeV: 0, parqueV: 0 }, ac25 = { escV: 0, tradeV: 0, parqueV: 0 };
      Object.keys(dias).forEach(function (ds) {
        if (ds.slice(0, 4) !== '2025') return;
        var v = dias[ds], mm = Number(ds.slice(5, 7)) - 1, dd = Number(ds.slice(8, 10));
        var ok = mm < IDX || (mm === IDX && dd <= DIA_ATUAL);
        if (ds.indexOf(pref) === 0) { full25.escV += v[1]; full25.tradeV += v[5]; full25.parqueV += v[7]; if (dd <= DIA_ATUAL) { p25.escV += v[1]; p25.tradeV += v[5]; p25.parqueV += v[7]; } }
        if (ok) { ac25.escV += v[1]; ac25.tradeV += v[5]; ac25.parqueV += v[7]; }
      });
      var esc25 = e.esc25, tr25 = MA.aqua.real25, pq25 = MA.aqua.par25;
      var escAc25 = 0, trAc25 = 0, pqAc25 = 0;
      for (var i = 0; i <= IDX; i++) {
        var ei = D.meses[i].escolarAppai && D.meses[i].escolarAppai.aqua;
        escAc25 += ei ? (ei.esc25 || 0) : 0; trAc25 += D.meses[i].aqua.real25 || 0; pqAc25 += D.meses[i].aqua.par25 || 0;
      }
      var col = IDX + 1, colAc = tb.querySelectorAll('thead th').length - 1;
      var linhas = tb.querySelectorAll('tbody tr');
      function poe(r, c, v26txt, v25, v26, pp, fmt) {
        var td = linhas[r] && linhas[r].children[c]; if (!td) return;
        var c25 = td.querySelector('.ae-c25'); if (!c25) return;
        c25.innerHTML = fmt(v25) + delta(v26, v25, pp);
        c25.title = '2025 no mesmo período (até ' + String(DIA_ATUAL).padStart(2, '0') + '/' + String(IDX + 1).padStart(2, '0') + ')';
      }
      function num(td) { var t = td && td.querySelector('.ae-c26'); return t ? t.textContent : ''; }
      function pn(t) { return Number(String(t).replace(/[^\d,]/g, '').replace(',', '.')) || 0; }
      // valores de 2026 que já estão na tabela (mesma base do resto da aba)
      var esc26 = e.esc26, escAc26 = pn(num(linhas[0].children[colAc]));
      var rec26 = pn(num(linhas[3].children[col])) * 1000, recAc26 = pn(num(linhas[3].children[colAc])) * 1000;
      var shT26 = pn(num(linhas[1].children[col])) / 100, shP26 = pn(num(linhas[2].children[col])) / 100;
      var shTAc26 = pn(num(linhas[1].children[colAc])) / 100, shPAc26 = pn(num(linhas[2].children[colAc])) / 100;
      var rT26 = pn(num(linhas[4].children[col])) / 100, rP26 = pn(num(linhas[5].children[col])) / 100;
      var rTAc26 = pn(num(linhas[4].children[colAc])) / 100, rPAc26 = pn(num(linhas[5].children[colAc])) / 100;
      // mês corrente
      poe(0, col, '', esc25, esc26, false, fmtN);
      poe(1, col, '', tr25 ? esc25 / tr25 : null, shT26, true, fmtP);
      poe(2, col, '', pq25 ? esc25 / pq25 : null, shP26, true, fmtP);
      poe(3, col, '', p25.escV, rec26, false, fmtR);
      poe(4, col, '', p25.tradeV ? p25.escV / p25.tradeV : null, rT26, true, fmtP);
      poe(5, col, '', p25.parqueV ? p25.escV / p25.parqueV : null, rP26, true, fmtP);
      // acumulado (jan até o mesmo dia)
      poe(0, colAc, '', escAc25, escAc26, false, fmtN);
      poe(1, colAc, '', trAc25 ? escAc25 / trAc25 : null, shTAc26, true, fmtP);
      poe(2, colAc, '', pqAc25 ? escAc25 / pqAc25 : null, shPAc26, true, fmtP);
      poe(3, colAc, '', ac25.escV, recAc26, false, fmtR);
      poe(4, colAc, '', ac25.tradeV ? ac25.escV / ac25.tradeV : null, rTAc26, true, fmtP);
      poe(5, colAc, '', ac25.parqueV ? ac25.escV / ac25.parqueV : null, rPAc26, true, fmtP);
      tb.dataset.tv2 = '1';
      var th = tb.querySelectorAll('thead th')[col];
      if (th && th.textContent.indexOf('*') < 0) th.textContent = th.textContent + '*';
      if (!el('tv2-esc-nota')) {
        var n = document.createElement('div');
        n.id = 'tv2-esc-nota'; n.className = 'cc-s'; n.style.margin = '6px 0 0';
        n.textContent = '* ' + MES[IDX] + '/26 parcial até ' + String(DIA_ATUAL).padStart(2, '0') + '/' + String(IDX + 1).padStart(2, '0') + ': o lado 2025 deste mês e do Acumulado é o mesmo período de 2025, não o mês inteiro.';
        tb.parentNode.insertBefore(n, tb.nextSibling);
      }
    }
    // (d) Histórico: o card de 2025 vinha do "Consolidado 2025" (AquaRio 123.879) e o bloco abaixo do Parcial
    // (125.158). O card passa a usar o mesmo total do bloco; o Parque 2025 do bloco passa a ser o ano inteiro.
    function historico() {
      var row = el('rowHist25');
      if (!row) return;
      parque25Hist();
      if (row.dataset.tv2 === '1') return;
      var soma = function (a) { return (a || []).reduce(function (s, v) { return s + (typeof v === 'number' ? v : 0); }, 0); };
      var t25 = { aqua: 0, pai: 0 };
      ['aqua', 'pai'].forEach(function (k) { for (var i = 0; i < 12; i++) t25[k] += i < IDX && D.meses[i] ? (D.meses[i][k].real25 || 0) : ((D.hist25[k] || [])[i] || 0); });
      var t24 = { aqua: soma(D.hist24.aqua), pai: soma(D.hist24.pai) };
      var cards = row.querySelectorAll('.acum-card');
      [['aqua', 0], ['pai', 2]].forEach(function (x) {
        var c = cards[x[1]]; if (!c) return;
        var v = c.querySelector('.acum-v26'), m = c.querySelector('.acum-v25'), d = c.querySelector('.acum-delta');
        var meta = m ? pn(m.textContent.split('·')[0]) : 0;
        if (v) v.textContent = fmtN(t25[x[0]]);
        if (m && meta) { var dm = t25[x[0]] / meta - 1; m.textContent = 'Meta: ' + fmtN(meta) + ' · ' + (dm >= 0 ? '▲ ' : '▼ ') + Math.abs(dm * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + '%'; }
        if (d && t24[x[0]]) { var d4 = t25[x[0]] / t24[x[0]] - 1; d.className = 'acum-delta ' + (d4 >= 0 ? 'up' : 'dn'); d.textContent = (d4 >= 0 ? '▲' : '▼') + ' vs 2024: ' + (d4 >= 0 ? '+' : '-') + Math.abs(d4 * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + '%'; }
      });
      var tot = cards[3];
      if (tot) {
        var tv = tot.querySelector('.acum-v26'), tm = tot.querySelector('.acum-v25'), td = tot.querySelector('.acum-delta');
        var tt = t25.aqua + t25.pai, tmeta = tm ? pn(tm.textContent.split('·')[0]) : 0, t4 = t24.aqua + t24.pai;
        if (tv) tv.textContent = fmtN(tt);
        if (tm && tmeta) { var dm2 = tt / tmeta - 1; tm.textContent = 'Meta: ' + fmtN(tmeta) + ' · ' + (dm2 >= 0 ? '▲ ' : '▼ ') + Math.abs(dm2 * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + '%'; }
        if (td && t4) { var d5 = tt / t4 - 1; td.className = 'acum-delta ' + (d5 >= 0 ? 'up' : 'dn'); td.textContent = (d5 >= 0 ? '▲' : '▼') + ' vs 2024: ' + (d5 >= 0 ? '+' : '-') + Math.abs(d5 * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + '%'; }
      }
      row.dataset.tv2 = '1';
    }
    // Parque 2025 do bloco: ano inteiro (Histórico do Dash de Performance), assim que o JSON chegar
    function parque25Hist() {
      var p25 = DADOS.ind && DADOS.ind.parque2025;
      if (p25) [['hkpi_aqua', 'AquaRio'], ['hkpi_pai', 'Paineiras']].forEach(function (x) {
        var box = el(x[0]); if (!box) return;
        var tot25 = Object.keys(p25[x[1]] || {}).reduce(function (s, k) { return s + p25[x[1]][k]; }, 0);
        box.querySelectorAll('.hist-kpi-yr').forEach(function (y) {
          var tag = y.querySelector('.hist-kpi-tag');
          if (!tag || tag.textContent.trim() !== '2025') return;
          var p = Array.prototype.filter.call(y.querySelectorAll('.hist-kpi-p'), function (z) { return /Parque/.test(z.textContent); })[0];
          if (p && tot25 && p.textContent.indexOf('*') >= 0) { p.innerHTML = 'Parque: <strong>' + fmtN(tot25) + '</strong>'; p.removeAttribute('title'); }
        });
        Array.prototype.forEach.call(box.querySelectorAll('*'), function (z) { if (z.children.length === 0 && /^\* Parque 2025/.test(z.textContent.trim())) z.style.display = 'none'; });
      });
    }
    function pn(t) { return Number(String(t).replace(/[^\d,]/g, '').replace(',', '.')) || 0; }
    // (e) textos: "Â·" quebrado, "feriado(s)", subtítulos que ainda citam o BioParque
    function textos(raiz) {
      var w = document.createTreeWalker(raiz || document.body, NodeFilter.SHOW_TEXT, null);
      var n;
      while ((n = w.nextNode())) {
        var t = n.nodeValue, o = t;
        if (t.indexOf('Â') >= 0) t = t.replace(/Â·/g, '·').replace(/Â /g, ' ');
        if (t.indexOf('(s)') >= 0) t = t.replace(/\b1 feriado\(s\)/g, '1 feriado').replace(/feriado\(s\)/g, 'feriados');
        if (t.indexOf(' -- ') >= 0) t = t.replace(/ -- /g, ' · ');
        if (/BioParque e AquaRio|AquaRio e BioParque/.test(t)) t = t.replace(/BioParque e AquaRio|AquaRio e BioParque/g, 'AquaRio');
        if (t !== o) n.nodeValue = t;
      }
    }
    var tm = null;
    function passar() {
      tm = null;
      try { escolarHist(); historico(); textos(document.querySelector('.page.on') || document.body); } catch (e) { if (window.console) console.warn('[trade_v2 abas antigas]', e); }
    }
    new MutationObserver(function () { if (!tm) tm = setTimeout(passar, 250); }).observe(document.body, { childList: true, subtree: true });
    window.__tv2Passar = passar;
    promessa.then(passar);
  })();

  // ================================================================ UX (26/10/2026, leitura do agente de UX)
  (function () {
    var css = document.createElement('style');
    css.textContent = [
      // contraste do texto secundário (3,6:1 -> ~5,5:1) e rótulos legíveis
      ':root:not([data-theme="dark"]){--muted:#4F6B7D}',
      '.cli-kpi-label,.acum-label,.tb-l,.hist-kpi-tag,.hs-l{font-size:10.5px!important}',
      '.cc-s,.sec-s,.cli-kpi-sub{font-size:11px}',
      // faixa escura da aba do mês: repetia Total, OBZ e Projeção do topo; fica só a Receita
      '#pg-mar .total-bar .tb-div{display:none}',
      // BioParque saiu do grupo em ago/26: some o botão de ocultar/mostrar
      '#bioGlobalToggleDesktop,#bioGlobalToggleMob{display:none!important}',
      // previsão do tempo: 7 dias em vez de 16
      '#pvWeatherBody .pv-weather-days > :nth-child(n+8){display:none}',
      // eventos do mês: 3 visíveis, o resto atrás do botão
      '.tv2-ev-fechado > :nth-child(n+4){display:none}',
      '.tv2-ev-mais{margin-top:6px;background:none;border:1px solid var(--border);border-radius:8px;padding:5px 12px;font-family:inherit;font-size:11px;font-weight:600;color:var(--aqua);cursor:pointer}',
      // tema escuro: linha Total da tabela sem o fundo marrom
      'html[data-theme="dark"] .pktbl-total{background:#1d252c!important}'
    ].join('\n');
    document.head.appendChild(css);
    function faixa() {
      var bar = document.querySelector('#pg-mar .total-bar');
      if (!bar) return;
      ['tot_real', 'tot_obz', 'tot_proj'].forEach(function (id) { var v = el(id); var it = v && v.closest('.tb-i'); if (it) it.style.display = 'none'; });
    }
    function eventos() {
      document.querySelectorAll('#pg-mar .ctx-list').forEach(function (l) {
        if (l.children.length <= 4 || l.dataset.tv2) return;
        l.dataset.tv2 = '1';
        l.classList.add('tv2-ev-fechado');
        var b = document.createElement('button');
        b.className = 'tv2-ev-mais'; b.textContent = 'Ver todos os ' + l.children.length + ' eventos';
        b.onclick = function () { var f = l.classList.toggle('tv2-ev-fechado'); b.textContent = f ? 'Ver todos os ' + l.children.length + ' eventos' : 'Mostrar só os 3 primeiros'; };
        l.parentNode.insertBefore(b, l.nextSibling);
      });
    }
    // Top Clientes, "vs Últimos N meses": com o mês corrente parcial, a janela atual tinha menos dias que a
    // anterior (ago a 25/out x mai a jul). Agora as duas janelas usam só meses fechados (jul a set x abr a jun).
    var perOrig = window.cliGetPeriodo;
    if (typeof perOrig === 'function') {
      window.cliGetPeriodo = function () {
        var r = perOrig.apply(this, arguments);
        try {
          if (!r || !r.cur || !r.cur.length || r.yoy || ['1m', '3m', '6m', '12m'].indexOf(window.cliPeriodo) < 0) return r;
          var ult = r.cur[r.cur.length - 1];
          if (!ult || ult.label !== MA.label || MA.isFechado) return r;
          var meses = (D.meses2025 || []).concat(D.meses || []).filter(function (m) { return m.clientes && m.clientes.length; });
          var anc = meses.indexOf(ult) - 1, n = r.n;
          if (anc < 0) return r;
          var cur = meses.slice(Math.max(0, anc - n + 1), anc + 1);
          var prev = anc >= n ? meses.slice(Math.max(0, anc - n * 2 + 1), anc - n + 1) : [];
          var lbl = function (a) { return a.length === 1 ? a[0].label : a[0].label + ' → ' + a[a.length - 1].label; };
          r.cur = cur; r.prev = prev; r.curLabel = lbl(cur) + ' (meses fechados)'; r.prevLabel = prev.length ? lbl(prev) : '-';
          if (typeof cliGetEquiv2025 === 'function') { r.equiv2025 = cliGetEquiv2025(cur); if (typeof cliEquiv2025Label === 'function') r.equiv2025Label = cliEquiv2025Label(r.equiv2025); }
        } catch (e) { }
        return r;
      };
    }
    var t = null;
    new MutationObserver(function () { if (!t) t = setTimeout(function () { t = null; try { faixa(); eventos(); } catch (e) { } }, 250); }).observe(document.body, { childList: true, subtree: true });
    faixa(); eventos();
  })();

  // ================================================================ menu em 4 seções (26/10/2026, leitura de UX)
  // 10 abas soltas no topo viraram 4 seções com submenu. Os botões originais continuam no HTML (escondidos),
  // e cada item do submenu clica no botão original: nav(), initCharts e o resto do script não mudam.
  (function () {
    var SECOES = [
      ['res', 'Resultado', [['mar', '📅 Mês'], ['acum', '📊 Acumulado'], ['obz', '🎯 OBZ'], ['esc', '🎒 Escolas - Trade'], ['hist', '📈 Histórico']]],
      ['cli', 'Clientes', [['cli', '🏆 Top Clientes'], ['op', '💡 Oportunidades'], ['canc', '🚫 Cancelamento']]],
      ['mer', 'Mercado', [['share', '🔄 Share Trade'], ['imm', '🗻 Intel. Mercado'], ['ori', '🌎 Origem'], ['cup', '🎟️ Cupons']]],
      ['par', 'Parques', [['ind', '🏞️ Indicadores Parques'], ['tres', '⛵ Três Pescadores']]]
    ];
    var topo = document.querySelector('.topbar');
    var orig = function (id) { return document.querySelector('.topbar .np[onclick*="\'' + id + '\'"]:not(.tv2-sec)'); };
    if (!topo || !orig('mar')) return;
    var css = document.createElement('style');
    css.textContent = [
      '.topbar .np:not(.tv2-sec){display:none!important}',
      '.tv2-sec{display:inline-flex;align-items:center;gap:5px}',
      '.tv2-sec small{opacity:.75;font-weight:500}',
      '.tv2-menu{position:fixed;z-index:400;background:var(--white);border:1px solid var(--border);border-radius:10px;box-shadow:0 10px 28px rgba(0,0,0,.18);padding:6px;min-width:190px;display:none}',
      '.tv2-menu.aberto{display:block}',
      '.tv2-menu button{display:block;width:100%;text-align:left;background:none;border:none;border-radius:7px;padding:9px 12px;font-family:inherit;font-size:12.5px;font-weight:600;color:var(--text);cursor:pointer}',
      '.tv2-menu button:hover{background:var(--aqua-pale)}',
      '.tv2-menu button.on{color:var(--aqua);background:var(--aqua-pale)}'
    ].join('\n');
    document.head.appendChild(css);
    var menu = document.createElement('div');
    menu.className = 'tv2-menu';
    document.body.appendChild(menu);
    var ancora = orig('mar'), botoes = {};
    SECOES.forEach(function (s) {
      var b = document.createElement('button');
      b.className = 'np tv2-sec'; b.type = 'button'; b.setAttribute('data-sec', s[0]);
      ancora.parentNode.insertBefore(b, ancora);
      botoes[s[0]] = b;
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (s[2].length === 1) { fechar(); orig(s[2][0][0]).click(); return; }
        if (menu.classList.contains('aberto') && menu.dataset.sec === s[0]) { fechar(); return; }
        var cur = window.curPage;
        menu.innerHTML = s[2].map(function (it) {
          var rot = it[1] + (it[0] === 'mar' && el('navMesLabel') ? ' · ' + el('navMesLabel').textContent : '');
          return '<button type="button" data-ir="' + it[0] + '" class="' + (it[0] === cur ? 'on' : '') + '">' + rot + '</button>';
        }).join('');
        menu.querySelectorAll('[data-ir]').forEach(function (x) { x.onclick = function () { fechar(); orig(x.getAttribute('data-ir')).click(); }; });
        var r = b.getBoundingClientRect();
        menu.style.left = Math.min(r.left, window.innerWidth - 210) + 'px'; menu.style.top = (r.bottom + 6) + 'px';
        menu.dataset.sec = s[0];
        menu.classList.add('aberto');
      });
    });
    function fechar() { menu.classList.remove('aberto'); }
    document.addEventListener('click', function (e) { if (!e.target.closest('.tv2-menu')) fechar(); });
    window.addEventListener('scroll', fechar, { passive: true });
    function secaoDe(id) { return SECOES.filter(function (s) { return s[2].some(function (it) { return it[0] === id; }); })[0]; }
    function rotular(id) {
      var cur = id || window.curPage || 'mar';
      SECOES.forEach(function (s) {
        var b = botoes[s[0]], ativo = s[2].some(function (it) { return it[0] === cur; });
        var item = ativo ? s[2].filter(function (it) { return it[0] === cur; })[0] : null;
        b.innerHTML = s[1] + (ativo && s[2].length > 1 ? ' <small>· ' + item[1].replace(/^\S+\s/, '') + '</small>' : '') + (s[2].length > 1 ? ' ▾' : '');
        b.classList.toggle('on', ativo);
      });
    }
    // o indicador deslizante passa a marcar a seção (o botão original está escondido)
    var slideOrig = window._slideIndicator;
    if (typeof slideOrig === 'function') {
      window._slideIndicator = function (slider, btn) {
        if (slider && slider.id === 'navSlider') {
          var m = btn && !btn.classList.contains('tv2-sec') && /'(\w+)'/.exec(btn.getAttribute('onclick') || '');
          var id = m ? m[1] : (window.curPage || 'mar');
          rotular(id);
          var s = secaoDe(id);
          if (s) btn = botoes[s[0]];
        }
        return slideOrig(slider, btn);
      };
    }
    rotular();
    setTimeout(function () { window._slideIndicator(el('navSlider'), null); }, 200);
  })();

  // ================================================================ indicador do menu (26/10/2026)
  // O sublinhado do menu do topo ficava torto: ele é posicionado no clique, mas logo depois a página nova
  // muda de altura, a barra de rolagem vertical aparece/some e os botões (alinhados à direita da marca)
  // andam ~15px; as fontes carregando depois também mudam a largura dos botões. Agora a calha da barra
  // de rolagem fica sempre reservada e o indicador é recalculado sempre que o topo ou um botão muda.
  (function () {
    var st = document.createElement('style');
    st.textContent = 'html{scrollbar-gutter:stable}';
    document.head.appendChild(st);
    function ajustar() {
      if (typeof _slideIndicator !== 'function') return;
      _slideIndicator(el('navSlider'), document.querySelector('.topbar .np.on'));
      var mb = document.querySelector('.mob-nav2-btn.on');
      if (mb) _slideIndicator(el('mobNav2Slider'), mb);
    }
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(ajustar);
      var tb = document.querySelector('.topbar');
      if (tb) ro.observe(tb);
      document.querySelectorAll('.topbar .np').forEach(function (b) { ro.observe(b); });
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajustar);
    window.addEventListener('load', ajustar);
    document.addEventListener('click', function (e) { if (e.target.closest('.np, .mob-nav2-btn')) { setTimeout(ajustar, 120); setTimeout(ajustar, 450); } }, true);
    setTimeout(ajustar, 300);
  })();

  // ================================================================ "Faltam para a meta" na aba do mês (26/10/2026)
  // Os cards "A captar AquaRio / Paineiras" ficavam espremidos na barra de totais e mostravam "0" e "-990/dia"
  // quando a meta já tinha sido batida. Viram cards próprios: quanto falta e o ritmo por dia nos dias restantes,
  // ou "Meta batida" com quanto ficou acima.
  (function () {
    var css = document.createElement('style');
    css.textContent = '.tv2-faltam{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin:14px 0}' +
      '.tv2-fc{background:var(--white);border:1px solid var(--border);border-left:4px solid var(--c);border-radius:12px;padding:14px 18px}' +
      '.tv2-fc-l{font-size:10px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:var(--c)}' +
      '.tv2-fc-v{font-family:"Bebas Neue",sans-serif;font-size:32px;line-height:1.05;color:var(--text);margin-top:4px}' +
      '.tv2-fc-p{display:inline-block;margin-top:6px;padding:3px 10px;border-radius:8px;font-size:11.5px;font-weight:700;background:var(--cp);color:var(--c)}' +
      '.tv2-fc-s{font-size:10.5px;color:var(--muted);margin-top:6px}' +
      '.tv2-fc.ok .tv2-fc-v{color:var(--up)}';
    document.head.appendChild(css);
    function mesSel() {
      var m = (typeof mesSelecionado === 'object' && mesSelecionado && mesSelecionado.aqua) ? mesSelecionado : null;
      return m || D.meses[IDX] || D.mesAtual;
    }
    function render() {
      var bar = document.querySelector('#pg-mar .total-bar');
      if (!bar) return;
      ['aqua_saldo', 'pai_saldo', 'bio_saldo'].forEach(function (id) {
        var v = el(id); if (!v) return;
        var it = v.closest('.tb-i'); if (it) it.style.display = 'none';
        var p = it && it.previousElementSibling; if (p && p.classList.contains('tb-div')) p.style.display = 'none';
      });
      var box = el('tv2-faltam');
      if (!box) { box = document.createElement('div'); box.id = 'tv2-faltam'; box.className = 'tv2-faltam'; bar.parentNode.insertBefore(box, bar.nextSibling); }
      var m = mesSel(), fechado = !!m.isFechado;
      var dias = fechado ? 0 : Number(m.diasRestantes != null ? m.diasRestantes : (D.mesAtual || {}).diasRestantes) || 0;
      var pq = [['AquaRio', m.aqua, '#005F8E', 'var(--aqua-pale)'], ['Paineiras', m.pai, '#2D6A2B', 'var(--pai-pale)']];
      if (window._bioAtivo && m.bio && m.bio.obz) pq.push(['BioParque', m.bio, '#C25A00', 'var(--bio-pale)']);
      box.innerHTML = pq.map(function (x) {
        var d = x[1] || {}, meta = d.obz || 0, real = d.real26 || 0, falta = meta - real;
        var head, val, pillTxt, sub, ok = falta <= 0;
        if (!meta) { head = x[0] + ' · sem meta'; val = '-'; pillTxt = 'meta OBZ não cadastrada'; sub = ''; }
        else if (ok) { head = x[0] + ' · meta atingida'; val = 'Meta batida'; pillTxt = '+' + nf(-falta) + ' acima da meta'; sub = nf(real) + ' de ' + nf(meta) + ' (' + pf(real / meta) + ')'; }
        else if (fechado) { head = x[0] + ' · faltaram para a meta'; val = nf(falta); pillTxt = 'mês fechado'; sub = nf(real) + ' de ' + nf(meta) + ' (' + pf(real / meta) + ')'; }
        else { head = x[0] + ' · faltam para a meta'; val = nf(falta); pillTxt = dias ? nf(falta / dias) + '/dia · ' + dias + ' dias restantes' : 'último dia'; sub = nf(real) + ' de ' + nf(meta) + ' (' + pf(real / meta) + ')'; }
        return '<div class="tv2-fc' + (ok && meta ? ' ok' : '') + '" style="--c:' + x[2] + ';--cp:' + x[3] + '"><div class="tv2-fc-l">' + head + '</div><div class="tv2-fc-v">' + val + '</div>' +
          '<div class="tv2-fc-p">' + pillTxt + '</div>' + (sub ? '<div class="tv2-fc-s">' + sub + '</div>' : '') + '</div>';
      }).join('');
    }
    // celular: o card do parque mostra "A captar" com valor negativo quando a meta foi batida
    function mobile() {
      var m = mesSel();
      document.querySelectorAll('.mob-pk-stat-l').forEach(function (l) {
        if (l.textContent.trim() !== 'A captar') return;
        var v = l.nextElementSibling, d = v && v.nextElementSibling;
        var card = l.closest('.mob-pk') || l.parentNode.parentNode.parentNode;
        var txt = card ? card.textContent : '';
        var pk = /AquaRio/i.test(txt) ? m.aqua : /Paineiras/i.test(txt) ? m.pai : /BioParque/i.test(txt) ? m.bio : null;
        if (!pk || !pk.obz) { l.textContent = 'Faltam p/ meta'; return; }
        var falta = pk.obz - (pk.real26 || 0);
        if (falta <= 0) {
          l.textContent = 'Meta batida';
          if (v) { v.textContent = '+' + nf(-falta); v.style.color = 'var(--up)'; }
          if (d) d.textContent = 'acima da meta';
        } else {
          l.textContent = 'Faltam p/ meta';
          if (v) v.textContent = nf(falta);
        }
      });
    }
    var t = null;
    function agendar() { if (t) return; t = setTimeout(function () { t = null; try { render(); mobile(); } catch (e) { if (window.console) console.warn('[trade_v2 faltam]', e); } }, 60); }
    var alvo = el('aqua_saldo');
    if (alvo) new MutationObserver(agendar).observe(alvo, { childList: true, characterData: true, subtree: true });
    var pgMar = el('pg-mar');
    if (pgMar) new MutationObserver(function () {
      var tem = Array.prototype.some.call(pgMar.querySelectorAll('.mob-pk-stat-l'), function (l) { return l.textContent.trim() === 'A captar'; });
      if (tem) mobile(); // só troca texto quando ainda existe "A captar": não dispara de novo
    }).observe(pgMar, { childList: true, subtree: true });
    agendar();
  })();

  // tema: redesenha a aba aberta (cores dos eixos)
  var temaOrig = window.toggleTheme;
  if (typeof temaOrig === 'function') window.toggleTheme = function () { var r = temaOrig.apply(this, arguments); if (window.__tv2Pagina) RENDER[window.__tv2Pagina](); return r; };
  // ================================================================ SO MESES FECHADOS (01/12/2026, pedido do Paulo)
  // Botao no topo: os graficos mensais de todas as abas passam a mostrar so ate o ultimo mes fechado (sem o mes vigente, que quase
  // sempre esta parcial, nem os meses futuros). Pensado para o recorte das apresentacoes. Vale para o grafico que tem rotulos de
  // mes (Jan, Nov/26, Dez*, "Nov,Paineiras"...): o mes entra ou sai de TODAS as series do grafico (inclusive o ano anterior no
  // comparativo, para nao sobrar um mes sozinho). Numeros de cartoes e tabelas nao mudam.
  var FECHADO = { on: false };
  var MES_ABR = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var RX_MES = /^(jan(?:eiro)?|fev(?:ereiro)?|mar(?:ço|co)?|abr(?:il)?|mai(?:o)?|jun(?:ho)?|jul(?:ho)?|ago(?:sto)?|set(?:embro)?|out(?:ubro)?|nov(?:embro)?|dez(?:embro)?)\.?(?:[\/ ]?'?(\d{4}|\d{2}))?\*?(?:\s*[,·\-].*)?$/i;
  function mesDoRotulo(l) {
    var m = RX_MES.exec(String(l == null ? '' : l).replace(/\n/g, ' ').trim());
    if (!m) return null;
    var y = m[2] ? (m[2].length === 2 ? 2000 + Number(m[2]) : Number(m[2])) : 2026;
    return y * 12 + MES_ABR.indexOf(m[1].toLowerCase().slice(0, 3));
  }
  // ultimo mes fechado de 2026 (0-11): maior mesIdx marcado como fechado
  function ultimoFechado() {
    var u = -1;
    (D.meses || []).forEach(function (m) { if (m.isFechado && typeof m.mesIdx === 'number' && m.mesIdx > u) u = m.mesIdx; });
    return u;
  }
  function mesmaCopia(d, ant) {
    // os dados do grafico ainda sao os que o plugin gravou da ultima vez? (se o app trocou os dados, recaptura o original)
    if (!ant || d.labels !== ant.labels || d.datasets.length !== ant.refs.length) return false;
    return d.datasets.every(function (ds, i) { return ds.data === ant.refs[i]; });
  }
  var PLUGIN_FECHADO = {
    id: 'tvFechado',
    beforeUpdate: function (chart) {
      var d = chart.config.data;
      if (!d || !d.labels || !d.datasets) return;
      if (!mesmaCopia(d, chart.$tvUlt)) {
        var n = d.labels.length;
        chart.$tvOrig = { labels: d.labels.slice(), ds: d.datasets.map(function (ds) {
          var o = { data: (ds.data || []).slice() };
          Object.keys(ds).forEach(function (k) { if (k !== 'data' && Array.isArray(ds[k]) && ds[k].length === n) o[k] = ds[k].slice(); });
          return o;
        }) };
      }
      var og = chart.$tvOrig, n0 = og.labels.length, limite = 2026 * 12 + ultimoFechado(), keep = null;
      if (FECHADO.on && ultimoFechado() >= 0) {
        var temMes = false;
        keep = og.labels.map(function (l) { var m = mesDoRotulo(l); if (m != null) temMes = true; return m == null || m <= limite; });
        if (!temMes || keep.every(Boolean)) keep = null;
      }
      var sel = function (arr) { return keep ? arr.filter(function (_, i) { return keep[i]; }) : arr.slice(); };
      d.labels = sel(og.labels);
      d.datasets.forEach(function (ds, i) {
        var o = og.ds[i]; if (!o) return;
        Object.keys(o).forEach(function (k) { ds[k] = sel(o[k]); });
      });
      chart.$tvUlt = { labels: d.labels, refs: d.datasets.map(function (ds) { return ds.data; }) };
    }
  };
  if (typeof Chart !== 'undefined' && Chart.register) Chart.register(PLUGIN_FECHADO);
  function rotuloFechado(mobile) {
    var u = ultimoFechado();
    return mobile ? 'Fechados' : (FECHADO.on && u >= 0 ? 'Só meses fechados (até ' + MES[u] + '/26)' : 'Só meses fechados');
  }
  function aplicarFechado() {
    ['tv-fechado-d', 'tv-fechado-m'].forEach(function (id) {
      var b = el(id); if (!b) return;
      b.classList.toggle('on', FECHADO.on); b.setAttribute('aria-pressed', FECHADO.on ? 'true' : 'false');
      b.textContent = rotuloFechado(id === 'tv-fechado-m');
      b.title = FECHADO.on ? 'Gráficos mensais mostram só até o último mês fechado. Clique para voltar a mostrar o mês em andamento.'
        : 'Clique para os gráficos mensais mostrarem só até o último mês fechado (sem o mês em andamento).';
    });
    Object.keys(Chart.instances || {}).forEach(function (k) { try { Chart.instances[k].update(); } catch (e) { } });
  }
  (function () {
    var css = document.createElement('style');
    css.textContent = '.tv-fechado{padding:4px 12px;border-radius:14px;font-size:10.5px;font-weight:700;cursor:pointer;border:1.5px solid rgba(255,255,255,.35);color:rgba(255,255,255,.85);background:transparent;white-space:nowrap;font-family:inherit}' +
      '.tv-fechado:hover{border-color:#E8A820;color:#fff}.tv-fechado.on{background:#E8A820;border-color:#E8A820;color:#3b2a00}.tv-fechado.mob{font-size:9.5px;padding:4px 9px}' +
      '@media print{.tv-fechado{display:none!important}}';
    document.head.appendChild(css);
    function criar(id, mob) {
      var b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'tv-fechado' + (mob ? ' mob' : '');
      b.onclick = function () { FECHADO.on = !FECHADO.on; aplicarFechado(); };
      return b;
    }
    var sel = el('mesSeletor');
    if (sel && sel.parentNode && !el('tv-fechado-d')) sel.parentNode.insertBefore(criar('tv-fechado-d', false), sel);
    var tt = el('themeToggleMob');
    if (tt && tt.parentNode && !el('tv-fechado-m')) tt.parentNode.insertBefore(criar('tv-fechado-m', true), tt);
    aplicarFechado();
  })();

  window.__tv2 = { render: RENDER, dados: DADOS, promessa: promessa, carteira: carteira };
})();
