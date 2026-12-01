/*
 * Faro Energy · Módulo 3: usinas, assinantes e rateio de créditos (aba "Usinas e assinantes").
 * Tabelas: fe_usinas, fe_assinantes, fe_rateios e a visão fe_ocupacao (sql/03-usinas-assinantes-rateio.sql).
 * Cálculos de ocupação, sugestão de rateio e CSV: rateio.js (window.FaroRateio).
 * Depende do index.html (sb, DEMO, esc, titulo, fmtCnpj, num, toast) e do crm.js (window.FE_CRM).
 */
(function () {
  'use strict';
  var R = window.FaroRateio;
  var USINAS = [], ASSIN = [], RATEIOS = [], SEL = null, ATIVA = false;
  var ST_A = { pendente: ['Pendente', 'sol'], ativo: ['Ativo', 'verde'], suspenso: ['Suspenso', 'alerta'], encerrado: ['Encerrado', ''] };
  var ST_R = { rascunho: ['Rascunho', ''], enviado: ['Enviado', 'sol'], aprovado: ['Aprovado', 'verde'], recusado: ['Recusado', 'alerta'] };
  var MOD = { compartilhada: 'Geração compartilhada', autoconsumo_remoto: 'Autoconsumo remoto', condominio: 'Condomínio' };
  var fmtData = function (d) { return d ? String(d).slice(0, 10).split('-').reverse().join('/') : ''; };
  var n2 = function (v, d) { return (+v || 0).toLocaleString('pt-BR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); };
  var hojeIso = function () { return new Date().toISOString().slice(0, 10); };
  var proxComp = function () { var d = new Date(); d.setMonth(d.getMonth() + 1); return d.toISOString().slice(0, 7); };
  function ok(r) { if (r.error) throw r.error; return r.data; }
  function erroAmigavel(e) { var m = (e && (e.message || e.details)) || String(e); return /acima de 100/i.test(m) ? 'O rateio passaria de 100% da usina. Diminua outro assinante antes.' : /duplicate|unique/i.test(m) ? 'Esta UC já está em uma usina (ativa, pendente ou suspensa).' : m; }

  /* ===================== armazenamento ===================== */
  var LS = { get: function (k, pad) { try { return JSON.parse(localStorage.getItem('fe_demo_' + k)) || pad; } catch (e) { return pad; } }, set: function (k, v) { localStorage.setItem('fe_demo_' + k, JSON.stringify(v)); } };
  var db = {
    carregar: function () {
      if (DEMO) {
        USINAS = LS.get('usinas', null);
        if (!USINAS) { // exemplo fictício para a demonstração
          USINAS = [{ id: 1, nome: 'Usina Solar Exemplo Norte', distribuidora_uf: 'PE', distribuidora: 'Neoenergia', uc_geradora: 'UG-EXEMPLO-01', modalidade: 'compartilhada', potencia_kwp: 1200, geracao_esperada_kwh_mes: 170000, ativa: true },
                    { id: 2, nome: 'Usina Solar Exemplo Sul', distribuidora_uf: 'PE', distribuidora: 'Neoenergia', uc_geradora: 'UG-EXEMPLO-02', modalidade: 'compartilhada', potencia_kwp: 1000, geracao_esperada_kwh_mes: 165000, ativa: true }];
          ASSIN = [{ id: 11, usina_id: 1, razao: 'SUPERMERCADO EXEMPLO LTDA', cnpj: '11111111000191', uc: 'UC-1001', consumo_medio_kwh: 42000, percentual_rateio: 24.7, status: 'ativo' },
                   { id: 12, usina_id: 1, razao: 'HOTEL EXEMPLO LTDA', cnpj: '22222222000191', uc: 'UC-1002', consumo_medio_kwh: 31000, percentual_rateio: 18.2, status: 'ativo' },
                   { id: 13, usina_id: 1, razao: 'PADARIA EXEMPLO LTDA', cnpj: '33333333000191', uc: 'UC-1003', consumo_medio_kwh: 9000, percentual_rateio: 5.3, status: 'pendente' }];
          RATEIOS = []; db.salvarDemo();
        } else { ASSIN = LS.get('assin', []); RATEIOS = LS.get('rateios', []); }
        return Promise.resolve();
      }
      return Promise.all([sb.from('fe_usinas').select('*').order('nome'), sb.from('fe_assinantes').select('*').order('razao'), sb.from('fe_rateios').select('*').order('criado_em', { ascending: false })])
        .then(function (r) { USINAS = ok(r[0]) || []; ASSIN = ok(r[1]) || []; RATEIOS = ok(r[2]) || []; });
    },
    salvarDemo: function () { LS.set('usinas', USINAS); LS.set('assin', ASSIN); LS.set('rateios', RATEIOS); },
    inserir: function (tab, lista, obj) {
      if (DEMO) { obj.id = Date.now() + Math.floor(Math.random() * 1000); obj.criado_em = new Date().toISOString(); lista.push(obj); db.salvarDemo(); return Promise.resolve(obj); }
      return sb.from(tab).insert(obj).select().single().then(function (r) { var d = ok(r); lista.push(d); return d; });
    },
    editar: function (tab, item, campos) {
      if (DEMO) { Object.assign(item, campos); db.salvarDemo(); return Promise.resolve(item); }
      return sb.from(tab).update(campos).eq('id', item.id).select().single().then(function (r) { Object.assign(item, ok(r)); return item; });
    }
  };
  // na demonstração, imita as regras do banco (teto de 100% e UC única)
  function checarDemo(usinaId, idIgnorar, pctNovo, statusNovo, uc) {
    if (!DEMO) return null;
    if (uc && ASSIN.some(function (a) { return a.uc === uc && a.id !== idIgnorar && a.status !== 'encerrado'; })) return 'Esta UC já está em uma usina (ativa, pendente ou suspensa).';
    if (statusNovo !== 'ativo') return null;
    var soma = ASSIN.filter(function (a) { return a.usina_id === usinaId && a.status === 'ativo' && a.id !== idIgnorar; }).reduce(function (s, a) { return s + (+a.percentual_rateio || 0); }, 0);
    return soma + (+pctNovo || 0) > 100.0001 ? 'O rateio passaria de 100% da usina. Diminua outro assinante antes.' : null;
  }

  /* ===================== aba ===================== */
  var abas = document.querySelector('.abas');
  abas.insertAdjacentHTML('beforeend', '<button type="button" data-aba="usinas" aria-pressed="false">Usinas e assinantes <span class="n" id="n-usinas">0</span></button>');
  var painel = document.createElement('div'); painel.className = 'w painel'; painel.id = 'aba-usinas'; painel.hidden = true;
  document.getElementById('aba-docs').after(painel);
  // registrado depois do crm.js: roda depois do irPara dele (que ajusta botões e esconde os outros painéis)
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('.abas [data-aba]'); if (!b) return;
    ATIVA = b.dataset.aba === 'usinas'; painel.hidden = !ATIVA;
    if (ATIVA) { document.querySelector('.cab-app h1').innerHTML = 'Usinas, assinantes e <em>rateio.</em>'; desenhar(); }
  });

  function usinaDe(id) { return USINAS.find(function (u) { return u.id === id; }); }
  function assinantesDe(id) { return ASSIN.filter(function (a) { return a.usina_id === id; }); }
  function ocup(u) { return R.calcularOcupacaoUsina(u, assinantesDe(u.id).map(function (a) { return Object.assign({ razao_social: a.razao, consumo_medio_kwh: a.consumo_medio_kwh }, a); })); }
  function contratosSemUsina() {
    var d = window.FE_CRM ? window.FE_CRM.dados() : { CTS: [] };
    return d.CTS.filter(function (c) { return (c.status === 'assinado' || c.status === 'ativo') && !ASSIN.some(function (a) { return a.contrato_id === c.id && a.status !== 'encerrado'; }); })
      .map(function (c) { var l = (d.CRM || []).find(function (x) { return x.cnpj === c.cnpj; }) || {}; return Object.assign({}, c, { razao: c.razao || l.razao || l.fantasia || fmtCnpj(c.cnpj) }); });
  }
  function kpis() {
    var at = ASSIN.filter(function (a) { return a.status === 'ativo'; });
    var ger = USINAS.filter(function (u) { return u.ativa; }).reduce(function (s, u) { return s + (+u.geracao_esperada_kwh_mes || 0); }, 0);
    var aloc = USINAS.reduce(function (s, u) { return s + ocup(u).kwh_alocado_por_percentual; }, 0);
    var k = function (id, v, rot) { var e = document.getElementById(id); e.textContent = v; e.nextElementSibling.textContent = rot; };
    k('k-total', num(USINAS.length), 'usinas cadastradas');
    k('k-70', num(at.length), 'assinantes ativos · ' + num(ASSIN.filter(function (a) { return a.status === 'pendente'; }).length) + ' pendentes');
    k('k-media', ger ? n2(aloc / ger * 100, 1) + '%' : '–', 'ocupação das usinas (kWh vendidos ÷ gerados)');
    k('k-base', n2(Math.max(0, ger - aloc)) , 'kWh/mês ainda disponíveis');
  }

  function desenhar() {
    document.getElementById('n-usinas').textContent = ASSIN.filter(function (a) { return a.status === 'ativo' || a.status === 'pendente'; }).length;
    if (!ATIVA) return;
    kpis();
    if (SEL && !usinaDe(SEL)) SEL = null;
    if (!SEL && USINAS.length) SEL = USINAS[0].id;
    var pend = contratosSemUsina();
    painel.innerHTML =
      '<div class="card"><div class="sub-cab"><div><h2>Usinas e assinantes</h2><p>Quanto de cada usina já foi vendido e a lista de rateio para a distribuidora.</p></div>' +
        '<button class="mini verde" type="button" data-u-nova>＋ Nova usina</button></div></div>' +
      (pend.length ? '<div class="card" style="margin-top:14px"><h3 style="font-size:17px;margin-bottom:8px">Contratos assinados esperando usina <span class="st sol">' + pend.length + '</span></h3>' +
        pend.map(function (c) { return '<div class="doc-linha"><div><b>' + esc(titulo(c.razao)) + '</b><small>Contrato ' + esc(c.numero) + ' · UC ' + esc(c.uc_numero) + ' · ' + n2(c.consumo_kwh) + ' kWh/mês · ' + n2(c.desconto * 100) + '% de desconto</small></div>' +
          '<div class="acoes"><button class="mini tinta" type="button" data-u-vincular="' + c.id + '"' + (USINAS.length ? '' : ' disabled') + '>Vincular a uma usina</button></div></div>'; }).join('') +
        (USINAS.length ? '' : '<p class="nota">Cadastre a usina primeiro.</p>') + '</div>' : '') +
      (USINAS.length ? '<div class="grade-usinas" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;margin-top:14px">' + USINAS.map(cardUsina).join('') + '</div>' + detalhe(usinaDe(SEL))
        : '<div class="vazio" style="margin-top:14px">Nenhuma usina cadastrada. Clique em <b>Nova usina</b> e informe a UC geradora e a geração média mensal (o FusionSolar mostra a geração mês a mês).</div>');
  }
  function cardUsina(u) {
    var o = ocup(u), p = Math.min(100, o.soma_percentual), cor = o.soma_percentual > 100 ? 'var(--alerta)' : o.soma_percentual >= 95 ? 'var(--verde-esc)' : 'var(--verde)';
    return '<button type="button" class="card" data-u-sel="' + u.id + '" style="text-align:left;cursor:pointer;' + (u.id === SEL ? 'border-color:var(--verde);box-shadow:0 0 0 2px rgba(31,210,127,.35)' : '') + '">' +
      '<b style="font-family:var(--titulo);font-size:16px">' + esc(u.nome) + '</b>' + (u.ativa ? '' : ' <span class="st">inativa</span>') +
      '<div class="nota">' + esc(u.distribuidora_uf + ' · ' + u.distribuidora) + ' · UC ' + esc(u.uc_geradora) + '</div>' +
      '<div style="margin:12px 0 6px;height:10px;border-radius:99px;background:var(--claro-2);overflow:hidden"><i style="display:block;height:100%;width:' + p + '%;background:' + cor + '"></i></div>' +
      '<div style="display:flex;justify-content:space-between;font-size:13.5px"><span><b>' + n2(o.soma_percentual, 1) + '%</b> vendido</span><span>' + n2(u.geracao_esperada_kwh_mes) + ' kWh/mês</span></div>' +
      '<div class="nota" style="margin-top:4px">' + o.total_assinantes_ativos + ' ativos · ' + assinantesDe(u.id).filter(function (a) { return a.status === 'pendente'; }).length + ' pendentes · sobra ' + n2(Math.max(0, o.saldo_kwh)) + ' kWh</div></button>';
  }
  function detalhe(u) {
    if (!u) return '';
    var o = ocup(u), lista = assinantesDe(u.id).filter(function (a) { return a.status !== 'encerrado'; }), enc = assinantesDe(u.id).filter(function (a) { return a.status === 'encerrado'; });
    var rats = RATEIOS.filter(function (r) { return r.usina_id === u.id; });
    return '<div class="card" style="margin-top:14px"><div class="sub-cab"><div><h2>' + esc(u.nome) + '</h2><p>' + esc(MOD[u.modalidade] || u.modalidade) + ' · ' + (u.potencia_kwp ? n2(u.potencia_kwp) + ' kWp · ' : '') + n2(u.geracao_esperada_kwh_mes) + ' kWh/mês esperados · UC geradora ' + esc(u.uc_geradora) + '</p></div>' +
        '<div class="acoes"><button class="mini" type="button" data-u-editar="' + u.id + '">Editar usina</button><button class="mini" type="button" data-a-novo="' + u.id + '">＋ Assinante</button></div></div>' +
      '<div style="margin-top:10px;display:grid;gap:6px">' + o.alertas.map(function (a) { return '<div class="st ' + (a.tipo === 'erro' ? 'alerta' : a.tipo === 'ok' ? 'verde' : a.tipo === 'aviso' ? 'sol' : '') + '" style="display:block;white-space:normal;border-radius:10px;padding:8px 12px">' + esc(a.mensagem) + '</div>'; }).join('') + '</div>' +
      (lista.length ? '<div class="rolar" style="margin-top:12px"><table class="tabela" id="t-rateio"><thead><tr><th>Assinante</th><th>UC</th><th>Consumo (kWh)</th><th>Rateio (%)</th><th>kWh estimado</th><th>Status</th><th></th></tr></thead><tbody>' +
        lista.map(function (a) {
          return '<tr><td><b>' + esc(titulo(a.razao)) + '</b><div class="nota">' + esc(a.cnpj ? fmtCnpj(a.cnpj) : '') + (a.contrato_id ? ' · contrato vinculado' : '') + '</div></td><td>' + esc(a.uc) + '</td><td>' + n2(a.consumo_medio_kwh) + '</td>' +
            '<td style="width:120px"><input class="pct-in" data-a-pct="' + a.id + '" type="number" min="0" max="100" step="0.0001" value="' + (+a.percentual_rateio || 0) + '" style="width:100%;min-height:36px;border:1px solid var(--ln-forte);border-radius:8px;padding:4px 8px"></td>' +
            '<td data-a-kwh="' + a.id + '">' + n2(u.geracao_esperada_kwh_mes * (+a.percentual_rateio || 0) / 100) + '</td>' +
            '<td><select data-a-st="' + a.id + '" style="min-height:36px;border:1px solid var(--ln-forte);border-radius:8px">' + Object.keys(ST_A).map(function (s) { return '<option value="' + s + '"' + (a.status === s ? ' selected' : '') + '>' + ST_A[s][0] + '</option>'; }).join('') + '</select></td>' +
            '<td>' + (a.cnpj && window.FE_CRM && window.FE_CRM.dados().CRM.some(function (c) { return c.cnpj === a.cnpj; }) ? '<button class="mini" type="button" data-lead="' + a.cnpj + '">Lead</button>' : '') + '</td></tr>';
        }).join('') + '</tbody><tfoot><tr><th colspan="3">Total dos ativos</th><th id="soma-pct">' + n2(o.soma_percentual, 2) + '%</th><th>' + n2(o.kwh_alocado_por_percentual) + '</th><th colspan="2"></th></tr></tfoot></table></div>' +
        '<div class="rodape-modal"><button class="mini" type="button" data-u-sugerir="' + u.id + '">Sugerir pelo consumo</button><button class="mini tinta" type="button" data-u-salvar="' + u.id + '">Salvar percentuais</button><button class="mini verde" type="button" data-u-lista="' + u.id + '">Gerar lista de rateio</button></div>'
        : '<p class="nota" style="margin-top:10px">Nenhum assinante nesta usina. Vincule um contrato assinado ou clique em <b>＋ Assinante</b>.</p>') +
      (enc.length ? '<p class="nota" style="margin-top:10px">' + enc.length + ' assinante(s) encerrado(s) nesta usina.</p>' : '') +
      '<h3 style="font-size:17px;margin:18px 0 6px">Listas de rateio</h3>' + (rats.length ? rats.map(function (r) {
        var st = ST_R[r.status] || [r.status, ''];
        return '<div class="doc-linha"><div><b>Competência ' + esc(r.competencia) + '</b> <span class="st ' + st[1] + '">' + st[0] + '</span><small>' + (r.itens || []).length + ' UCs · ' + n2(r.total_percentual, 2) + '% · ' + n2(r.total_kwh_alocado) + ' kWh' +
          (r.protocolo ? ' · protocolo ' + esc(r.protocolo) : '') + (r.enviado_em ? ' · enviado em ' + fmtData(r.enviado_em) : '') + '</small></div><div class="acoes"><button class="mini" type="button" data-r-csv="' + r.id + '">Baixar CSV</button>' +
          (r.status === 'rascunho' ? '<button class="mini" type="button" data-r-st="' + r.id + '|enviado">Enviada à distribuidora</button>' : '') +
          (r.status === 'enviado' ? '<button class="mini verde" type="button" data-r-st="' + r.id + '|aprovado">Aprovada</button><button class="mini" type="button" data-r-st="' + r.id + '|recusado">Recusada</button>' : '') + '</div></div>';
      }).join('') : '<p class="nota">Nenhuma lista gerada ainda.</p>') +
      '<p class="nota" style="margin-top:10px">O arquivo sai num formato genérico de conferência. Para enviar à distribuidora, use o formulário oficial dela (Neoenergia, Energisa…) com estes percentuais.</p></div>';
  }

  /* ===================== modais ===================== */
  function modal(html) { document.getElementById('camada').insertAdjacentHTML('beforeend', '<div class="modal">' + html + '</div>'); return document.getElementById('camada').lastElementChild; }
  function modalUsina(u) {
    u = u || {};
    var T = (window.FE_MOTOR && window.FE_MOTOR.TARIFAS) || [];
    var m = modal('<form class="card" id="f-usina"><h2>' + (u.id ? 'Editar usina' : 'Nova usina') + '</h2><p class="ajuda">A geração esperada é a base do rateio. Use a média mensal do FusionSolar, de preferência sem meses fora da curva.</p><div class="form-g">' +
      '<div class="cp full"><label>Nome</label><input name="nome" required maxlength="80" value="' + esc(u.nome || '') + '"></div>' +
      '<div class="cp full"><label>Distribuidora</label><select name="dist">' + T.map(function (t, i) { return '<option value="' + i + '"' + (t.uf === (u.distribuidora_uf || 'PE') && t.nome === (u.distribuidora || t.nome) && (!u.distribuidora || t.nome === u.distribuidora) ? ' selected' : '') + '>' + t.uf + ' · ' + esc(t.nome) + '</option>'; }).join('') + '</select></div>' +
      '<div class="cp"><label>UC geradora (nº na distribuidora) *</label><input name="uc" required maxlength="40" value="' + esc(u.uc_geradora || '') + '"></div>' +
      '<div class="cp"><label>Modalidade</label><select name="mod">' + Object.keys(MOD).map(function (k) { return '<option value="' + k + '"' + ((u.modalidade || 'compartilhada') === k ? ' selected' : '') + '>' + MOD[k] + '</option>'; }).join('') + '</select></div>' +
      '<div class="cp"><label>Potência (kWp)</label><input name="kwp" type="number" min="0" step="0.01" value="' + (u.potencia_kwp || '') + '"></div>' +
      '<div class="cp"><label>Geração esperada (kWh/mês) *</label><input name="ger" type="number" min="1" step="1" required value="' + (u.geracao_esperada_kwh_mes || '') + '"></div>' +
      '<label class="toggle full"><input type="checkbox" name="ativa"' + (u.ativa === false ? '' : ' checked') + '> Usina ativa</label>' +
      '<div class="cp full"><label>Observações</label><textarea name="obs" maxlength="600">' + esc(u.observacoes || '') + '</textarea></div></div>' +
      '<div class="rodape-modal"><button class="mini" type="button" data-fechar-modal>Cancelar</button><button class="mini verde" type="submit">Salvar</button></div></form>');
    m.querySelector('form').addEventListener('submit', function (ev) {
      ev.preventDefault(); var f = ev.target, d = T[+f.dist.value] || {};
      var obj = { nome: f.nome.value.trim(), distribuidora_uf: d.uf, distribuidora: d.nome, uc_geradora: f.uc.value.trim(), modalidade: f.mod.value,
        potencia_kwp: f.kwp.value ? +f.kwp.value : null, geracao_esperada_kwh_mes: +f.ger.value, ativa: f.ativa.checked, observacoes: f.obs.value.trim() || null };
      (u.id ? db.editar('fe_usinas', u, obj) : db.inserir('fe_usinas', USINAS, obj)).then(function (r) { SEL = r.id; m.remove(); toast('Usina salva'); desenhar(); }).catch(function (e) { toast(erroAmigavel(e)); });
    });
  }
  function modalAssinante(usinaId, contrato) {
    var c = contrato || {}, u = usinaDe(usinaId);
    var m = modal('<form class="card" id="f-assin"><h2>' + (contrato ? 'Vincular contrato ' + esc(c.numero) : 'Novo assinante') + '</h2><p class="ajuda">Entra como <b>pendente</b>: ativa quando a distribuidora aprovar a lista de rateio.</p><div class="form-g">' +
      (contrato ? '' : '') +
      '<div class="cp full"><label>Usina</label><select name="usina">' + USINAS.map(function (x) { var o = ocup(x); return '<option value="' + x.id + '"' + (x.id === (usinaId || SEL) ? ' selected' : '') + '>' + esc(x.nome) + ' · ' + n2(Math.max(0, o.saldo_percentual), 2) + '% livre</option>'; }).join('') + '</select></div>' +
      '<div class="cp full"><label>Razão social *</label><input name="razao" required value="' + esc(c.razao || '') + '"></div>' +
      '<div class="cp"><label>CNPJ</label><input name="cnpj" maxlength="18" value="' + esc(c.cnpj ? fmtCnpj(c.cnpj) : '') + '"></div>' +
      '<div class="cp"><label>UC que recebe os créditos *</label><input name="uc" required maxlength="40" value="' + esc(c.uc_numero || '') + '"></div>' +
      '<div class="cp"><label>Consumo médio (kWh/mês)</label><input name="kwh" type="number" min="0" step="1" value="' + (c.consumo_kwh || '') + '"></div>' +
      '<div class="cp"><label>Rateio (%) <span id="pct-sug" class="nota"></span></label><input name="pct" type="number" min="0" max="100" step="0.0001" value="0"></div></div>' +
      '<div class="rodape-modal"><button class="mini" type="button" data-fechar-modal>Cancelar</button><button class="mini verde" type="submit">Salvar</button></div></form>');
    var f = m.querySelector('form');
    var sugerir = function () { // % necessário para cobrir o consumo, limitado ao que sobra na usina
      var x = usinaDe(+f.usina.value), kwh = +f.kwh.value; if (!x || !kwh) { m.querySelector('#pct-sug').textContent = ''; return; }
      var livre = Math.max(0, ocup(x).saldo_percentual), pct = Math.min(livre, Math.round(kwh / x.geracao_esperada_kwh_mes * 1000000) / 10000);
      f.pct.value = pct; m.querySelector('#pct-sug').textContent = 'sugestão: ' + n2(pct, 2) + '%';
    };
    f.usina.addEventListener('change', sugerir); f.kwh.addEventListener('input', sugerir); sugerir();
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var obj = { usina_id: +f.usina.value, contrato_id: c.id || null, razao: f.razao.value.trim(), cnpj: (f.cnpj.value.replace(/\D/g, '') || null), uc: f.uc.value.trim(),
        consumo_medio_kwh: +f.kwh.value || 0, percentual_rateio: Math.max(0, Math.min(100, +f.pct.value || 0)), status: 'pendente', inicio: hojeIso() };
      if (obj.cnpj && obj.cnpj.length !== 14) { toast('CNPJ precisa ter 14 números'); return; }
      var e = checarDemo(obj.usina_id, null, obj.percentual_rateio, obj.status, obj.uc); if (e) { toast(e); return; }
      db.inserir('fe_assinantes', ASSIN, obj).then(function () { SEL = obj.usina_id; m.remove(); toast('Assinante incluído como pendente'); desenhar(); }).catch(function (er) { toast(erroAmigavel(er)); });
    });
  }

  /* ===================== ações ===================== */
  function salvarPercentuais(usinaId) {
    var u = usinaDe(usinaId), mud = [];
    painel.querySelectorAll('[data-a-pct]').forEach(function (inp) {
      var a = ASSIN.find(function (x) { return String(x.id) === inp.dataset.aPct; }), v = Math.max(0, Math.min(100, +inp.value || 0));
      if (a && Math.abs(v - (+a.percentual_rateio || 0)) > 0.00001) mud.push({ a: a, v: v });
    });
    if (!mud.length) { toast('Nenhum percentual mudou'); return; }
    var soma = assinantesDe(usinaId).filter(function (a) { return a.status === 'ativo'; }).reduce(function (s, a) { var m2 = mud.find(function (x) { return x.a === a; }); return s + (m2 ? m2.v : +a.percentual_rateio || 0); }, 0);
    if (soma > 100.0001) { toast('A soma dos ativos ficaria em ' + n2(soma, 2) + '%. O máximo é 100%.'); return; }
    // primeiro quem diminui, depois quem aumenta (o banco confere o teto de 100% a cada linha)
    mud.sort(function (x, y) { return (x.v - x.a.percentual_rateio) - (y.v - y.a.percentual_rateio); });
    mud.reduce(function (p, m2) { return p.then(function () { return db.editar('fe_assinantes', m2.a, { percentual_rateio: m2.v }); }); }, Promise.resolve())
      .then(function () { toast('Percentuais salvos em ' + u.nome); desenhar(); }).catch(function (e) { toast(erroAmigavel(e)); db.carregar().then(desenhar); });
  }
  function gerarLista(usinaId) {
    var u = usinaDe(usinaId), at = assinantesDe(usinaId).filter(function (a) { return a.status === 'ativo' || a.status === 'pendente'; });
    if (!at.length) { toast('Nenhum assinante ativo ou pendente'); return; }
    var comp = prompt('Competência (AAAA-MM) a partir da qual vale este rateio:', proxComp()); if (comp === null) return;
    comp = comp.trim(); if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(comp)) { toast('Use o formato AAAA-MM, ex.: ' + proxComp()); return; }
    // a lista vai com os ativos e os pendentes (os pendentes entram quando a distribuidora aprovar)
    var base = at.map(function (a) { return Object.assign({}, a, { razao_social: a.razao, status: 'ativo' }); });
    var o = R.calcularOcupacaoUsina(u, base);
    if (o.soma_percentual > 100.0001) { toast('Ativos + pendentes somam ' + n2(o.soma_percentual, 2) + '%. Ajuste antes de gerar a lista.'); return; }
    var p = R.montarPayloadRateio(u, base, comp, 'rascunho');
    db.inserir('fe_rateios', RATEIOS, p).then(function (r) { R.baixarCsvRateio(u, base, comp); toast('Lista ' + comp + ' gerada e baixada'); RATEIOS.sort(function (a, b) { return a.criado_em < b.criado_em ? 1 : -1; }); desenhar(); })
      .catch(function (e) { toast(erroAmigavel(e)); });
  }
  function mudarStatusLista(r, st) {
    var campos = { status: st };
    if (st === 'enviado') { var pr = prompt('Protocolo da distribuidora (se tiver):', r.protocolo || ''); if (pr === null) return; campos.protocolo = pr.trim() || null; campos.enviado_em = hojeIso(); }
    if (st === 'aprovado' || st === 'recusado') campos.respondido_em = hojeIso();
    db.editar('fe_rateios', r, campos).then(function () {
      if (st !== 'aprovado') { toast('Lista ' + r.competencia + ': ' + ST_R[st][0].toLowerCase()); desenhar(); return; }
      // aprovada: os pendentes da lista viram ativos com o percentual aprovado
      var ucs = (r.itens || []).map(function (i) { return i.uc; });
      var pend = assinantesDe(r.usina_id).filter(function (a) { return a.status === 'pendente' && ucs.indexOf(a.uc) >= 0; });
      return pend.reduce(function (p, a) { return p.then(function () { return db.editar('fe_assinantes', a, { status: 'ativo' }); }); }, Promise.resolve())
        .then(function () { toast('Lista aprovada: ' + pend.length + ' assinante(s) ativado(s)'); desenhar(); });
    }).catch(function (e) { toast(erroAmigavel(e)); });
  }

  document.addEventListener('click', function (ev) {
    if (!ATIVA && !ev.target.closest('.modal')) return;
    var t = ev.target, el;
    if (t.closest('[data-u-nova]')) { modalUsina(); return; }
    if ((el = t.closest('[data-u-editar]'))) { modalUsina(usinaDe(+el.dataset.uEditar)); return; }
    if ((el = t.closest('[data-u-sel]'))) { SEL = +el.dataset.uSel; desenhar(); return; }
    if ((el = t.closest('[data-a-novo]'))) { modalAssinante(+el.dataset.aNovo); return; }
    if ((el = t.closest('[data-u-vincular]'))) { var c = contratosSemUsina().find(function (x) { return x.id === +el.dataset.uVincular || String(x.id) === el.dataset.uVincular; }); if (c) modalAssinante(SEL, c); return; }
    if ((el = t.closest('[data-u-sugerir]'))) {
      var sug = R.sugerirRateioPorConsumo(assinantesDe(+el.dataset.uSugerir).filter(function (a) { return a.status === 'ativo' || a.status === 'pendente'; }).map(function (a) { return Object.assign({}, a, { razao_social: a.razao, status: 'ativo' }); }));
      var u = usinaDe(+el.dataset.uSugerir), consumo = sug.reduce(function (s, a) { return s + a.consumo_medio_kwh; }, 0);
      // se a usina gera mais do que todos consomem, cada um recebe só o que consome (o resto fica livre para vender)
      var fator = consumo < u.geracao_esperada_kwh_mes ? consumo / u.geracao_esperada_kwh_mes : 1;
      sug.forEach(function (s) { var inp = painel.querySelector('[data-a-pct="' + s.id + '"]'); if (inp) inp.value = Math.round(s.percentual_sugerido * fator * 10000) / 10000; });
      toast('Sugestão preenchida. Confira e clique em Salvar percentuais'); return;
    }
    if ((el = t.closest('[data-u-salvar]'))) { salvarPercentuais(+el.dataset.uSalvar); return; }
    if ((el = t.closest('[data-u-lista]'))) { gerarLista(+el.dataset.uLista); return; }
    if ((el = t.closest('[data-r-csv]'))) { var r = RATEIOS.find(function (x) { return String(x.id) === el.dataset.rCsv; }); if (r) R.baixarCsvRateio(usinaDe(r.usina_id), (r.itens || []).map(function (i) { return { id: i.assinante_id, razao_social: i.razao_social, cnpj: i.cnpj, uc: i.uc, consumo_medio_kwh: i.consumo_medio_kwh, percentual_rateio: i.percentual_rateio, status: 'ativo' }; }), r.competencia); return; }
    if ((el = t.closest('[data-r-st]'))) { var b = el.dataset.rSt.split('|'), rr = RATEIOS.find(function (x) { return String(x.id) === b[0]; }); if (rr) mudarStatusLista(rr, b[1]); return; }
  });
  document.addEventListener('input', function (ev) {
    var inp = ev.target.closest('[data-a-pct]'); if (!inp || !ATIVA) return;
    var u = usinaDe(SEL), cel = painel.querySelector('[data-a-kwh="' + inp.dataset.aPct + '"]');
    if (cel && u) cel.textContent = n2(u.geracao_esperada_kwh_mes * (+inp.value || 0) / 100);
    var soma = 0; painel.querySelectorAll('[data-a-pct]').forEach(function (i) { var a = ASSIN.find(function (x) { return String(x.id) === i.dataset.aPct; }); if (a && a.status === 'ativo') soma += +i.value || 0; });
    var s = document.getElementById('soma-pct'); if (s) { s.textContent = n2(soma, 2) + '%'; s.style.color = soma > 100.0001 ? 'var(--alerta)' : ''; }
  });
  document.addEventListener('change', function (ev) {
    var sel = ev.target.closest('[data-a-st]'); if (!sel || !ATIVA) return;
    var a = ASSIN.find(function (x) { return String(x.id) === sel.dataset.aSt; }); if (!a) return;
    var novo = sel.value, campos = { status: novo };
    if (novo === 'encerrado') { if (!confirm('Encerrar ' + titulo(a.razao) + ' nesta usina? A UC sai da próxima lista de rateio.')) { sel.value = a.status; return; } campos.fim = hojeIso(); }
    var e = checarDemo(a.usina_id, a.id, a.percentual_rateio, novo, null); if (e) { toast(e); sel.value = a.status; return; }
    db.editar('fe_assinantes', a, campos).then(function () { toast('Status: ' + ST_A[novo][0]); desenhar(); }).catch(function (er) { toast(erroAmigavel(er)); sel.value = a.status; });
  });

  window.FE_ASSIN = { iniciar: function () { return db.carregar().then(desenhar).catch(function (e) { console.warn('Usinas', e); }); } };
  if (window.__feEmail !== undefined) window.FE_ASSIN.iniciar(); // o CRM já tinha iniciado antes deste arquivo carregar
})();
