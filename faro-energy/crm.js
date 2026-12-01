/*
 * Faro Energy · Módulo 1 (CRM de prospecção com jornada) e Módulo 2 (propostas e contratos).
 * Usa as tabelas fe_crm, fe_propostas e fe_contratos (sql/02-crm-propostas-contratos.sql) ou, na demonstração, o navegador.
 * Depende do index.html (sb, DEMO, $, esc, titulo, fmtCnpj, num, toast, ficha, LEADS) e do motor-facile.js (FE_MOTOR).
 */
(function () {
  'use strict';
  var ETAPAS = [['novo', 'Novo'], ['contatar', 'A contatar'], ['em_contato', 'Em contato'], ['conta_recebida', 'Conta recebida'], ['proposta', 'Proposta'],
    ['negociacao', 'Negociação'], ['contrato', 'Contrato'], ['cliente', 'Cliente'], ['perdido', 'Perdido']];
  var ABERTAS = ['novo', 'contatar', 'em_contato', 'conta_recebida', 'proposta', 'negociacao', 'contrato'];
  var TIPOS = [['whatsapp', '💬 WhatsApp'], ['ligacao', '📞 Ligação'], ['email', '✉️ E-mail'], ['reuniao', '🤝 Reunião'], ['visita', '📍 Visita'], ['nota', '📝 Nota']];
  var MOTIVOS = ['Sem resposta', 'Preço / desconto', 'Não é o momento', 'Já tem solar ou outro fornecedor', 'Grupo A (indicar Mercado Livre)', 'Sem perfil', 'Outro'];
  var PLANOS = [[0.15, 0, 'sem fidelidade'], [0.20, 12, 'contrato de 12 meses'], [0.25, 24, 'contrato de 24 meses']];
  var ST_PROP = { rascunho: ['Rascunho', ''], enviada: ['Enviada', 'sol'], aceita: ['Aceita', 'verde'], recusada: ['Recusada', 'alerta'], vencida: ['Vencida', 'alerta'] };
  var ST_CT = { rascunho: ['Rascunho', ''], enviado: ['Enviado p/ assinatura', 'sol'], assinado: ['Assinado', 'verde'], ativo: ['Ativo', 'tinta'], cancelado: ['Cancelado', 'alerta'] };
  var FACILE = { nome: 'Facile Soluções em Energia', razao: '60.953.705 Danielly Stennia de Lima Araujo', cnpj: '60.953.705/0001-55',
    endereco: 'R. Professor Moura Rabelo, 1926, Candelária, Natal/RN, CEP 59064-480', tel: '(84) 9 7400-5115', email: 'contato@energiafacile.com.br' };

  var CRM = [], PROPS = [], CTS = [], ABA = 'busca', MODO = localStorage.getItem('fe_modo_funil') || 'hoje', TIPO = 'whatsapp', ATUAL = null;
  var hoje = function (d) { var x = new Date(); x.setDate(x.getDate() + (d || 0)); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  var fmtData = function (d) { return d ? String(d).slice(0, 10).split('-').reverse().join('/') : ''; };
  var brl = function (n) { return 'R$ ' + (Math.round((+n || 0) * 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var brl0 = function (n) { return 'R$ ' + Math.round(+n || 0).toLocaleString('pt-BR'); };
  var pct = function (n) { return ((+n || 0) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'; };
  var nomeEtapa = function (e) { return (ETAPAS.find(function (x) { return x[0] === e; }) || [e, e])[1]; };
  var nomeTipo = function (t) { return (TIPOS.find(function (x) { return x[0] === t; }) || [t, t === 'etapa' ? '↪ Etapa' : t === 'documento' ? '📄 Documento' : t])[1]; };
  var eu = function () { return DEMO ? 'demonstracao@facile' : ((window.__feEmail) || ''); };
  var atrasado = function (l) { return l.proxima_data && l.proxima_data < hoje(0); };
  var nomeLead = function (l) { return titulo(l.fantasia || l.razao || fmtCnpj(l.cnpj)); };

  /* ===================== armazenamento (Supabase ou navegador na demonstração) ===================== */
  var LS = { get: function (k) { try { return JSON.parse(localStorage.getItem('fe_demo_' + k) || '[]'); } catch (e) { return []; } },
             set: function (k, v) { localStorage.setItem('fe_demo_' + k, JSON.stringify(v)); } };
  function ok(r) { if (r.error) throw r.error; return r.data; }
  var db = {
    carregar: function () {
      if (DEMO) { CRM = LS.get('crm'); PROPS = LS.get('props'); CTS = LS.get('cts'); return Promise.resolve(); }
      return Promise.all([sb.from('fe_crm').select('*').order('atualizado_em', { ascending: false }),
                          sb.from('fe_propostas').select('*').order('criado_em', { ascending: false }),
                          sb.from('fe_contratos').select('*').order('criado_em', { ascending: false })])
        .then(function (r) { CRM = ok(r[0]) || []; PROPS = ok(r[1]) || []; CTS = ok(r[2]) || []; });
    },
    salvarDemo: function () { LS.set('crm', CRM); LS.set('props', PROPS); LS.set('cts', CTS); },
    adicionar: function (lead) {
      var ex = CRM.find(function (c) { return c.cnpj === lead.cnpj; }); if (ex) return Promise.resolve(ex);
      var novo = { cnpj: lead.cnpj, razao: lead.razao, fantasia: lead.fantasia, uf: lead.uf, municipio: lead.municipio, bairro: lead.bairro, cnae: lead.cnae,
        segmento: lead.segmento, score: lead.score, etapa: 'novo', historico: [{ em: new Date().toISOString(), tipo: 'etapa', texto: 'Entrou no funil a partir do Faro Energy', por: eu() }] };
      if (DEMO) { novo.responsavel = eu(); novo.criado_por = eu(); novo.criado_em = novo.atualizado_em = new Date().toISOString(); CRM.unshift(novo); db.salvarDemo(); return Promise.resolve(novo); }
      return sb.from('fe_crm').insert(novo).select().single().then(function (r) { var d = ok(r); CRM.unshift(d); return d; });
    },
    editar: function (l, campos) {
      Object.assign(l, campos);
      if (DEMO) { l.atualizado_em = new Date().toISOString(); db.salvarDemo(); return Promise.resolve(l); }
      return sb.from('fe_crm').update(campos).eq('cnpj', l.cnpj).select().single().then(function (r) { Object.assign(l, ok(r)); return l; });
    },
    criarProposta: function (p) {
      if (DEMO) { p.id = Date.now(); p.numero = 'FE-' + new Date().getFullYear() + '-' + String(PROPS.length + 1).padStart(4, '0'); p.status = p.status || 'rascunho';
        p.validade = hoje(15); p.criado_por = eu(); p.criado_em = new Date().toISOString(); PROPS.unshift(p); demoFunil(p.cnpj, 'proposta', 'Proposta ' + p.numero + ' rascunho'); db.salvarDemo(); return Promise.resolve(p); }
      return sb.from('fe_propostas').insert(p).select().single().then(function (r) { var d = ok(r); PROPS.unshift(d); return db.recarregarLead(d.cnpj).then(function () { return d; }); });
    },
    editarProposta: function (p, campos) {
      Object.assign(p, campos);
      if (DEMO) { if (campos.status === 'aceita') demoFunil(p.cnpj, 'negociacao', 'Proposta ' + p.numero + ' aceita'); if (campos.status === 'enviada') demoFunil(p.cnpj, 'proposta', 'Proposta ' + p.numero + ' enviada'); db.salvarDemo(); return Promise.resolve(p); }
      return sb.from('fe_propostas').update(campos).eq('id', p.id).select().single().then(function (r) { Object.assign(p, ok(r)); return db.recarregarLead(p.cnpj).then(function () { return p; }); });
    },
    criarContrato: function (c) {
      if (DEMO) { c.id = Date.now(); c.numero = 'CT-' + new Date().getFullYear() + '-' + String(CTS.length + 1).padStart(4, '0'); c.status = 'rascunho'; c.criado_por = eu(); c.criado_em = new Date().toISOString(); CTS.unshift(c); db.salvarDemo(); return Promise.resolve(c); }
      return sb.from('fe_contratos').insert(c).select().single().then(function (r) { var d = ok(r); CTS.unshift(d); return d; });
    },
    editarContrato: function (c, campos) {
      Object.assign(c, campos);
      if (DEMO) { if (campos.status === 'enviado') demoFunil(c.cnpj, 'contrato', 'Contrato ' + c.numero + ' enviado para assinatura');
        if (campos.status === 'assinado' || campos.status === 'ativo') demoFunil(c.cnpj, 'cliente', 'Contrato ' + c.numero + ' ' + campos.status); db.salvarDemo(); return Promise.resolve(c); }
      return sb.from('fe_contratos').update(campos).eq('id', c.id).select().single().then(function (r) { Object.assign(c, ok(r)); return db.recarregarLead(c.cnpj).then(function () { return c; }); });
    },
    recarregarLead: function (cnpj) {
      if (DEMO) return Promise.resolve();
      return sb.from('fe_crm').select('*').eq('cnpj', cnpj).single().then(function (r) { var d = ok(r), l = CRM.find(function (x) { return x.cnpj === cnpj; }); if (l) Object.assign(l, d); });
    }
  };
  // na demonstração, imita os gatilhos do banco (o funil só anda para a frente com os documentos)
  function demoFunil(cnpj, nova, texto) {
    var l = CRM.find(function (x) { return x.cnpj === cnpj; }); if (!l) return;
    var ordem = ETAPAS.map(function (e) { return e[0]; }).slice(0, 8);
    if (ordem.indexOf(nova) > ordem.indexOf(l.etapa) || l.etapa === 'perdido') l.etapa = nova;
    l.historico = (l.historico || []).concat([{ em: new Date().toISOString(), tipo: 'documento', texto: texto, por: eu() }]);
  }
  function registrar(l, tipo, texto, campos) {
    var h = (l.historico || []).concat([{ em: new Date().toISOString(), tipo: tipo, texto: texto, por: eu() }]).slice(-300);
    return db.editar(l, Object.assign({ historico: h }, campos || {}));
  }
  function mudarEtapa(l, nova) {
    if (!l || l.etapa === nova) return Promise.resolve(l);
    var campos = { etapa: nova }, extra = '';
    if (nova === 'perdido') {
      var m = prompt('Por que este lead foi perdido?\n' + MOTIVOS.map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n') + '\n\nDigite o número ou escreva o motivo.');
      if (m === null) return Promise.reject(new Error('cancelado'));
      var n = parseInt(m, 10); campos.motivo_perda = n >= 1 && n <= MOTIVOS.length ? MOTIVOS[n - 1] : (m.trim() || 'Outro');
      campos.proxima_acao = null; campos.proxima_data = null; extra = ' (' + campos.motivo_perda + ')';
    }
    if (ABERTAS.indexOf(nova) >= 0 && nova !== 'novo' && !l.proxima_data) {
      campos.proxima_acao = { contatar: 'Primeiro contato', em_contato: 'Pedir a última conta de luz', conta_recebida: 'Montar a proposta', proposta: 'Retorno da proposta', negociacao: 'Fechar condições e gerar contrato', contrato: 'Cobrar a assinatura' }[nova] || 'Retomar contato';
      campos.proxima_data = hoje(nova === 'proposta' ? 3 : 2);
    }
    return registrar(l, 'etapa', nomeEtapa(l.etapa) + ' → ' + nomeEtapa(nova) + extra, campos);
  }

  /* ===================== abas ===================== */
  var cab = document.querySelector('.cab-app .w');
  var abas = document.createElement('div');
  abas.className = 'abas'; abas.setAttribute('role', 'tablist');
  abas.innerHTML = '<button type="button" data-aba="busca" aria-pressed="true">Buscar leads</button><button type="button" data-aba="funil" aria-pressed="false">Funil (CRM) <span class="n" id="n-funil">0</span></button><button type="button" data-aba="docs" aria-pressed="false">Propostas e contratos <span class="n" id="n-docs">0</span></button>';
  cab.insertBefore(abas, cab.querySelector('.kpis'));
  var painelBusca = document.getElementById('aba-busca');
  var painelFunil = document.createElement('div'); painelFunil.className = 'w painel'; painelFunil.id = 'aba-funil'; painelFunil.hidden = true;
  var painelDocs = document.createElement('div'); painelDocs.className = 'w painel'; painelDocs.id = 'aba-docs'; painelDocs.hidden = true;
  painelBusca.after(painelFunil); painelFunil.after(painelDocs);

  function irPara(aba) {
    ABA = aba;
    abas.querySelectorAll('[data-aba]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.aba === aba ? 'true' : 'false'); });
    painelBusca.hidden = aba !== 'busca'; painelFunil.hidden = aba !== 'funil'; painelDocs.hidden = aba !== 'docs';
    var h1 = document.querySelector('.cab-app h1');
    h1.innerHTML = aba === 'busca' ? 'Empresas com alto consumo e <em>sem solar</em> identificada.' : aba === 'funil' ? 'Do primeiro contato ao <em>contrato.</em>' : 'Propostas e contratos <em>da Facile.</em>';
    if (aba !== 'busca' && aba !== 'funil' && aba !== 'docs') return;   // outras abas (ex.: usinas) cuidam da própria tela
    desenhar();
  }
  function kpisCrm() {
    var abertos = CRM.filter(function (l) { return ABERTAS.indexOf(l.etapa) >= 0; });
    var k = function (id, v, rot) { document.getElementById(id).textContent = v; document.getElementById(id).nextElementSibling.textContent = rot; };
    var clientes = CRM.filter(function (l) { return l.etapa === 'cliente'; }).map(function (l) { return l.cnpj; });
    var abertas = PROPS.filter(function (p) { return (p.status === 'aceita' || p.status === 'enviada') && clientes.indexOf(p.cnpj) < 0; });
    var economia = abertas.reduce(function (s, p) { return s + (+(p.calculo || {}).assinatura || 0); }, 0);
    k('k-total', num(abertos.length), 'leads em andamento');
    k('k-70', num(abertos.filter(function (l) { return l.proxima_data && l.proxima_data <= hoje(0); }).length), 'retornos para hoje');
    k('k-media', num(abertas.length), 'propostas abertas · ' + brl0(economia) + '/mês');
    k('k-base', num(CRM.filter(function (l) { return l.etapa === 'cliente'; }).length), 'clientes (contrato assinado)');
  }
  function desenhar() {
    document.getElementById('n-funil').textContent = CRM.filter(function (l) { return ABERTAS.indexOf(l.etapa) >= 0; }).length;
    document.getElementById('n-docs').textContent = PROPS.length + CTS.length;
    if (['busca', 'funil', 'docs'].indexOf(ABA) < 0) return;
    if (ABA === 'busca') {
      [['k-total', 'leads neste filtro'], ['k-70', 'com score 70 ou mais na lista'], ['k-media', 'score médio da lista'], ['k-base', 'base da Receita']]
        .forEach(function (k) { document.getElementById(k[0]).nextElementSibling.textContent = k[1]; });
      if (window.LEADS && LEADS.length && window.desenharBusca) window.desenharBusca();
      return;
    }
    kpisCrm();
    if (ABA === 'funil') desenharFunil(); else desenharDocs();
  }

  /* ===================== funil ===================== */
  function cabFunil() {
    return '<div class="card"><div class="sub-cab"><div><h2>Funil de prospecção</h2><p>' + num(CRM.length) + ' empresas · compartilhado com a equipe</p></div>' +
      '<div class="modos" role="group">' + [['hoje', 'Hoje'], ['quadro', 'Quadro'], ['lista', 'Lista']].map(function (m) { return '<button type="button" data-modo="' + m[0] + '" aria-pressed="' + (MODO === m[0]) + '">' + m[1] + '</button>'; }).join('') + '</div></div></div>';
  }
  function desenharFunil() {
    if (!CRM.length) { painelFunil.innerHTML = cabFunil() + '<div class="vazio" style="margin-top:14px">O funil está vazio. Na aba <b>Buscar leads</b>, abra a ficha de uma empresa e clique em <b>Adicionar ao funil</b>.</div>'; return; }
    var corpo = MODO === 'quadro' ? quadro() : MODO === 'lista' ? lista() : agenda();
    painelFunil.innerHTML = cabFunil() + '<div style="margin-top:14px">' + corpo + '</div>';
    if (MODO === 'quadro') ligarArrastar();
  }
  function linhaAgenda(l, rot) {
    return '<div class="ag' + (atrasado(l) ? ' atrasado' : '') + '"><div class="quando">' + (rot || (l.proxima_data === hoje(0) ? 'Hoje' : atrasado(l) ? 'Atrasado · ' + fmtData(l.proxima_data) : fmtData(l.proxima_data))) + '</div>' +
      '<div><b>' + esc(nomeLead(l)) + '</b><small>' + esc([l.proxima_acao, nomeEtapa(l.etapa), l.contato_nome, titulo(l.municipio)].filter(Boolean).join(' · ')) + '</small></div>' +
      '<div class="acs"><button class="mini tinta" type="button" data-lead="' + l.cnpj + '">Abrir</button>' + (l.proxima_data ? '<button class="mini" type="button" data-feito="' + l.cnpj + '">✓ Feito</button><button class="mini" type="button" data-adiar="' + l.cnpj + '">+2 dias</button>' : '') + '</div></div>';
  }
  function agenda() {
    var ab = CRM.filter(function (l) { return ABERTAS.indexOf(l.etapa) >= 0; });
    var vence = ab.filter(function (l) { return l.proxima_data && l.proxima_data <= hoje(0); }).sort(function (a, b) { return a.proxima_data < b.proxima_data ? -1 : 1; });
    var semana = ab.filter(function (l) { return l.proxima_data && l.proxima_data > hoje(0) && l.proxima_data <= hoje(7); }).sort(function (a, b) { return a.proxima_data < b.proxima_data ? -1 : 1; });
    var soltos = ab.filter(function (l) { return !l.proxima_data && l.etapa !== 'novo'; });
    var novos = ab.filter(function (l) { return l.etapa === 'novo' && !l.proxima_data; });
    var bloco = function (tit, l, rot, pil) { return l.length ? '<div class="card" style="margin-bottom:12px"><h3 style="font-size:17px;margin-bottom:10px">' + tit + ' <span class="st ' + (pil || '') + '">' + l.length + '</span></h3><div class="agenda">' + l.map(function (x) { return linhaAgenda(x, rot); }).join('') + '</div></div>' : ''; };
    return (vence.length ? bloco('Para fazer hoje', vence, null, vence.some(atrasado) ? 'alerta' : 'sol') : '<div class="card" style="margin-bottom:12px"><h3 style="font-size:17px">Para fazer hoje</h3><p class="nota" style="margin-top:6px">Nada vencido. Combine o próximo passo de cada lead para ele aparecer aqui no dia certo.</p></div>') +
      bloco('Próximos 7 dias', semana) + bloco('Em andamento sem próximo passo', soltos, 'Sem data', 'sol') + bloco('Novos no funil', novos.slice(0, 15), 'Novo');
  }
  function quadro() {
    return '<div class="kb">' + ETAPAS.map(function (e) {
      var ls = CRM.filter(function (l) { return l.etapa === e[0]; });
      var soma = ls.reduce(function (s, l) { return s + (+l.valor_estimado || 0); }, 0);
      return '<div class="kb-col" data-col="' + e[0] + '"><div class="kb-cab"><div><b>' + e[1] + '</b>' + (soma ? '<small>' + brl0(soma) + '/mês</small>' : '') + '</div><span>' + ls.length + '</span></div>' +
        ls.map(function (l) {
          return '<button class="kb-card" type="button" draggable="true" data-arrastar="' + l.cnpj + '" data-lead="' + l.cnpj + '"><b>' + esc(nomeLead(l)) + '</b><small>' + esc([l.segmento, titulo(l.municipio)].filter(Boolean).join(' · ')) + '</small>' +
            '<span class="chips" style="margin-top:4px">' + (l.valor_estimado ? '<span class="chip alta">' + brl0(l.valor_estimado) + '/mês</span>' : '') +
            (l.proxima_data ? '<span class="chip ' + (atrasado(l) ? 'alerta' : '') + '">⏰ ' + fmtData(l.proxima_data) + '</span>' : (ABERTAS.indexOf(l.etapa) >= 0 && l.etapa !== 'novo' ? '<span class="chip sol">sem próximo passo</span>' : '')) +
            (l.etapa === 'perdido' && l.motivo_perda ? '<span class="chip">' + esc(l.motivo_perda) + '</span>' : '') + '</span></button>';
        }).join('') + '</div>';
    }).join('') + '</div>';
  }
  function ligarArrastar() {
    var arr = null;
    painelFunil.querySelectorAll('[data-arrastar]').forEach(function (c) { c.addEventListener('dragstart', function () { arr = c.dataset.arrastar; }); });
    painelFunil.querySelectorAll('[data-col]').forEach(function (col) {
      col.addEventListener('dragover', function (ev) { ev.preventDefault(); col.classList.add('alvo'); });
      col.addEventListener('dragleave', function () { col.classList.remove('alvo'); });
      col.addEventListener('drop', function (ev) {
        ev.preventDefault(); col.classList.remove('alvo');
        var l = CRM.find(function (x) { return x.cnpj === arr; }); if (!l) return;
        mudarEtapa(l, col.dataset.col).then(function () { toast('Movido para ' + nomeEtapa(col.dataset.col)); desenhar(); }).catch(function (e) { if (e.message !== 'cancelado') toast(e.message); });
      });
    });
  }
  function lista() {
    return '<div class="card rolar"><table class="tabela"><thead><tr><th>Empresa</th><th>Etapa</th><th>Contato</th><th>Próximo passo</th><th>Assinatura</th><th>Responsável</th></tr></thead><tbody>' +
      CRM.map(function (l) {
        return '<tr data-cnpj="' + l.cnpj + '"><td><b>' + esc(nomeLead(l)) + '</b><div class="nota">' + esc([l.segmento, titulo(l.municipio) + (l.uf ? ' · ' + l.uf : '')].filter(Boolean).join(' · ')) + '</div></td>' +
          '<td><span class="st ' + (l.etapa === 'cliente' ? 'verde' : l.etapa === 'perdido' ? 'alerta' : '') + '">' + nomeEtapa(l.etapa) + '</span></td>' +
          '<td>' + esc(l.contato_nome || '—') + '</td><td>' + (l.proxima_data ? '<span class="st ' + (atrasado(l) ? 'alerta' : '') + '">' + fmtData(l.proxima_data) + '</span> ' : '') + esc(l.proxima_acao || '') + '</td>' +
          '<td>' + (l.valor_estimado ? brl0(l.valor_estimado) + '/mês' : '—') + '</td><td class="nota">' + esc(l.responsavel || '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* ===================== propostas e contratos (aba) ===================== */
  function desenharDocs() {
    var lp = function (cnpj) { var l = CRM.find(function (x) { return x.cnpj === cnpj; }); return l ? nomeLead(l) : fmtCnpj(cnpj); };
    painelDocs.innerHTML = '<div class="card"><div class="sub-cab"><div><h2>Propostas</h2><p>' + PROPS.length + ' no total · validade padrão de 15 dias</p></div></div>' +
      (PROPS.length ? '<div class="rolar"><table class="tabela" style="margin-top:10px"><thead><tr><th>Número</th><th>Empresa</th><th>Plano</th><th>Assinatura/mês</th><th>Economia/mês</th><th>Validade</th><th>Status</th></tr></thead><tbody>' +
        PROPS.map(function (p) { var c = p.calculo || {}, st = ST_PROP[p.status] || [p.status, ''];
          return '<tr data-cnpj="' + p.cnpj + '"><td><b>' + esc(p.numero) + '</b></td><td>' + esc(lp(p.cnpj)) + '</td><td>' + pct(p.desconto) + (p.fidelidade_meses ? ' · ' + p.fidelidade_meses + ' meses' : ' · sem fidelidade') + '</td>' +
            '<td>' + brl(c.assinatura) + '</td><td>' + brl(c.economiaMes) + '</td><td>' + fmtData(p.validade) + '</td><td><span class="st ' + st[1] + '">' + st[0] + '</span></td></tr>'; }).join('') + '</tbody></table></div>'
        : '<p class="nota" style="margin-top:8px">Nenhuma proposta ainda. Abra um lead no funil e clique em <b>Nova proposta</b>.</p>') + '</div>' +
      '<div class="card" style="margin-top:14px"><div class="sub-cab"><div><h2>Contratos</h2><p>' + CTS.length + ' no total</p></div></div>' +
      (CTS.length ? '<div class="rolar"><table class="tabela" style="margin-top:10px"><thead><tr><th>Número</th><th>Empresa</th><th>UC</th><th>Plano</th><th>Início</th><th>Status</th></tr></thead><tbody>' +
        CTS.map(function (c) { var st = ST_CT[c.status] || [c.status, ''];
          return '<tr data-cnpj="' + c.cnpj + '"><td><b>' + esc(c.numero) + '</b></td><td>' + esc(lp(c.cnpj)) + '</td><td>' + esc(c.uc_numero) + '</td><td>' + pct(c.desconto) + '</td><td>' + fmtData(c.inicio_previsto) + '</td><td><span class="st ' + st[1] + '">' + st[0] + '</span></td></tr>'; }).join('') + '</tbody></table></div>'
        : '<p class="nota" style="margin-top:8px">Nenhum contrato ainda. Ele nasce de uma proposta aceita.</p>') + '</div>';
  }

  /* ===================== ficha do lead no funil ===================== */
  function abrirLead(cnpj) {
    var l = CRM.find(function (x) { return x.cnpj === cnpj; }); if (!l) return;
    ATUAL = l;
    var props = PROPS.filter(function (p) { return p.cnpj === cnpj; }), cts = CTS.filter(function (c) { return c.cnpj === cnpj; });
    var hist = (l.historico || []).slice().sort(function (a, b) { return a.em < b.em ? 1 : -1; });
    var tel = String(l.contato_telefone || '').replace(/\D/g, '');
    document.getElementById('camada').innerHTML = '<div class="fundo" data-fechar></div><aside class="ficha" role="dialog" aria-label="Lead no funil">' +
      '<div class="ficha-topo"><div class="brilho b1" style="width:300px;height:300px;top:-140px;right:-100px"></div><button class="fechar" data-fechar aria-label="Fechar">×</button>' +
        '<span class="chip-rot">' + esc(nomeEtapa(l.etapa)) + (l.score ? ' · score ' + l.score : '') + '</span><h2 style="margin-top:10px">' + esc(nomeLead(l)) + '</h2>' +
        '<p class="sub">' + esc([titulo(l.razao), 'CNPJ ' + fmtCnpj(l.cnpj), titulo(l.municipio) + (l.uf ? ' · ' + l.uf : '')].filter(Boolean).join(' · ')) + '</p>' +
        '<div class="acoes" style="margin-top:14px"><button class="mini verde" type="button" data-nova-proposta="' + l.cnpj + '">＋ Nova proposta</button>' +
        (tel.length >= 10 ? '<a class="mini" href="https://wa.me/55' + tel.replace(/^55/, '') + '" target="_blank" rel="noopener">WhatsApp</a>' : '') +
        '<a class="mini" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((l.fantasia || l.razao || '') + ' ' + titulo(l.municipio) + ' ' + (l.uf || '')) + '" target="_blank" rel="noopener">Google Maps</a></div></div>' +
      '<div class="ficha-corpo">' +
        '<form class="card" id="form-lead"><h3>Jornada</h3><div class="form-g">' +
          '<div class="cp"><label>Etapa</label><select name="etapa">' + ETAPAS.map(function (e) { return '<option value="' + e[0] + '"' + (l.etapa === e[0] ? ' selected' : '') + '>' + e[1] + '</option>'; }).join('') + '</select></div>' +
          '<div class="cp"><label>Responsável</label><input name="responsavel" type="email" value="' + esc(l.responsavel || '') + '"></div>' +
          '<div class="cp"><label>Próximo passo</label><input name="proxima_acao" maxlength="160" value="' + esc(l.proxima_acao || '') + '" placeholder="Ex.: pedir a última conta de luz"></div>' +
          '<div class="cp"><label>Quando</label><input name="proxima_data" type="date" value="' + esc(l.proxima_data || '') + '"></div>' +
          '<div class="cp"><label>Com quem fala</label><input name="contato_nome" maxlength="120" value="' + esc(l.contato_nome || '') + '"></div>' +
          '<div class="cp"><label>Cargo</label><input name="contato_cargo" maxlength="80" value="' + esc(l.contato_cargo || '') + '"></div>' +
          '<div class="cp"><label>Telefone / WhatsApp</label><input name="contato_telefone" maxlength="20" value="' + esc(l.contato_telefone || '') + '"></div>' +
          '<div class="cp"><label>E-mail do contato</label><input name="contato_email" type="email" maxlength="120" value="' + esc(l.contato_email || '') + '"></div>' +
          '<div class="cp"><label>Valor da conta de luz (R$/mês)</label><input name="valor_conta" type="number" min="0" step="0.01" value="' + (l.valor_conta != null ? esc(l.valor_conta) : '') + '"></div>' +
          '<div class="cp"><label>Consumo médio (kWh/mês)</label><input name="consumo_kwh" type="number" min="0" step="1" value="' + (l.consumo_kwh != null ? esc(l.consumo_kwh) : '') + '"></div>' +
          (l.etapa === 'perdido' ? '<div class="cp full"><label>Motivo da perda</label><input name="motivo_perda" value="' + esc(l.motivo_perda || '') + '"></div>' : '') +
        '</div><div class="rodape-modal"><button class="mini tinta" type="submit">Salvar jornada</button></div></form>' +
        '<div class="card"><h3>Registrar contato</h3><div class="tipos">' + TIPOS.map(function (t) { return '<button type="button" data-tipo="' + t[0] + '" aria-pressed="' + (TIPO === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>' +
          '<div class="cp" style="margin-top:10px"><textarea id="reg-txt" maxlength="800" placeholder="O que aconteceu? Ex.: falei com o sócio, vai enviar a conta de luz até sexta"></textarea></div>' +
          '<div class="rodape-modal" style="justify-content:space-between;align-items:center"><label class="toggle"><input type="checkbox" id="reg-ret" checked> retorno em <select id="reg-dias" style="border:1px solid var(--ln-forte);border-radius:8px;padding:2px 6px;margin-left:4px"><option value="1">1 dia</option><option value="2">2 dias</option><option value="3" selected>3 dias</option><option value="7">7 dias</option></select></label>' +
          '<button class="mini verde" type="button" data-registrar>Registrar</button></div></div>' +
        '<div class="card"><h3>Propostas e contratos</h3>' + (props.length || cts.length ? props.map(linhaProposta).join('') + cts.map(linhaContrato).join('') : '<p class="nota">Nenhum documento ainda. Com a conta de luz em mãos, clique em <b>Nova proposta</b>.</p>') + '</div>' +
        '<div class="card"><h3>Histórico</h3>' + (hist.length ? '<div class="linha-tempo">' + hist.map(function (h) {
          return '<div class="' + (h.tipo === 'etapa' ? 'etapa' : h.tipo === 'documento' ? 'doc' : '') + '">' + esc(h.texto) + '<small>' + new Date(h.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) + ' · ' + esc(nomeTipo(h.tipo)) + (h.por ? ' · ' + esc(h.por) : '') + '</small></div>'; }).join('') + '</div>' : '<p class="nota">Sem registros ainda.</p>') + '</div>' +
      '</div></aside>';
  }
  function linhaProposta(p) {
    var st = ST_PROP[p.status] || [p.status, ''], c = p.calculo || {};
    return '<div class="doc-linha"><div><b>Proposta ' + esc(p.numero) + '</b> <span class="st ' + st[1] + '">' + st[0] + '</span><small>' + pct(p.desconto) + ' · assinatura ' + brl(c.assinatura) + '/mês · economia ' + brl(c.economiaMes) + '/mês · válida até ' + fmtData(p.validade) + '</small></div>' +
      '<div class="acoes"><button class="mini" type="button" data-doc-prop="' + p.id + '">Abrir PDF</button>' +
      (p.status === 'rascunho' ? '<button class="mini" type="button" data-prop-st="' + p.id + '|enviada">Marcar enviada</button>' : '') +
      (p.status === 'enviada' || p.status === 'rascunho' ? '<button class="mini verde" type="button" data-prop-st="' + p.id + '|aceita">Aceita</button><button class="mini" type="button" data-prop-st="' + p.id + '|recusada">Recusada</button>' : '') +
      (p.status === 'aceita' && !CTS.some(function (c2) { return c2.proposta_id === p.id; }) ? '<button class="mini tinta" type="button" data-novo-ct="' + p.id + '">Gerar contrato</button>' : '') + '</div></div>';
  }
  function linhaContrato(c) {
    var st = ST_CT[c.status] || [c.status, ''];
    return '<div class="doc-linha"><div><b>Contrato ' + esc(c.numero) + '</b> <span class="st ' + st[1] + '">' + st[0] + '</span><small>UC ' + esc(c.uc_numero) + ' · ' + pct(c.desconto) + (c.fidelidade_meses ? ' · ' + c.fidelidade_meses + ' meses' : '') + (c.assinado_em ? ' · assinado em ' + fmtData(c.assinado_em) : '') + '</small></div>' +
      '<div class="acoes"><button class="mini" type="button" data-doc-ct="' + c.id + '">Abrir minuta</button>' +
      (c.status === 'rascunho' ? '<button class="mini" type="button" data-ct-st="' + c.id + '|enviado">Enviado p/ assinatura</button>' : '') +
      (c.status === 'enviado' ? '<button class="mini verde" type="button" data-ct-st="' + c.id + '|assinado">Assinado</button>' : '') +
      (c.status === 'assinado' ? '<button class="mini tinta" type="button" data-ct-st="' + c.id + '|ativo">Ativar (créditos começaram)</button>' : '') +
      (c.status !== 'cancelado' && c.status !== 'rascunho' ? '<button class="mini" type="button" data-ct-st="' + c.id + '|cancelado">Cancelar</button>' : '') +
      (c.assinatura_link ? '<a class="mini" href="' + esc(c.assinatura_link) + '" target="_blank" rel="noopener">Link da assinatura</a>' : '') + '</div></div>';
  }

  /* ===================== proposta: cálculo com o motor da Facile ===================== */
  function modalProposta(l) {
    var T = window.FE_MOTOR.TARIFAS, iDist = Math.max(0, T.findIndex(function (t) { return t.uf === l.uf; }));
    var plano = 1;
    document.getElementById('camada').insertAdjacentHTML('beforeend', '<div class="modal" id="m-prop"><form class="card" id="form-prop"><h2>Nova proposta · ' + esc(nomeLead(l)) + '</h2>' +
      '<p class="ajuda">Mesmo cálculo do simulador do site da Facile. Use os dados da última conta de luz.</p><div class="form-g">' +
      '<div class="cp full"><label>Distribuidora</label><select name="dist">' + T.map(function (t, i) { return '<option value="' + i + '"' + (i === iDist ? ' selected' : '') + '>' + t.uf + ' · ' + esc(t.nome) + '</option>'; }).join('') + '</select></div>' +
      '<div class="cp"><label>Classe</label><select name="classe"><option value="B3">B3 · comercial e serviços</option><option value="B2">B2 · rural</option><option value="B1">B1 · residencial</option></select></div>' +
      '<div class="cp"><label>Ligação</label><select name="ligacao"><option value="trifasico">Trifásica (mínimo 100 kWh)</option><option value="bifasico">Bifásica (50 kWh)</option><option value="monofasico">Monofásica (30 kWh)</option></select></div>' +
      '<div class="cp"><label>Consumo médio (kWh/mês)</label><input name="kwh" type="number" min="1" step="1" value="' + (l.consumo_kwh || '') + '" placeholder="da conta de luz"></div>' +
      '<div class="cp"><label>ou valor da conta (R$/mês)</label><input name="conta" type="number" min="0" step="0.01" value="' + (l.valor_conta || '') + '" placeholder="calcula o consumo"></div>' +
      '<div class="cp"><label>Iluminação pública (R$)</label><input name="ip" type="number" min="0" step="0.01" value="0"></div>' +
      '<div class="cp"><label>Bandeira</label><select name="band"><option value="0">Verde</option><option value="1.88">Amarela</option><option value="4.46">Vermelha 1</option><option value="7.87">Vermelha 2</option></select></div>' +
      '<div class="cp full"><label>Plano de desconto (política comercial da Facile)</label><div class="planos-d">' + PLANOS.map(function (p, i) { return '<button type="button" data-plano="' + i + '" aria-pressed="' + (i === plano) + '">' + pct(p[0]) + '<small>' + p[2] + '</small></button>'; }).join('') + '</div></div>' +
      '<label class="toggle full"><input type="checkbox" name="fiob"> Cobrar o Fio B (Lei 14.300, 60% em 2026). Deixe desmarcado para usinas na regra anterior.</label>' +
      '<div class="cp full"><label>Observações (saem na proposta)</label><textarea name="obs" maxlength="600"></textarea></div></div>' +
      '<div class="calc" id="calc"></div>' +
      '<div class="rodape-modal"><button class="mini" type="button" data-fechar-modal>Cancelar</button><button class="mini verde" type="submit">Salvar proposta</button></div></form></div>');
    var f = document.getElementById('form-prop');
    var calcular = function () {
      var d = T[+f.dist.value], disp = window.FE_MOTOR.DISPONIBILIDADE[f.ligacao.value], band = +f.band.value, ip = +f.ip.value || 0;
      var kwh = +f.kwh.value; if (!kwh && +f.conta.value) kwh = Math.round(window.FE_MOTOR.kwhDaConta(d, +f.conta.value, ip, band));
      var p = PLANOS[plano], r = kwh ? window.FE_MOTOR.simular({ dist: d, kwh: kwh, disp: disp, band: band, ip: ip, desc: p[0], fioB: f.fiob.checked, ano: new Date().getFullYear() }) : null;
      f._r = r; f._kwh = kwh;
      document.getElementById('calc').innerHTML = r ? '<div><span>Consumo</span><b>' + num(kwh) + ' kWh</b></div><div><span>Conta atual</span><b>' + brl(r.contaAtual) + '</b></div><div><span>Nova conta (distribuidora + assinatura)</span><b>' + brl(r.novaConta) + '</b></div>' +
        '<div><span>Assinatura Facile / mês</span><b>' + brl(r.assinatura) + '</b></div><div class="dest"><span>Economia por mês</span><b>' + brl(r.economiaMes) + '</b></div><div class="dest"><span>Economia por ano</span><b>' + brl0(r.economiaAno) + ' · ' + pct(r.pct) + '</b></div>' +
        (r.valido ? '' : '<div class="aviso-c">Atenção: a tarifa da assinatura fica abaixo do mínimo de referência desta distribuidora. Revise o plano antes de enviar.</div>') +
        (r.compensada <= 0 ? '<div class="aviso-c">O consumo está abaixo do mínimo da ligação: não há energia para compensar.</div>' : '')
        : '<div style="grid-column:1/-1"><span>Informe o consumo (kWh) ou o valor da conta para calcular.</span></div>';
    };
    f.addEventListener('input', calcular); f.addEventListener('change', calcular);
    f.addEventListener('click', function (ev) { var b = ev.target.closest('[data-plano]'); if (!b) return; plano = +b.dataset.plano; f.querySelectorAll('[data-plano]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); calcular(); });
    f.addEventListener('submit', function (ev) {
      ev.preventDefault(); var r = f._r; if (!r || r.compensada <= 0) { toast('Informe um consumo acima do mínimo da ligação'); return; }
      var d = T[+f.dist.value], p = PLANOS[plano];
      var calc = { contaAtual: r.contaAtual, novaConta: r.novaConta, assinatura: r.assinatura, impostos: r.impostos, concessionaria: r.concessionaria, fioB: r.fioB,
        economiaMes: r.economiaMes, economiaAno: r.economiaAno, pct: r.pct, compensada: r.compensada, tarifaAssinatura: r.tarifaAssinatura, tarifaCheia: r.tarifaCheia, irec: r.irec, valido: r.valido };
      var reg = { cnpj: l.cnpj, distribuidora_uf: d.uf, distribuidora: d.nome, classe: f.classe.value, ligacao: f.ligacao.value, consumo_kwh: f._kwh, ilum_publica: +f.ip.value || 0,
        bandeira: +f.band.value, desconto: p[0], fidelidade_meses: p[1], fio_b: f.fiob.checked, calculo: calc, observacoes: f.obs.value.trim() || null };
      f.querySelector('[type=submit]').disabled = true;
      db.criarProposta(reg).then(function (prop) {
        var campos = { consumo_kwh: f._kwh, distribuidora: d.uf + ' · ' + d.nome, valor_estimado: Math.round(r.assinatura) };
        if (+f.conta.value) campos.valor_conta = +f.conta.value;
        return db.editar(l, campos).then(function () { return prop; });
      }).then(function (prop) { toast('Proposta ' + prop.numero + ' salva'); abrirLead(l.cnpj); desenhar(); })
        .catch(function (e) { f.querySelector('[type=submit]').disabled = false; toast('Não consegui salvar: ' + (e.message || e)); });
    });
    calcular();
  }

  /* ===================== contrato ===================== */
  function modalContrato(p) {
    var l = CRM.find(function (x) { return x.cnpj === p.cnpj; }) || {};
    document.getElementById('camada').insertAdjacentHTML('beforeend', '<div class="modal" id="m-ct"><form class="card" id="form-ct"><h2>Contrato da proposta ' + esc(p.numero) + '</h2>' +
      '<p class="ajuda">Gera a minuta com os dados abaixo. Envie pela sua plataforma de assinatura (ZapSign, Clicksign…) e cole o link aqui depois.</p><div class="form-g">' +
      '<div class="cp full"><label>Razão social</label><input name="razao" required value="' + esc(l.razao || '') + '"></div>' +
      '<div class="cp full"><label>Endereço da empresa</label><input name="endereco" value="' + esc([titulo(l.bairro), titulo(l.municipio), l.uf].filter(Boolean).join(', ')) + '"></div>' +
      '<div class="cp"><label>Representante legal *</label><input name="rep" required maxlength="120" value="' + esc(l.contato_nome || '') + '"></div>' +
      '<div class="cp"><label>Cargo</label><input name="cargo" maxlength="80" value="' + esc(l.contato_cargo || 'Sócio administrador') + '"></div>' +
      '<div class="cp full"><label>E-mail do representante (para a assinatura)</label><input name="email" type="email" value="' + esc(l.contato_email || '') + '"></div>' +
      '<div class="cp"><label>Nº da instalação / UC *</label><input name="uc" required maxlength="30" placeholder="está na conta de luz"></div>' +
      '<div class="cp"><label>Início previsto</label><input name="inicio" type="date" value="' + hoje(30) + '"></div>' +
      '<div class="cp full"><label>Endereço da unidade consumidora</label><input name="ucend" placeholder="se for diferente do endereço da empresa"></div>' +
      '<div class="cp full"><label>Observações</label><textarea name="obs" maxlength="600"></textarea></div></div>' +
      '<div class="rodape-modal"><button class="mini" type="button" data-fechar-modal>Cancelar</button><button class="mini verde" type="submit">Gerar contrato</button></div></form></div>');
    var f = document.getElementById('form-ct');
    f.addEventListener('submit', function (ev) {
      ev.preventDefault(); f.querySelector('[type=submit]').disabled = true;
      db.criarContrato({ proposta_id: p.id, cnpj: p.cnpj, razao: f.razao.value.trim(), endereco: f.endereco.value.trim() || null, representante_nome: f.rep.value.trim(),
        representante_cargo: f.cargo.value.trim() || null, representante_email: f.email.value.trim() || null, uc_numero: f.uc.value.trim(), uc_endereco: f.ucend.value.trim() || null,
        distribuidora: p.distribuidora_uf + ' · ' + p.distribuidora, desconto: p.desconto, fidelidade_meses: p.fidelidade_meses, consumo_kwh: p.consumo_kwh,
        inicio_previsto: f.inicio.value || null, observacoes: f.obs.value.trim() || null })
        .then(function (c) { toast('Contrato ' + c.numero + ' gerado'); abrirDoc(contratoHtml(c, p)); abrirLead(p.cnpj); desenhar(); })
        .catch(function (e) { f.querySelector('[type=submit]').disabled = false; toast('Não consegui gerar: ' + (e.message || e)); });
    });
  }

  /* ===================== documentos para imprimir / PDF ===================== */
  var LOGO_FACILE = '<svg viewBox="0 0 311 92" width="190" role="img" aria-label="Facile Soluções em Energia"><g transform="translate(0 4)"><defs><linearGradient id="lgf" gradientUnits="userSpaceOnUse" x1="12" y1="58" x2="46" y2="8"><stop offset="0" stop-color="#0FA968"/><stop offset="1" stop-color="#1FD27F"/></linearGradient></defs><path d="M22 57 V29 a16 16 0 0 1 16 -16 h2" fill="none" stroke="url(#lgf)" stroke-width="10" stroke-linecap="round"/><path d="M12 35 H33" fill="none" stroke="url(#lgf)" stroke-width="10" stroke-linecap="round"/><circle cx="52" cy="13" r="7.5" fill="#F5B700"/></g><text x="82" y="58" font-family="Sora, Arial, sans-serif" font-weight="600" font-size="64" letter-spacing="-2.2" fill="#06140F">facile</text><text x="84" y="86" font-family="Inter, Arial, sans-serif" font-weight="500" font-size="13.5" letter-spacing="3.2" fill="#06140F" opacity=".72">SOLUÇÕES EM ENERGIA</text></svg>';
  function docBase(titulo2, corpo) {
    return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + esc(titulo2) + '</title>' +
      '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600&family=Inter:wght@400;500;600&family=Instrument+Serif:ital@1&display=swap">' +
      '<style>@page{size:A4;margin:16mm 16mm 18mm}*{box-sizing:border-box}body{margin:0;font:400 10.5pt/1.55 Inter,Arial,sans-serif;color:#0A1F17}h1,h2,h3{font-family:Sora,Arial,sans-serif;letter-spacing:-.02em;margin:0}h1{font-size:22pt;line-height:1.1}h1 em,h2 em{font-family:"Instrument Serif",serif;font-weight:400;color:#0A8A50}h2{font-size:13pt;margin:18px 0 6px}' +
      '.topo{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:2px solid #1FD27F;padding-bottom:12px;margin-bottom:16px}.topo small{display:block;text-align:right;color:#55665C;font-size:9pt}' +
      'table{width:100%;border-collapse:collapse;margin:6px 0}td,th{padding:7px 9px;border-bottom:1px solid #DDE6DE;text-align:left;vertical-align:top}th{background:#E8EFE7;font-size:9pt}td.v,th.v{text-align:right}' +
      '.dest{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:14px 0}.dest div{border-radius:12px;padding:12px;background:#06140F;color:#EEF5EF}.dest span{display:block;font-size:8.5pt;opacity:.75}.dest b{font:600 15pt Sora,Arial;color:#fff}.dest div.v b{color:#1FD27F}' +
      '.nota{font-size:8.5pt;color:#55665C}.minuta{border:2px dashed #B4472C;color:#B4472C;padding:8px 12px;border-radius:10px;font-weight:600;margin-bottom:14px;font-size:9.5pt}.clausula{margin:8px 0}.clausula b{font-family:Sora,Arial}' +
      '.ass{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:46px}.ass div{border-top:1px solid #0A1F17;padding-top:6px;font-size:9pt}' +
      '@media screen{body{max-width:820px;margin:28px auto 60px;padding:0 28px}}.barra{position:fixed;top:10px;right:10px}.barra button{font:600 11pt Inter;padding:10px 18px;border-radius:999px;border:0;background:#1FD27F;cursor:pointer}@media print{.barra{display:none}}</style></head><body>' +
      '<div class="barra"><button onclick="window.print()">Salvar em PDF / imprimir</button></div>' + corpo + '</body></html>';
  }
  function abrirDoc(html) {
    var w = window.open('', '_blank');
    if (!w) { toast('Permita janelas pop-up para abrir o documento'); return; }
    w.document.open(); w.document.write(html); w.document.close();
  }
  function propostaHtml(p) {
    var l = CRM.find(function (x) { return x.cnpj === p.cnpj; }) || {}, c = p.calculo || {};
    var fid = p.fidelidade_meses ? 'Contrato de ' + p.fidelidade_meses + ' meses' : 'Sem fidelidade';
    return docBase('Proposta ' + p.numero, '<div class="topo">' + LOGO_FACILE + '<small>Proposta comercial <b>' + esc(p.numero) + '</b><br>Emitida em ' + fmtData(p.criado_em) + ' · válida até ' + fmtData(p.validade) + '</small></div>' +
      '<h1>Energia solar por assinatura para <em>' + esc(nomeLead(l)) + '</em></h1>' +
      '<p style="margin-top:8px">' + esc(titulo(l.razao)) + ' · CNPJ ' + esc(fmtCnpj(p.cnpj)) + (l.contato_nome ? ' · A/C ' + esc(l.contato_nome) : '') + '</p>' +
      '<div class="dest"><div class="v"><span>Economia por mês</span><b>' + brl(c.economiaMes) + '</b></div><div class="v"><span>Economia por ano</span><b>' + brl0(c.economiaAno) + '</b></div><div><span>Redução na conta</span><b>' + pct(c.pct) + '</b></div></div>' +
      '<h2>Como fica a sua conta</h2><table><tr><th>Item</th><th class="v">Hoje</th><th class="v">Com a Facile</th></tr>' +
      '<tr><td>Conta da distribuidora (' + esc(p.distribuidora_uf + ' · ' + p.distribuidora) + ')</td><td class="v">' + brl(c.contaAtual) + '</td><td class="v">' + brl((c.impostos || 0) + (c.concessionaria || 0)) + '</td></tr>' +
      '<tr><td>Assinatura Facile (energia compensada com ' + pct(p.desconto) + ' de desconto)</td><td class="v">—</td><td class="v">' + brl(c.assinatura) + '</td></tr>' +
      '<tr><th>Total por mês</th><th class="v">' + brl(c.contaAtual) + '</th><th class="v">' + brl(c.novaConta) + '</th></tr></table>' +
      '<h2>Condições</h2><table><tr><td>Plano</td><td>' + pct(p.desconto) + ' de desconto sobre a energia compensada · ' + fid + '</td></tr>' +
      '<tr><td>Consumo considerado</td><td>' + num(p.consumo_kwh) + ' kWh/mês · ' + num(Math.round(c.compensada || 0)) + ' kWh compensados (ligação ' + ({ monofasico: 'monofásica', bifasico: 'bifásica', trifasico: 'trifásica' }[p.ligacao] || esc(p.ligacao)) + ', classe ' + esc(p.classe) + ')</td></tr>' +
      '<tr><td>Investimento e obra</td><td>Nenhum. A energia vem de usinas solares fora do seu imóvel e chega como crédito na conta, pela mesma distribuidora.</td></tr>' +
      '<tr><td>Certificados de energia renovável</td><td>Cerca de ' + num(c.irec || 0) + ' I-REC por ano para relatórios ESG (opcional)</td></tr>' +
      (p.observacoes ? '<tr><td>Observações</td><td>' + esc(p.observacoes) + '</td></tr>' : '') + '</table>' +
      '<h2>Próximos passos</h2><p>1. Aceite desta proposta · 2. Assinatura do contrato digital · 3. Cadastro da sua unidade consumidora na usina · 4. Os créditos começam a aparecer na conta após o processamento pela distribuidora.</p>' +
      '<p class="nota" style="margin-top:16px">Estimativa com tarifas de referência da distribuidora, ICMS do estado e PIS/COFINS médios' + (p.fio_b ? ', incluindo o Fio B da Lei 14.300' : '') + '. O mínimo da ligação, a iluminação pública e os impostos continuam com a distribuidora. Os valores finais dependem da fatura, da bandeira do mês e da disponibilidade da usina.</p>' +
      '<p class="nota">' + esc(FACILE.nome) + ' · ' + esc(FACILE.razao) + ' · CNPJ ' + FACILE.cnpj + ' · ' + esc(FACILE.endereco) + ' · ' + FACILE.tel + ' · ' + FACILE.email + '</p>');
  }
  function contratoHtml(c, p) {
    var fid = c.fidelidade_meses ? 'pelo prazo mínimo de ' + c.fidelidade_meses + ' meses' : 'por prazo indeterminado, sem fidelidade';
    return docBase('Contrato ' + c.numero, '<div class="topo">' + LOGO_FACILE + '<small>Contrato <b>' + esc(c.numero) + '</b>' + (p ? '<br>Proposta ' + esc(p.numero) : '') + '</small></div>' +
      '<div class="minuta">MINUTA PARA REVISÃO JURÍDICA · Modelo gerado pelo Faro Energy. Valide com o advogado de energia antes de enviar para assinatura.</div>' +
      '<h1>Contrato de adesão à <em>energia solar por assinatura</em></h1>' +
      '<h2>Partes</h2><p><b>CONTRATADA:</b> ' + esc(FACILE.razao) + ' (' + esc(FACILE.nome) + '), CNPJ ' + FACILE.cnpj + ', ' + esc(FACILE.endereco) + '.</p>' +
      '<p><b>CONTRATANTE:</b> ' + esc(c.razao) + ', CNPJ ' + esc(fmtCnpj(c.cnpj)) + (c.endereco ? ', ' + esc(c.endereco) : '') + ', representada por ' + esc(c.representante_nome) + (c.representante_cargo ? ' (' + esc(c.representante_cargo) + ')' : '') + '.</p>' +
      '<h2>Cláusulas</h2>' +
      '<p class="clausula"><b>1. Objeto.</b> Adesão da CONTRATANTE ao modelo de geração compartilhada de energia solar, nos termos da Lei 14.300/2022 e da regulação da ANEEL, para compensação de créditos de energia na unidade consumidora nº <b>' + esc(c.uc_numero) + '</b>' + (c.uc_endereco ? ' (' + esc(c.uc_endereco) + ')' : '') + ', atendida pela distribuidora ' + esc(c.distribuidora) + '.</p>' +
      '<p class="clausula"><b>2. Preço.</b> A CONTRATANTE pagará mensalmente à CONTRATADA o valor da energia efetivamente compensada, apurado na fatura da distribuidora, com desconto de <b>' + pct(c.desconto) + '</b> sobre a tarifa de energia e de uso do sistema de distribuição (TE + TUSD, sem tributos). Permanecem sob responsabilidade da CONTRATANTE, junto à distribuidora, o custo de disponibilidade, a iluminação pública, os tributos e demais encargos.</p>' +
      '<p class="clausula"><b>3. Prazo.</b> Este contrato vigora ' + fid + ', com início previsto em ' + (c.inicio_previsto ? fmtData(c.inicio_previsto) : 'data a ser confirmada') + ', condicionado ao cadastro da unidade consumidora junto à distribuidora.</p>' +
      '<p class="clausula"><b>4. Faturamento.</b> A CONTRATADA emitirá a cobrança mensal após a leitura da fatura da distribuidora, com vencimento informado na cobrança, por boleto ou PIX.</p>' +
      '<p class="clausula"><b>5. Obrigações da CONTRATANTE.</b> Manter a unidade consumidora ativa e em dia com a distribuidora; enviar a fatura mensal quando solicitada; informar alterações de titularidade ou de consumo.</p>' +
      '<p class="clausula"><b>6. Obrigações da CONTRATADA.</b> Destinar os créditos de energia à unidade consumidora; apresentar mensalmente o demonstrativo da energia compensada e do desconto aplicado.</p>' +
      '<p class="clausula"><b>7. Rescisão.</b> ' + (c.fidelidade_meses ? 'A rescisão antes do prazo mínimo, sem justa causa, sujeita a parte que der causa à multa prevista em política comercial vigente, proporcional ao período restante. ' : '') + 'Qualquer parte pode encerrar o contrato com aviso prévio de 90 dias, respeitados os ciclos de compensação junto à distribuidora.</p>' +
      '<p class="clausula"><b>8. Dados pessoais.</b> As partes tratarão os dados pessoais envolvidos exclusivamente para a execução deste contrato, conforme a Lei 13.709/2018 (LGPD).</p>' +
      '<p class="clausula"><b>9. Foro.</b> Fica eleito o foro da comarca de Natal/RN.</p>' +
      (c.observacoes ? '<p class="clausula"><b>Observações.</b> ' + esc(c.observacoes) + '</p>' : '') +
      '<p style="margin-top:16px">Natal/RN, ____ de ______________ de ______.</p>' +
      '<div class="ass"><div>' + esc(FACILE.razao) + '<br>CONTRATADA</div><div>' + esc(c.representante_nome) + '<br>' + esc(c.razao) + ' · CONTRATANTE</div></div>');
  }

  /* ===================== eventos ===================== */
  document.addEventListener('click', function (ev) {
    var t = ev.target, el;
    if ((el = t.closest('.abas [data-aba]'))) { irPara(el.dataset.aba); return; }
    if ((el = t.closest('[data-modo]'))) { MODO = el.dataset.modo; localStorage.setItem('fe_modo_funil', MODO); desenhar(); return; }
    if ((el = t.closest('[data-lead]'))) { abrirLead(el.dataset.lead); return; }
    if ((el = t.closest('tr[data-cnpj]'))) { abrirLead(el.dataset.cnpj); return; }
    if ((el = t.closest('[data-add-funil]'))) {
      var lead = (window.LEADS || []).find(function (x) { return x.cnpj === el.dataset.addFunil; }); if (!lead) return;
      el.disabled = true;
      db.adicionar(lead).then(function () { toast('Adicionado ao funil'); desenhar(); irPara('funil'); abrirLead(lead.cnpj); }).catch(function (e) { el.disabled = false; toast('Não consegui adicionar: ' + (e.message || e)); });
      return;
    }
    if ((el = t.closest('[data-tipo]'))) { TIPO = el.dataset.tipo; document.querySelectorAll('[data-tipo]').forEach(function (b) { b.setAttribute('aria-pressed', b === el); }); return; }
    if (t.closest('[data-registrar]') && ATUAL) {
      var txt = (document.getElementById('reg-txt').value || '').trim(); if (!txt) { toast('Escreva o que aconteceu'); return; }
      var campos = {};
      if (document.getElementById('reg-ret').checked) { campos.proxima_data = hoje(+document.getElementById('reg-dias').value); if (!ATUAL.proxima_acao) campos.proxima_acao = 'Retomar contato'; }
      if (TIPO !== 'nota' && (ATUAL.etapa === 'novo' || ATUAL.etapa === 'contatar')) campos.etapa = 'em_contato';
      registrar(ATUAL, TIPO, txt, campos).then(function () { toast('Contato registrado'); abrirLead(ATUAL.cnpj); desenhar(); }).catch(function (e) { toast(e.message || 'Não consegui registrar'); });
      return;
    }
    if ((el = t.closest('[data-feito]'))) { var lf = CRM.find(function (x) { return x.cnpj === el.dataset.feito; }); if (lf) registrar(lf, 'nota', 'Feito: ' + (lf.proxima_acao || 'próximo passo'), { proxima_acao: null, proxima_data: null }).then(function () { toast('Feito. Abra o lead para combinar o próximo passo'); desenhar(); }); return; }
    if ((el = t.closest('[data-adiar]'))) { var la = CRM.find(function (x) { return x.cnpj === el.dataset.adiar; }); if (la) { var base = la.proxima_data && la.proxima_data > hoje(0) ? new Date(la.proxima_data + 'T12:00:00') : new Date(); base.setDate(base.getDate() + 2); var nd = base.toISOString().slice(0, 10); registrar(la, 'nota', 'Adiado para ' + fmtData(nd), { proxima_data: nd }).then(function () { toast('Adiado para ' + fmtData(nd)); desenhar(); }); } return; }
    if ((el = t.closest('[data-nova-proposta]'))) { modalProposta(CRM.find(function (x) { return x.cnpj === el.dataset.novaProposta; })); return; }
    if (t.closest('[data-fechar-modal]')) { var m = t.closest('.modal'); if (m) m.remove(); return; }
    if ((el = t.closest('[data-doc-prop]'))) { var pp = PROPS.find(function (x) { return String(x.id) === el.dataset.docProp; }); if (pp) abrirDoc(propostaHtml(pp)); return; }
    if ((el = t.closest('[data-doc-ct]'))) { var cc = CTS.find(function (x) { return String(x.id) === el.dataset.docCt; }); if (cc) abrirDoc(contratoHtml(cc, PROPS.find(function (x) { return x.id === cc.proposta_id; }))); return; }
    if ((el = t.closest('[data-prop-st]'))) {
      var a = el.dataset.propSt.split('|'), pr = PROPS.find(function (x) { return String(x.id) === a[0]; }); if (!pr) return;
      db.editarProposta(pr, { status: a[1] }).then(function () { toast('Proposta ' + pr.numero + ': ' + ST_PROP[a[1]][0].toLowerCase()); abrirLead(pr.cnpj); desenhar(); }).catch(function (e) { toast(e.message); });
      return;
    }
    if ((el = t.closest('[data-novo-ct]'))) { modalContrato(PROPS.find(function (x) { return String(x.id) === el.dataset.novoCt; })); return; }
    if ((el = t.closest('[data-ct-st]'))) {
      var b2 = el.dataset.ctSt.split('|'), ct = CTS.find(function (x) { return String(x.id) === b2[0]; }); if (!ct) return;
      var cs = { status: b2[1] };
      if (b2[1] === 'enviado') { var lk = prompt('Cole o link da assinatura (ZapSign, Clicksign…), se tiver:', ct.assinatura_link || ''); if (lk === null) return; if (lk.trim()) { if (!/^https:\/\//i.test(lk.trim())) { toast('O link precisa começar com https://'); return; } cs.assinatura_link = lk.trim(); } }
      if (b2[1] === 'assinado') cs.assinado_em = hoje(0);
      if (b2[1] === 'cancelado' && !confirm('Cancelar o contrato ' + ct.numero + '?')) return;
      db.editarContrato(ct, cs).then(function () { toast('Contrato ' + ct.numero + ': ' + ST_CT[b2[1]][0].toLowerCase()); abrirLead(ct.cnpj); desenhar(); }).catch(function (e) { toast(e.message); });
    }
  });
  document.addEventListener('submit', function (ev) {
    if (ev.target.id !== 'form-lead' || !ATUAL) return;
    ev.preventDefault();
    var f = new FormData(ev.target), l = ATUAL, nova = String(f.get('etapa'));
    var nn = function (k) { var v = String(f.get(k) || '').trim(); return v === '' ? null : v; };
    var numv = function (k) { var v = String(f.get(k) || '').trim(); return v === '' ? null : Math.max(0, +v); };
    var campos = { responsavel: nn('responsavel'), proxima_acao: nn('proxima_acao'), proxima_data: nn('proxima_data'), contato_nome: nn('contato_nome'), contato_cargo: nn('contato_cargo'),
      contato_telefone: nn('contato_telefone'), contato_email: nn('contato_email'), valor_conta: numv('valor_conta'), consumo_kwh: numv('consumo_kwh') };
    if (f.has('motivo_perda')) campos.motivo_perda = nn('motivo_perda');
    if (campos.valor_conta && l.etapa !== 'conta_recebida' && ['novo', 'contatar', 'em_contato'].indexOf(nova) >= 0) nova = 'conta_recebida';
    if (nova !== l.etapa && !campos.proxima_acao && !campos.proxima_data) { delete campos.proxima_acao; delete campos.proxima_data; }
    (nova !== l.etapa ? mudarEtapa(l, nova) : Promise.resolve()).then(function () { return db.editar(l, campos); })
      .then(function () { toast('Jornada salva'); abrirLead(l.cnpj); desenhar(); }).catch(function (e) { if (e.message !== 'cancelado') toast('Não consegui salvar: ' + (e.message || e)); });
  });

  /* ficha da busca: botão "Adicionar ao funil" */
  var fichaOriginal = window.ficha;
  window.ficha = function (l) {
    fichaOriginal(l);
    var ja = CRM.some(function (c) { return c.cnpj === l.cnpj; });
    var acoes = document.querySelector('.ficha .acoes');
    if (acoes) acoes.insertAdjacentHTML('afterbegin', ja ? '<button class="btn tinta" type="button" data-lead="' + l.cnpj + '"><span>Abrir no funil</span><span class="seta">↗</span></button>'
      : '<button class="btn tinta" type="button" data-add-funil="' + l.cnpj + '"><span>Adicionar ao funil</span><span class="seta">＋</span></button>');
  };

  window.FE_CRM = { iniciar: function (email) { window.__feEmail = email || ''; return db.carregar().then(desenhar).then(function () { if (window.FE_ASSIN) window.FE_ASSIN.iniciar(); }).catch(function (e) { console.warn('CRM', e); }); },
    desenhar: desenhar, dados: function () { return { CRM: CRM, PROPS: PROPS, CTS: CTS }; }, abrirLead: abrirLead, nomeLead: nomeLead, eu: eu };
  // se a tela do app já abriu antes deste arquivo carregar (demonstração), inicia agora
  if (!document.getElementById('tela-app').hidden) window.FE_CRM.iniciar(DEMO ? '' : (document.getElementById('quem').textContent || ''));
})();
