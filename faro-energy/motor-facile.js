/*
 * Faro Energy · motor de cálculo da economia: CÓPIA do simulador do site da Facile (index.html, "Motor de cálculo").
 * Se as tarifas ou a regra mudarem no site, atualize aqui também (mesmas funções e mesma tabela).
 * Regra: tributos seguem sobre todo o consumo; o desconto do plano incide sobre TE + TUSD (sem tributos) da energia compensada.
 */
(function () {
  var TARIFAS = [
{"uf":"SP","nome":"EDP","te":0.388489,"tusd":0.516324,"fioB":0.19769,"icms":0.18,"min":0.560539},
{"uf":"SP","nome":"Elektro","te":0.379829,"tusd":0.545598,"fioB":0.19694,"icms":0.18,"min":0.573152},
{"uf":"SP","nome":"Enel","te":0.35763,"tusd":0.48296,"fioB":0.20475,"icms":0.18,"min":0.510788},
{"uf":"SP","nome":"CPFL Paulista","te":0.41,"tusd":0.478,"fioB":0.18801,"icms":0.18,"min":0.556964},
{"uf":"SP","nome":"CPFL Paratininga","te":0.41,"tusd":0.478,"fioB":0.18976,"icms":0.18,"min":0.556176},
{"uf":"SP","nome":"ENERGISA","te":0.268715,"tusd":0.408584,"fioB":0.16824,"icms":0.18,"min":0.407295},
{"uf":"SP","nome":"CPFL Santa Cruz","te":0.3454,"tusd":0.5179,"fioB":0.19426,"icms":0.18,"min":0.528645},
{"uf":"ES","nome":"EDP","te":0.395,"tusd":0.505,"fioB":0.18823,"icms":0.17,"min":0.566616},
{"uf":"RJ","nome":"Light","te":0.517059,"tusd":0.651941,"fioB":0.19705,"icms":0.24,"min":0.721355},
{"uf":"RJ","nome":"Enel","te":0.473482,"tusd":0.658477,"fioB":0.34028,"icms":0.24,"min":0.626013},
{"uf":"MG","nome":"CEMIG","te":0.359,"tusd":0.588,"fioB":0.2476,"icms":0.2,"min":0.5521},
{"uf":"PR","nome":"COPEL","te":0.39,"tusd":0.424,"fioB":0.15309,"icms":0.19,"min":0.517862},
{"uf":"PR","nome":"CPFL Jacarezinho","te":0.3332,"tusd":0.500431,"fioB":0.19426,"icms":0.19,"min":0.503422},
{"uf":"SC","nome":"CELESC","te":0.3182,"tusd":0.346055,"fioB":0.12386,"icms":0.17,"min":0.428604},
{"uf":"RS","nome":"RGE (CPFL)","te":0.371422,"tusd":0.54869,"fioB":0.20858,"icms":0.17,"min":0.567607},
{"uf":"RS","nome":"CEEE (Equatorial)","te":0.347575,"tusd":0.452402,"fioB":0.15996,"icms":0.17,"min":0.506473},
{"uf":"RS","nome":"Certel","te":0.3034,"tusd":0.4366,"fioB":0.24935,"icms":0.17,"min":0.420415},
{"uf":"RS","nome":"Celetro","te":0.373,"tusd":0.4344,"fioB":0.14463,"icms":0.12,"min":0.539134},
{"uf":"RS","nome":"Certaja","te":0.260141,"tusd":0.415159,"fioB":0.13603,"icms":0.17,"min":0.422565},
{"uf":"RS","nome":"Cermissões","te":0.227916,"tusd":0.52182,"fioB":0.22628,"icms":0.17,"min":0.426995},
{"uf":"RS","nome":"COPREL","te":0.2317,"tusd":0.3331,"fioB":0.07061,"icms":0.12,"min":0.388088},
{"uf":"TO","nome":"Energisa","te":0.365902,"tusd":0.645168,"fioB":0.3857,"icms":0.2,"min":0.532064},
{"uf":"GO","nome":"Equatorial","te":0.38794,"tusd":0.5355,"fioB":0.27201,"icms":0.19,"min":0.534952},
{"uf":"DF","nome":"Neoenergia","te":0.37794,"tusd":0.5355,"fioB":0.1245,"icms":0.12,"min":0.623319},
{"uf":"MT","nome":"Energisa","te":0.352474,"tusd":0.676996,"fioB":0.3009,"icms":0.17,"min":0.5961},
{"uf":"MS","nome":"Energisa","te":0.352474,"tusd":0.676996,"fioB":0.31608,"icms":0.17,"min":0.589269},
{"uf":"PA","nome":"Equatorial","te":0.3618,"tusd":0.8082,"fioB":0.38956,"icms":0.19,"min":0.637852},
{"uf":"AL","nome":"Equatorial","te":0.445648,"tusd":0.656238,"fioB":0.29832,"icms":0.2,"min":0.642267},
{"uf":"BA","nome":"Coelba","te":0.3669,"tusd":0.7091,"fioB":0.3221,"icms":0.27,"min":0.562689},
{"uf":"CE","nome":"ENEL","te":0.38255,"tusd":0.55453,"fioB":0.27092,"icms":0.2,"min":0.539025},
{"uf":"MA","nome":"Equatorial","te":0.40255,"tusd":0.56453,"fioB":0.28274,"icms":0.22,"min":0.476225},
{"uf":"PB","nome":"Energisa","te":0.347575,"tusd":0.452402,"fioB":0.21783,"icms":0.2,"min":0.469574},
{"uf":"PE","nome":"Neoenergia","te":0.26365,"tusd":0.53521,"fioB":0.22538,"icms":0.205,"min":0.58884},
{"uf":"RN","nome":"Neoenergia","te":0.418808,"tusd":0.678689,"fioB":0.24655,"icms":0.18,"min":0.569718},
{"uf":"RO","nome":"Energisa","te":0.306536,"tusd":0.599722,"fioB":0.2921,"icms":0.17,"min":0.512},
{"uf":"PI","nome":"Equatorial","te":0.3618,"tusd":0.8382,"fioB":0.38956,"icms":0.19,"min":0.657292}
];
  var PIS_COFINS = 0.05, PIS_COFINS_BAND = 0.0473;
  var FIO_B_PCT = { 2023: .15, 2024: .30, 2025: .45, 2026: .60, 2027: .75, 2028: .90 };
  var FATOR_IREC = 1.714655071101187; // aba Class_A4_IREC, E18 (equivalência TE ponta / fora de ponta)
  function precos(d) {
    var icms = d.icms, TE = d.te, TUSD = d.tusd;
    return { TEb: TE / (1 - icms) / (1 - PIS_COFINS), TUSDb: TUSD / (1 - icms) / (1 - PIS_COFINS), comp: TE + TUSD };
  }
  function bandeiraUnit(d, valor) { return valor / 100 / (1 - PIS_COFINS_BAND) / (1 - d.icms); }
  function kwhDaConta(d, conta, ip, band) {
    var pr = precos(d);
    return Math.max(0, (conta - ip) / (pr.TEb + pr.TUSDb + bandeiraUnit(d, band)));
  }
  function simular(p) {
    var d = p.dist, C = Math.max(0, p.kwh), pr = precos(d), I = Math.max(0, C - p.disp), r = {};
    r.te = C * pr.TEb; r.tusd = C * pr.TUSDb; r.band = C * bandeiraUnit(d, p.band); r.ip = p.ip;
    r.contaAtual = r.te + r.tusd + r.band + r.ip;
    r.assinatura = I * pr.comp * (1 - p.desc);
    r.impostos = C * (pr.TEb + pr.TUSDb) - C * pr.comp;
    r.disponibilidade = (C - I) * pr.comp;
    r.fioB = p.fioB ? I * d.fioB * (FIO_B_PCT[p.ano] || .9) / (1 - d.icms) / (1 - PIS_COFINS) : 0;
    r.concessionaria = r.disponibilidade + r.ip + r.fioB;
    r.novaConta = r.assinatura + r.impostos + r.concessionaria;
    r.economiaMes = r.contaAtual - r.novaConta; r.economiaAno = r.economiaMes * 12;
    r.pct = r.contaAtual > 0 ? r.economiaMes / r.contaAtual : 0;
    r.compensada = I; r.tarifaAssinatura = pr.comp * (1 - p.desc); r.valido = r.tarifaAssinatura > d.min;
    r.porBandeira = [0, 1.88, 4.46, 7.87].map(function (v) { return r.contaAtual - r.band + C * bandeiraUnit(d, v) - r.novaConta; });
    r.fidelidade = p.desc >= .25 ? 'Contrato de 24 meses' : p.desc >= .20 ? 'Contrato de 12 meses' : 'Sem fidelidade';
    r.baseCompensada = I * pr.comp;               // energia compensada a preço cheio (sem tributos)
    r.descontoValor = r.baseCompensada * p.desc;  // o desconto do plano, em reais
    r.tarifaCheia = pr.comp;
    r.irec = Math.ceil(C * FATOR_IREC * 12 / 1000); // aba Eficiencia_energetica, H41
    return r;
  }
  window.FE_MOTOR = { TARIFAS: TARIFAS, simular: simular, kwhDaConta: kwhDaConta, DISPONIBILIDADE: { monofasico: 30, bifasico: 50, trifasico: 100 } };
})();