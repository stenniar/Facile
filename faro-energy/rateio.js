/**
 * Calcula ocupação da usina e alertas de sobra ou falta de energia.
 * @param {Object} usina - { geracao_esperada_kwh_mes, potencia_kwp, distribuidora, uc_geradora }
 * @param {Array} assinantes - lista de assinantes da usina com { uc, razao_social, consumo_medio_kwh, percentual_rateio, status }
 */
export function calcularOcupacaoUsina(usina, assinantes = []) {
  const ativos = assinantes.filter((a) => a.status === "ativo");
  const geracaoEsperada = Number(usina.geracao_esperada_kwh_mes || 0);

  const somaPercentual = ativos.reduce(
    (acc, item) => acc + Number(item.percentual_rateio || 0),
    0
  );

  const somaConsumoKwh = ativos.reduce(
    (acc, item) => acc + Number(item.consumo_medio_kwh || 0),
    0
  );

  const kwhAlocadoPorPercentual = (geracaoEsperada * somaPercentual) / 100;
  const saldoKwh = Number((geracaoEsperada - kwhAlocadoPorPercentual).toFixed(2));
  const saldoPercentual = Number((100 - somaPercentual).toFixed(3));

  const alertas = [];
  if (somaPercentual > 100) {
    alertas.push({
      tipo: "erro",
      mensagem: `Percentual total (${somaPercentual.toFixed(2)}%) ultrapassa 100% da usina.`
    });
  } else if (somaPercentual < 100) {
    alertas.push({
      tipo: "aviso",
      mensagem: `Sobra de ${saldoPercentual.toFixed(2)}% de rateio (${Math.max(saldoKwh, 0).toFixed(0)} kWh/mês estimados disponíveis).`
    });
  }

  if (somaConsumoKwh > geracaoEsperada && geracaoEsperada > 0) {
    alertas.push({
      tipo: "info",
      mensagem: `Demanda média dos assinantes (${somaConsumoKwh.toFixed(0)} kWh) supera a geração esperada (${geracaoEsperada.toFixed(0)} kWh).`
    });
  }

  return {
    totalAssinantesAtivos: ativos.length,
    somaPercentual: Number(somaPercentual.toFixed(3)),
    saldoPercentual,
    kwhAlocadoPorPercentual: Number(kwhAlocadoPorPercentual.toFixed(2)),
    saldoKwh,
    somaConsumoKwh: Number(somaConsumoKwh.toFixed(2)),
    alertas
  };
}

/**
 * Gera CSV base de rateio pronto para ajuste conforme layout oficial de cada distribuidora.
 */
export function gerarCsvRateio(usina, assinantes = [], competencia = "") {
  const ativos = assinantes.filter((a) => a.status === "ativo");
  const header = [
    "competencia",
    "distribuidora",
    "uc_geradora",
    "uc_beneficiaria",
    "razao_social",
    "percentual_rateio",
    "consumo_medio_kwh"
  ].join(";");

  const linhas = ativos.map((a) =>
    [
      competencia,
      usina.distribuidora || "",
      usina.uc_geradora || "",
      a.uc || "",
      `"${String(a.razao_social || "").replace(/"/g, '""')}"`,
      String(Number(a.percentual_rateio || 0)).replace(".", ","),
      String(Number(a.consumo_medio_kwh || 0)).replace(".", ",")
    ].join(";")
  );

  return [header, ...linhas].join("\n");
}