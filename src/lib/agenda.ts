// Lógica pura do agendador — sem React, sem navegador. Testável isolada.
// Horários são minutos desde a meia-noite (9h = 540) pra conta de conflito ser simples.
// Datas são strings "AAAA-MM-DD" (sem fuso, sem surpresa de timezone).

export interface Servico {
  id: string;
  nome: string;
  duracaoMin: number;
  preco: number;
  descricao: string;
}

export interface Profissional {
  id: string;
  nome: string;
  especialidade: string;
}

export type StatusAgendamento = "confirmado" | "concluido" | "cancelado";

export interface Agendamento {
  id: string;
  cliente: string;
  telefone: string;
  servicoId: string;
  profissionalId: string;
  data: string; // AAAA-MM-DD
  inicioMin: number;
  status: StatusAgendamento;
}

// --- Catálogo fictício de exemplo -------------------------------------------
export const SERVICOS: Servico[] = [
  { id: "corte", nome: "Corte social", duracaoMin: 40, preco: 45, descricao: "Tesoura e máquina, acabamento na navalha" },
  { id: "degrade", nome: "Degradê / fade", duracaoMin: 50, preco: 55, descricao: "Degradê na máquina com desenho" },
  { id: "barba", nome: "Barba completa", duracaoMin: 30, preco: 40, descricao: "Toalha quente, navalha e óleo" },
  { id: "combo", nome: "Corte + barba", duracaoMin: 70, preco: 75, descricao: "O combo clássico, sai daqui novo" },
  { id: "sobrancelha", nome: "Sobrancelha", duracaoMin: 15, preco: 20, descricao: "Limpeza e desenho" },
  { id: "pigmentacao", nome: "Pigmentação", duracaoMin: 60, preco: 90, descricao: "Cobertura de falhas com pigmento" },
];

export const PROFISSIONAIS: Profissional[] = [
  { id: "rafa", nome: "Rafa (exemplo)", especialidade: "Degradê e desenho" },
  { id: "diego", nome: "Diego (exemplo)", especialidade: "Corte social e barba" },
  { id: "marina", nome: "Marina (exemplo)", especialidade: "Pigmentação e sobrancelha" },
];

// --- Expediente --------------------------------------------------------------
// Seg–sex 9h–19h (almoço 12h–13h), sábado 9h–17h sem almoço, domingo fechado.
export interface Expediente {
  aberturaMin: number;
  fechamentoMin: number;
  almoco?: { inicioMin: number; fimMin: number };
}

export function diaSemana(dataISO: string): number {
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay(); // 0=domingo
}

export function expedienteDoDia(dataISO: string): Expediente | null {
  const dia = diaSemana(dataISO);
  if (dia === 0) return null; // domingo fechado
  if (dia === 6) return { aberturaMin: 9 * 60, fechamentoMin: 17 * 60 };
  return {
    aberturaMin: 9 * 60,
    fechamentoMin: 19 * 60,
    almoco: { inicioMin: 12 * 60, fimMin: 13 * 60 },
  };
}

export function minutosParaHora(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function horaParaMinutos(hora: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hora.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

export function somarDias(dataISO: string, dias: number): string {
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia + dias));
  return d.toISOString().slice(0, 10);
}

const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export function formatarDataBR(dataISO: string): string {
  const [, mes, dia] = dataISO.split("-");
  return `${dia}/${mes} (${DIAS_SEMANA[diaSemana(dataISO)]})`;
}

// --- Conflito e grade de horários -------------------------------------------
export function fimDoAgendamento(a: Agendamento, servicos: Servico[] = SERVICOS): number {
  const servico = servicos.find((s) => s.id === a.servicoId);
  return a.inicioMin + (servico?.duracaoMin ?? 0);
}

/** Dois intervalos [início, fim) se cruzam? Encostar (um termina, outro começa) NÃO é conflito. */
export function intervalosCruzam(inicioA: number, fimA: number, inicioB: number, fimB: number): boolean {
  return inicioA < fimB && inicioB < fimA;
}

export function temConflito(
  candidato: { data: string; profissionalId: string; inicioMin: number; duracaoMin: number; ignorarId?: string },
  agendamentos: Agendamento[],
  servicos: Servico[] = SERVICOS,
): boolean {
  const fimCandidato = candidato.inicioMin + candidato.duracaoMin;
  return agendamentos.some(
    (a) =>
      a.id !== candidato.ignorarId &&
      a.status !== "cancelado" &&
      a.data === candidato.data &&
      a.profissionalId === candidato.profissionalId &&
      intervalosCruzam(candidato.inicioMin, fimCandidato, a.inicioMin, fimDoAgendamento(a, servicos)),
  );
}

/** Todos os horários de início possíveis no dia (grade de 10 em 10 min por padrão). */
export function gerarGrade(dataISO: string, duracaoMin: number, passoMin = 10): number[] {
  const expediente = expedienteDoDia(dataISO);
  if (!expediente || duracaoMin <= 0) return [];
  const horarios: number[] = [];
  for (let inicio = expediente.aberturaMin; inicio + duracaoMin <= expediente.fechamentoMin; inicio += passoMin) {
    const fim = inicio + duracaoMin;
    if (expediente.almoco && intervalosCruzam(inicio, fim, expediente.almoco.inicioMin, expediente.almoco.fimMin)) {
      continue;
    }
    horarios.push(inicio);
  }
  return horarios;
}

export interface HorarioGrade {
  inicioMin: number;
  livre: boolean;
  motivo?: "ocupado" | "passado";
}

/** Grade do dia pra um profissional, marcando ocupado/passado. */
export function gradeDoDia(
  dataISO: string,
  profissionalId: string,
  duracaoMin: number,
  agendamentos: Agendamento[],
  agora?: { hojeISO: string; agoraMin: number },
  servicos: Servico[] = SERVICOS,
): HorarioGrade[] {
  return gerarGrade(dataISO, duracaoMin).map((inicioMin) => {
    if (agora && (dataISO < agora.hojeISO || (dataISO === agora.hojeISO && inicioMin <= agora.agoraMin))) {
      return { inicioMin, livre: false, motivo: "passado" as const };
    }
    const ocupado = temConflito(
      { data: dataISO, profissionalId, inicioMin, duracaoMin },
      agendamentos,
      servicos,
    );
    return ocupado
      ? { inicioMin, livre: false, motivo: "ocupado" as const }
      : { inicioMin, livre: true };
  });
}

export function horariosLivres(
  dataISO: string,
  profissionalId: string,
  duracaoMin: number,
  agendamentos: Agendamento[],
  agora?: { hojeISO: string; agoraMin: number },
): number[] {
  return gradeDoDia(dataISO, profissionalId, duracaoMin, agendamentos, agora)
    .filter((h) => h.livre)
    .map((h) => h.inicioMin);
}

// --- Validação de novo agendamento ------------------------------------------
export interface NovoAgendamento {
  cliente: string;
  telefone: string;
  servicoId: string;
  profissionalId: string;
  data: string;
  inicioMin: number;
}

export function telefoneValido(telefone: string): boolean {
  let digitos = telefone.replace(/\D/g, "");
  // +55 (código do Brasil) colado do WhatsApp também vale.
  if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith("55")) {
    digitos = digitos.slice(2);
  }
  return digitos.length === 10 || digitos.length === 11;
}

/** Data AAAA-MM-DD que existe no calendário (2026-02-31 e 2026-13-01 não). */
export function dataValida(dataISO: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataISO)) return false;
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

/** Filtra agendamento corrompido do storage em vez de quebrar a grade. */
export function sanitizarAgendamentos(valor: unknown): Agendamento[] | null {
  if (!Array.isArray(valor)) return null;
  return valor.filter((a): a is Agendamento => {
    if (typeof a !== "object" || a === null) return false;
    const x = a as Partial<Agendamento>;
    return typeof x.id === "string" && typeof x.cliente === "string"
      && typeof x.telefone === "string" && typeof x.servicoId === "string"
      && typeof x.profissionalId === "string"
      && typeof x.data === "string" && dataValida(x.data)
      && typeof x.inicioMin === "number" && Number.isFinite(x.inicioMin)
      && (x.status === "confirmado" || x.status === "concluido" || x.status === "cancelado");
  });
}

/** Lista de erros (vazia = pode agendar). */
export function validarNovoAgendamento(
  novo: NovoAgendamento,
  agendamentos: Agendamento[],
  agora: { hojeISO: string; agoraMin: number },
  servicos: Servico[] = SERVICOS,
  profissionais: Profissional[] = PROFISSIONAIS,
): string[] {
  const erros: string[] = [];
  if (!novo.cliente.trim()) erros.push("Nome do cliente é obrigatório.");
  if (!telefoneValido(novo.telefone)) erros.push("Telefone precisa ter DDD + número (10 ou 11 dígitos).");
  const servico = servicos.find((s) => s.id === novo.servicoId);
  if (!servico) erros.push("Escolhe um serviço.");
  if (!profissionais.some((p) => p.id === novo.profissionalId)) erros.push("Escolhe um profissional.");
  if (!dataValida(novo.data)) erros.push("Data inválida.");
  if (erros.length || !servico) return erros;

  if (!expedienteDoDia(novo.data)) erros.push("Domingo a barbearia tá fechada, mano.");
  if (novo.data < agora.hojeISO) erros.push("Essa data já passou.");
  if (novo.data === agora.hojeISO && novo.inicioMin <= agora.agoraMin) {
    erros.push("Esse horário já passou hoje.");
  }
  if (!gerarGrade(novo.data, servico.duracaoMin).includes(novo.inicioMin)) {
    erros.push("Horário fora do expediente (ou cai no almoço / não cabe antes de fechar).");
  }
  if (
    temConflito(
      { data: novo.data, profissionalId: novo.profissionalId, inicioMin: novo.inicioMin, duracaoMin: servico.duracaoMin },
      agendamentos,
      servicos,
    )
  ) {
    erros.push("Esse profissional já tem cliente nesse horário.");
  }
  return erros;
}

// --- Resumo / dinheiro -------------------------------------------------------
export function agendamentosDoDia(agendamentos: Agendamento[], dataISO: string): Agendamento[] {
  return agendamentos
    .filter((a) => a.data === dataISO && a.status !== "cancelado")
    .sort((a, b) => a.inicioMin - b.inicioMin);
}

/** Receita prevista do dia: confirmado + concluído (cancelado não conta). */
export function receitaDoDia(agendamentos: Agendamento[], dataISO: string, servicos: Servico[] = SERVICOS): number {
  return agendamentosDoDia(agendamentos, dataISO).reduce((soma, a) => {
    const servico = servicos.find((s) => s.id === a.servicoId);
    return soma + (servico?.preco ?? 0);
  }, 0);
}

export function receitaPorProfissional(
  agendamentos: Agendamento[],
  dataISO: string,
  servicos: Servico[] = SERVICOS,
): { profissionalId: string; atendimentos: number; receita: number }[] {
  const mapa = new Map<string, { profissionalId: string; atendimentos: number; receita: number }>();
  for (const a of agendamentosDoDia(agendamentos, dataISO)) {
    const atual = mapa.get(a.profissionalId) ?? { profissionalId: a.profissionalId, atendimentos: 0, receita: 0 };
    atual.atendimentos += 1;
    atual.receita += servicos.find((s) => s.id === a.servicoId)?.preco ?? 0;
    mapa.set(a.profissionalId, atual);
  }
  return [...mapa.values()].sort((a, b) => b.receita - a.receita);
}

/** % do expediente do profissional já ocupado no dia (0–100). */
export function ocupacaoPercentual(
  agendamentos: Agendamento[],
  dataISO: string,
  profissionalId: string,
  servicos: Servico[] = SERVICOS,
): number {
  const expediente = expedienteDoDia(dataISO);
  if (!expediente) return 0;
  let minutosUteis = expediente.fechamentoMin - expediente.aberturaMin;
  if (expediente.almoco) minutosUteis -= expediente.almoco.fimMin - expediente.almoco.inicioMin;
  const ocupados = agendamentosDoDia(agendamentos, dataISO)
    .filter((a) => a.profissionalId === profissionalId)
    .reduce((soma, a) => soma + (fimDoAgendamento(a, servicos) - a.inicioMin), 0);
  return Math.min(100, Math.round((ocupados / minutosUteis) * 100));
}

export function proximosAgendamentos(
  agendamentos: Agendamento[],
  agora: { hojeISO: string; agoraMin: number },
  limite = 5,
): Agendamento[] {
  return agendamentos
    .filter(
      (a) =>
        a.status === "confirmado" &&
        (a.data > agora.hojeISO || (a.data === agora.hojeISO && a.inicioMin > agora.agoraMin)),
    )
    .sort((a, b) => a.data.localeCompare(b.data) || a.inicioMin - b.inicioMin)
    .slice(0, limite);
}

export function formatarBRL(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function nomeServico(id: string, servicos: Servico[] = SERVICOS): string {
  return servicos.find((s) => s.id === id)?.nome ?? id;
}

export function nomeProfissional(id: string, profissionais: Profissional[] = PROFISSIONAIS): string {
  return profissionais.find((p) => p.id === id)?.nome ?? id;
}

// --- Exemplos fictícios relativos a hoje (pra tela nunca nascer vazia) -------
export function gerarExemplos(hojeISO: string): Agendamento[] {
  // Se hoje for domingo (fechado), joga os exemplos pra segunda.
  const base = diaSemana(hojeISO) === 0 ? somarDias(hojeISO, 1) : hojeISO;
  const amanha = somarDias(base, diaSemana(somarDias(base, 1)) === 0 ? 2 : 1);
  const mk = (
    id: string, cliente: string, servicoId: string, profissionalId: string,
    data: string, hora: string, status: StatusAgendamento = "confirmado",
  ): Agendamento => ({
    id, cliente, telefone: "(11) 90000-0000", servicoId, profissionalId,
    data, inicioMin: horaParaMinutos(hora) ?? 540, status,
  });
  return [
    mk("ex1", "Cliente Exemplo A", "degrade", "rafa", base, "09:00"),
    mk("ex2", "Cliente Exemplo B", "combo", "diego", base, "10:00"),
    mk("ex3", "Cliente Exemplo C", "barba", "diego", base, "11:30"),
    mk("ex4", "Cliente Exemplo D", "pigmentacao", "marina", base, "14:00"),
    mk("ex5", "Cliente Exemplo E", "corte", "rafa", base, "15:30"),
    mk("ex6", "Cliente Exemplo F", "combo", "rafa", amanha, "09:30"),
    mk("ex7", "Cliente Exemplo G", "sobrancelha", "marina", amanha, "11:00"),
    mk("ex8", "Cliente Exemplo H", "corte", "diego", base, "16:30", "cancelado"),
  ];
}
