/* ============================================================================
   FARO ENERGY · MÓDULO 3: GESTÃO DE ASSINANTES E RATEIO DE CRÉDITOS (rateio.js)
   Compatível com <script src="..."> tradicional (escopo global via window.FaroRateio)
   ============================================================================ */

(function (global) {
  "use strict";

  function toNumber(valor, fallback = 0) {
    if (typeof valor === "number") {
      return Number.isFinite(valor) ? valor : fallback;
    }
    if (typeof valor === "string") {
      const limpo = valor.trim().replace(/\s+/g, "").replace(",", ".");
      const parsed = Number(limpo);
      return Number.isFinite(parsed) ? parsed : fallback;
    }
    return fallback;
  }

  function formatarNumeroPtBr(valor, decimais = 2) {
    const num = toNumber(valor, 0);
    return num.toLocaleString("pt-BR", {
      minimumFractionDigits: decimais,
      maximumFractionDigits: decimais
    });
  }

  function normalizarAssinante(item = {}) {
    return {
      id: item.id ?? null,
      usina_id: item.usina_id ?? null,
      contrato_id: item.contrato_id ?? null,
      cnpj: String(item.cnpj || "").replace(/\D/g, ""),
      razao_social: String(item.razao_social || "").trim(),
      uc: String(item.uc || "").trim(),
      consumo_medio_kwh: toNumber(item.consumo_medio_kwh, 0),
      percentual_rateio: toNumber(item.percentual_rateio, 0),
      status: String(item.status || "ativo").trim().toLowerCase()
    };
  }

  function normalizarUsina(usina = {}) {
    return {
      id: usina.id ?? null,
      nome: String(usina.nome || "Usina").trim(),
      distribuidora: String(usina.distribuidora || "").trim(),
      uf: String(usina.uf || "").trim().toUpperCase(),
      uc_geradora: String(usina.uc_geradora || "").trim(),
      potencia_kwp: toNumber(usina.potencia_kwp, 0),
      geracao_esperada_kwh_mes: toNumber(usina.geracao_esperada_kwh_mes, 0),
      ativa: usina.ativa !== false
    };
  }

  /**
   * Calcula ocupação da usina, saldo de rateio/kWh e alertas de sobra ou falta.
   */
  function calcularOcupacaoUsina(usinaInput = {}, assinantesInput = []) {
    const usina = normalizarUsina(usinaInput);
    const todos = Array.isArray(assinantesInput) ? assinantesInput.map(normalizarAssinante) : [];
    const ativos = todos.filter((a) => a.status === "ativo");

    const geracaoEsperada = usina.geracao_esperada_kwh_mes;
    const somaPercentual = ativos.reduce((acc, item) => acc + item.percentual_rateio, 0);
    const somaConsumoKwh = ativos.reduce((acc, item) => acc + item.consumo_medio_kwh, 0);

    const kwhAlocadoPorPercentual = (geracaoEsperada * somaPercentual) / 100;
    const saldoPercentual = Number((100 - somaPercentual).toFixed(3));
    const saldoKwh = Number((geracaoEsperada - kwhAlocadoPorPercentual).toFixed(2));
    const ocupacaoPercentualUsina =
      geracaoEsperada > 0 ? Number(((kwhAlocadoPorPercentual / geracaoEsperada) * 100).toFixed(2)) : 0;

    const alertas = [];

    if (!usina.ativa) {
      alertas.push({
        tipo: "aviso",
        codigo: "USINA_INATIVA",
        mensagem: `A usina "${usina.nome}" está marcada como inativa.`
      });
    }

    if (somaPercentual > 100.001) {
      alertas.push({
        tipo: "erro",
        codigo: "RATEIO_ACIMA_100",
        mensagem: `Soma dos percentuais (${formatarNumeroPtBr(somaPercentual, 2)}%) ultrapassa 100% da usina.`
      });
    } else if (somaPercentual < 99.999) {
      alertas.push({
        tipo: "aviso",
        codigo: "SOBRA_RATEIO",
        mensagem: `Sobra de ${formatarNumeroPtBr(saldoPercentual, 2)}% de rateio (${formatarNumeroPtBr(Math.max(saldoKwh, 0), 0)} kWh/mês estimados disponíveis).`
      });
    } else {
      alertas.push({
        tipo: "ok",
        codigo: "RATEIO_COMPLETO",
        mensagem: "Rateio alocado em 100,00% da geração da usina."
      });
    }

    if (geracaoEsperada > 0 && somaConsumoKwh > geracaoEsperada) {
      const excedenteDemanda = somaConsumoKwh - geracaoEsperada;
      alertas.push({
        tipo: "info",
        codigo: "DEMANDA_ACIMA_GERACAO",
        mensagem: `Consumo médio somado (${formatarNumeroPtBr(somaConsumoKwh, 0)} kWh) supera a geração esperada (${formatarNumeroPtBr(geracaoEsperada, 0)} kWh) em ${formatarNumeroPtBr(excedenteDemanda, 0)} kWh.`
      });
    }

    const semRateio = ativos.filter((a) => a.percentual_rateio <= 0);
    if (semRateio.length > 0) {
      alertas.push({
        tipo: "aviso",
        codigo: "ASSINANTE_SEM_PERCENTUAL",
        mensagem: `${semRateio.length} assinante(s) ativo(s) com percentual de rateio zerado (ex.: ${semRateio[0].uc || semRateio[0].razao_social}).`
      });
    }

    return {
      usina_id: usina.id,
      nome_usina: usina.nome,
      distribuidora: usina.distribuidora,
      uc_geradora: usina.uc_geradora,
      potencia_kwp: usina.potencia_kwp,
      geracao_esperada_kwh_mes: geracaoEsperada,
      total_assinantes: todos.length,
      total_assinantes_ativos: ativos.length,
      soma_percentual: Number(somaPercentual.toFixed(3)),
      saldo_percentual: saldoPercentual,
      kwh_alocado_por_percentual: Number(kwhAlocadoPorPercentual.toFixed(2)),
      saldo_kwh: saldoKwh,
      ocupacao_percentual_usina: ocupacaoPercentualUsina,
      soma_consumo_kwh: Number(somaConsumoKwh.toFixed(2)),
      alertas
    };
  }

  /**
   * Sugere percentuais proporcionais ao consumo médio sem ultrapassar 100%.
   */
  function sugerirRateioPorConsumo(assinantesInput = []) {
    const ativos = (Array.isArray(assinantesInput) ? assinantesInput : [])
      .map(normalizarAssinante)
      .filter((a) => a.status === "ativo");

    const totalConsumo = ativos.reduce((acc, a) => acc + Math.max(a.consumo_medio_kwh, 0), 0);
    if (totalConsumo <= 0 || ativos.length === 0) {
      return ativos.map((a) => ({ ...a, percentual_sugerido: 0 }));
    }

    let acumulado = 0;
    return ativos.map((a, idx) => {
      if (idx === ativos.length - 1) {
        const resto = Number(Math.max(0, 100 - acumulado).toFixed(2));
        return { ...a, percentual_sugerido: resto };
      }
      const pct = Number(((Math.max(a.consumo_medio_kwh, 0) / totalConsumo) * 100).toFixed(2));
      acumulado += pct;
      return { ...a, percentual_sugerido: pct };
    });
  }

  function escaparCsv(valor, separador = ";") {
    const str = valor === null || valor === undefined ? "" : String(valor);
    if (str.includes('"') || str.includes(separador) || str.includes("\n") || str.includes("\r")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  /**
   * Gera CSV de rateio formatado por distribuidora (Neoenergia PE/RN, Energisa PB ou padrão).
   */
  function gerarCsvRateio(usinaInput = {}, assinantesInput = [], competencia = "", opcoes = {}) {
    const usina = normalizarUsina(usinaInput);
    const ativos = (Array.isArray(assinantesInput) ? assinantesInput : [])
      .map(normalizarAssinante)
      .filter((a) => a.status === "ativo");

    const sep = opcoes.separador || ";";
    const comp = String(competencia || "").trim() || new Date().toISOString().slice(0, 7);
    const distUpper = usina.distribuidora.toUpperCase();

    let cabecalho;
    let linhas;

    if (distUpper.includes("ENERGISA")) {
      cabecalho = [
        "COMPETENCIA",
        "UNIDADE_GERADORA",
        "UNIDADE_BENEFICIARIA",
        "BENEFICIARIO",
        "CPF_CNPJ",
        "PERCENTUAL_RATEIO",
        "CONSUMO_MEDIO_KWH"
      ].join(sep);

      linhas = ativos.map((a) =>
        [
          escaparCsv(comp, sep),
          escaparCsv(usina.uc_geradora, sep),
          escaparCsv(a.uc, sep),
          escaparCsv(a.razao_social, sep),
          escaparCsv(a.cnpj, sep),
          escaparCsv(formatarNumeroPtBr(a.percentual_rateio, 2), sep),
          escaparCsv(formatarNumeroPtBr(a.consumo_medio_kwh, 0), sep)
        ].join(sep)
      );
    } else if (distUpper.includes("NEOENERGIA")) {
      cabecalho = [
        "competencia",
        "distribuidora",
        "uc_geradora",
        "uc_beneficiaria",
        "percentual_rateio",
        "nome_cliente",
        "consumo_medio_kwh"
      ].join(sep);

      linhas = ativos.map((a) =>
        [
          escaparCsv(comp, sep),
          escaparCsv(usina.distribuidora, sep),
          escaparCsv(usina.uc_geradora, sep),
          escaparCsv(a.uc, sep),
          escaparCsv(formatarNumeroPtBr(a.percentual_rateio, 2), sep),
          escaparCsv(a.razao_social, sep),
          escaparCsv(formatarNumeroPtBr(a.consumo_medio_kwh, 0), sep)
        ].join(sep)
      );
    } else {
      cabecalho = [
        "competencia",
        "distribuidora",
        "uc_geradora",
        "uc_beneficiaria",
        "razao_social",
        "percentual_rateio",
        "consumo_medio_kwh"
      ].join(sep);

      linhas = ativos.map((a) =>
        [
          escaparCsv(comp, sep),
          escaparCsv(usina.distribuidora, sep),
          escaparCsv(usina.uc_geradora, sep),
          escaparCsv(a.uc, sep),
          escaparCsv(a.razao_social, sep),
          escaparCsv(formatarNumeroPtBr(a.percentual_rateio, 2), sep),
          escaparCsv(formatarNumeroPtBr(a.consumo_medio_kwh, 0), sep)
        ].join(sep)
      );
    }

    return [cabecalho, ...linhas].join("\r\n");
  }

  /**
   * Monta payload pronto para inserir na tabela fe_rateios do Supabase.
   */
  function montarPayloadRateio(usinaInput = {}, assinantesInput = [], competencia = "", status = "rascunho") {
    const usina = normalizarUsina(usinaInput);
    const ativos = (Array.isArray(assinantesInput) ? assinantesInput : [])
      .map(normalizarAssinante)
      .filter((a) => a.status === "ativo");

    const resumo = calcularOcupacaoUsina(usina, ativos);
    const comp = String(competencia || "").trim() || new Date().toISOString().slice(0, 7);

    const itens = ativos.map((a) => ({
      assinante_id: a.id,
      contrato_id: a.contrato_id,
      cnpj: a.cnpj,
      razao_social: a.razao_social,
      uc: a.uc,
      consumo_medio_kwh: a.consumo_medio_kwh,
      percentual_rateio: a.percentual_rateio,
      kwh_estimado_compensado: Number(((usina.geracao_esperada_kwh_mes * a.percentual_rateio) / 100).toFixed(2))
    }));

    return {
      usina_id: usina.id,
      competencia: comp,
      distribuidora: usina.distribuidora,
      status: status,
      total_percentual: resumo.soma_percentual,
      total_kwh_alocado: resumo.kwh_alocado_por_percentual,
      itens_json: itens,
      enviado_em: status === "enviado" ? new Date().toISOString() : null
    };
  }

  /**
   * Dispara download do arquivo CSV no navegador.
   */
  function baixarCsvRateio(usinaInput = {}, assinantesInput = [], competencia = "", opcoes = {}) {
    if (typeof document === "undefined" || typeof URL === "undefined") {
      return gerarCsvRateio(usinaInput, assinantesInput, competencia, opcoes);
    }

    const usina = normalizarUsina(usinaInput);
    const comp = String(competencia || "").trim() || new Date().toISOString().slice(0, 7);
    const csv = gerarCsvRateio(usina, assinantesInput, comp, opcoes);
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const slugDist = (usina.distribuidora || "usina")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    const link = document.createElement("a");
    link.href = url;
    link.download = `rateio-${slugDist}-${comp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    return csv;
  }

  const FaroRateio = {
    calcularOcupacaoUsina,
    sugerirRateioPorConsumo,
    gerarCsvRateio,
    montarPayloadRateio,
    baixarCsvRateio,
    formatarNumeroPtBr
  };

  global.FaroRateio = FaroRateio;
  global.calcularOcupacaoUsina = calcularOcupacaoUsina;
  global.sugerirRateioPorConsumo = sugerirRateioPorConsumo;
  global.gerarCsvRateio = gerarCsvRateio;
  global.montarPayloadRateio = montarPayloadRateio;
  global.baixarCsvRateio = baixarCsvRateio;
})(typeof window !== "undefined" ? window : globalThis);
