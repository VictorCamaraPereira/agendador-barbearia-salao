import { describe, expect, it } from "vitest";
import {
  agendamentosDoDia,
  diaSemana,
  expedienteDoDia,
  formatarBRL,
  formatarDataBR,
  gerarExemplos,
  gerarGrade,
  gradeDoDia,
  horaParaMinutos,
  horariosLivres,
  intervalosCruzam,
  minutosParaHora,
  ocupacaoPercentual,
  proximosAgendamentos,
  receitaDoDia,
  receitaPorProfissional,
  sanitizarAgendamentos,
  somarDias,
  telefoneValido,
  temConflito,
  validarNovoAgendamento,
  type Agendamento,
} from "./agenda";

// 2026-12-18 é sexta, 19 sábado, 20 domingo, 21 segunda.
const SEXTA = "2026-12-18";
const SABADO = "2026-12-19";
const DOMINGO = "2026-12-20";
const SEGUNDA = "2026-12-21";

const ag = (extra: Partial<Agendamento>): Agendamento => ({
  id: "a1", cliente: "Teste", telefone: "(11) 98888-7777", servicoId: "corte",
  profissionalId: "rafa", data: SEXTA, inicioMin: 600, status: "confirmado", ...extra,
});

describe("datas e horas", () => {
  it("diaSemana sexta=5, sábado=6, domingo=0", () => {
    expect(diaSemana(SEXTA)).toBe(5);
    expect(diaSemana(SABADO)).toBe(6);
    expect(diaSemana(DOMINGO)).toBe(0);
  });
  it("minutosParaHora", () => {
    expect(minutosParaHora(540)).toBe("09:00");
    expect(minutosParaHora(575)).toBe("09:35");
    expect(minutosParaHora(1140)).toBe("19:00");
  });
  it("horaParaMinutos válido e inválido", () => {
    expect(horaParaMinutos("14:30")).toBe(870);
    expect(horaParaMinutos("25:00")).toBeNull();
    expect(horaParaMinutos("abc")).toBeNull();
    expect(horaParaMinutos("9:60")).toBeNull();
  });
  it("somarDias vira o mês/ano", () => {
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(somarDias(SEXTA, -1)).toBe("2026-12-17");
  });
  it("formatarDataBR com dia da semana", () => expect(formatarDataBR(SEXTA)).toBe("18/12 (sexta)"));
});

describe("expediente", () => {
  it("seg–sex 9–19 com almoço 12–13", () => {
    expect(expedienteDoDia(SEGUNDA)).toEqual({
      aberturaMin: 540, fechamentoMin: 1140, almoco: { inicioMin: 720, fimMin: 780 },
    });
  });
  it("sábado 9–17 sem almoço", () => {
    expect(expedienteDoDia(SABADO)).toEqual({ aberturaMin: 540, fechamentoMin: 1020 });
  });
  it("domingo fechado", () => expect(expedienteDoDia(DOMINGO)).toBeNull());
});

describe("intervalos e conflito", () => {
  it("cruzamento simples", () => expect(intervalosCruzam(600, 640, 630, 670)).toBe(true));
  it("encostar não é conflito", () => expect(intervalosCruzam(600, 640, 640, 680)).toBe(false));
  it("separados não cruzam", () => expect(intervalosCruzam(600, 640, 700, 740)).toBe(false));
  it("conflito mesmo profissional/dia", () => {
    expect(temConflito({ data: SEXTA, profissionalId: "rafa", inicioMin: 620, duracaoMin: 40 }, [ag({})])).toBe(true);
  });
  it("outro profissional não conflita", () => {
    expect(temConflito({ data: SEXTA, profissionalId: "diego", inicioMin: 620, duracaoMin: 40 }, [ag({})])).toBe(false);
  });
  it("outro dia não conflita", () => {
    expect(temConflito({ data: SEGUNDA, profissionalId: "rafa", inicioMin: 620, duracaoMin: 40 }, [ag({})])).toBe(false);
  });
  it("cancelado libera o horário", () => {
    expect(temConflito({ data: SEXTA, profissionalId: "rafa", inicioMin: 600, duracaoMin: 40 }, [ag({ status: "cancelado" })])).toBe(false);
  });
  it("concluído continua ocupando (histórico)", () => {
    expect(temConflito({ data: SEXTA, profissionalId: "rafa", inicioMin: 600, duracaoMin: 40 }, [ag({ status: "concluido" })])).toBe(true);
  });
  it("ignorarId permite remarcar o próprio", () => {
    expect(temConflito({ data: SEXTA, profissionalId: "rafa", inicioMin: 600, duracaoMin: 40, ignorarId: "a1" }, [ag({})])).toBe(false);
  });
  it("começar exatamente no fim do anterior pode", () => {
    // corte 10:00–10:40, próximo 10:40
    expect(temConflito({ data: SEXTA, profissionalId: "rafa", inicioMin: 640, duracaoMin: 30 }, [ag({})])).toBe(false);
  });
});

describe("grade de horários", () => {
  it("domingo não tem grade", () => expect(gerarGrade(DOMINGO, 40)).toEqual([]));
  it("grade respeita abertura e fechamento", () => {
    const grade = gerarGrade(SEXTA, 40);
    expect(grade[0]).toBe(540);
    expect(grade[grade.length - 1]).toBe(1100); // 18:20 + 40 = 19:00
  });
  it("grade pula o almoço (nada cruzando 12–13)", () => {
    const grade = gerarGrade(SEXTA, 40);
    expect(grade).not.toContain(700); // 11:40+40 cruza 12:00
    expect(grade).toContain(680); // 11:20+40 = 12:00 exato, pode
    expect(grade).toContain(780); // 13:00
  });
  it("sábado sem almoço tem horário ao meio-dia", () => {
    expect(gerarGrade(SABADO, 40)).toContain(720);
  });
  it("serviço longo não cabe no fim do dia", () => {
    const grade = gerarGrade(SEXTA, 70); // combo
    expect(grade[grade.length - 1]).toBe(1070); // 17:50 + 70 = 19:00
  });
  it("duração zero devolve vazio", () => expect(gerarGrade(SEXTA, 0)).toEqual([]));
  it("gradeDoDia marca ocupado", () => {
    const grade = gradeDoDia(SEXTA, "rafa", 40, [ag({})]);
    expect(grade.find((h) => h.inicioMin === 600)).toMatchObject({ livre: false, motivo: "ocupado" });
    expect(grade.find((h) => h.inicioMin === 660)?.livre).toBe(true);
  });
  it("gradeDoDia marca passado só hoje", () => {
    const agora = { hojeISO: SEXTA, agoraMin: 630 };
    const hoje = gradeDoDia(SEXTA, "rafa", 40, [], agora);
    expect(hoje.find((h) => h.inicioMin === 600)).toMatchObject({ livre: false, motivo: "passado" });
    const segunda = gradeDoDia(SEGUNDA, "rafa", 40, [], agora);
    expect(segunda.find((h) => h.inicioMin === 600)?.livre).toBe(true);
  });
  it("horariosLivres filtra ocupados", () => {
    const livres = horariosLivres(SEXTA, "rafa", 40, [ag({})]);
    expect(livres).not.toContain(600);
    expect(livres).toContain(540);
  });
});

describe("validação", () => {
  const agora = { hojeISO: SEXTA, agoraMin: 480 }; // sexta 8h
  const novo = {
    cliente: "Fulano", telefone: "(11) 97777-6666", servicoId: "corte",
    profissionalId: "rafa", data: SEXTA, inicioMin: 840,
  };
  it("agendamento válido sem erros", () => expect(validarNovoAgendamento(novo, [], agora)).toEqual([]));
  it("nome vazio é erro", () => expect(validarNovoAgendamento({ ...novo, cliente: " " }, [], agora).length).toBeGreaterThan(0));
  it("telefone curto é erro", () => expect(validarNovoAgendamento({ ...novo, telefone: "123" }, [], agora).join(" ")).toContain("Telefone"));
  it("domingo é erro", () => expect(validarNovoAgendamento({ ...novo, data: DOMINGO }, [], agora).join(" ")).toContain("fechada"));
  it("data passada é erro", () => expect(validarNovoAgendamento({ ...novo, data: "2026-12-17" }, [], agora).join(" ")).toContain("passou"));
  it("horário passado hoje é erro", () =>
    expect(validarNovoAgendamento({ ...novo, inicioMin: 540 }, [], { hojeISO: SEXTA, agoraMin: 600 }).join(" ")).toContain("passou"));
  it("horário no almoço é erro", () =>
    expect(validarNovoAgendamento({ ...novo, inicioMin: 720 }, [], agora).join(" ")).toContain("expediente"));
  it("horário que não cabe antes de fechar é erro", () =>
    expect(validarNovoAgendamento({ ...novo, servicoId: "combo", inicioMin: 1080 }, [], agora).join(" ")).toContain("expediente"));
  it("conflito com outro cliente é erro", () =>
    expect(validarNovoAgendamento(novo, [ag({ inicioMin: 840 })], agora).join(" ")).toContain("já tem cliente"));
  it("serviço inexistente é erro", () =>
    expect(validarNovoAgendamento({ ...novo, servicoId: "x" }, [], agora).length).toBeGreaterThan(0));
  it("telefoneValido aceita 10/11 dígitos com máscara", () => {
    expect(telefoneValido("(11) 97777-6666")).toBe(true);
    expect(telefoneValido("1133334444")).toBe(true);
    expect(telefoneValido("97777-6666")).toBe(false);
  });
});

describe("resumo e receita", () => {
  const lista = [
    ag({ id: "1", servicoId: "corte", profissionalId: "rafa", inicioMin: 600 }),
    ag({ id: "2", servicoId: "combo", profissionalId: "diego", inicioMin: 660 }),
    ag({ id: "3", servicoId: "barba", profissionalId: "rafa", inicioMin: 840, status: "concluido" }),
    ag({ id: "4", servicoId: "corte", profissionalId: "rafa", inicioMin: 900, status: "cancelado" }),
    ag({ id: "5", servicoId: "corte", profissionalId: "rafa", data: SEGUNDA, inicioMin: 600 }),
  ];
  it("agendamentosDoDia exclui cancelado e ordena", () => {
    expect(agendamentosDoDia(lista, SEXTA).map((a) => a.id)).toEqual(["1", "2", "3"]);
  });
  it("receitaDoDia soma confirmado+concluído", () => {
    expect(receitaDoDia(lista, SEXTA)).toBe(45 + 75 + 40);
  });
  it("receitaPorProfissional agrupa", () => {
    const r = receitaPorProfissional(lista, SEXTA);
    expect(r[0]).toEqual({ profissionalId: "rafa", atendimentos: 2, receita: 85 });
    expect(r[1]).toEqual({ profissionalId: "diego", atendimentos: 1, receita: 75 });
  });
  it("ocupação percentual do profissional", () => {
    // rafa: corte 40 + barba 30 = 70 de 540 min úteis ≈ 13%
    expect(ocupacaoPercentual(lista, SEXTA, "rafa")).toBe(13);
  });
  it("ocupação domingo é 0", () => expect(ocupacaoPercentual(lista, DOMINGO, "rafa")).toBe(0));
  it("proximosAgendamentos ignora passado/cancelado/concluído", () => {
    const prox = proximosAgendamentos(lista, { hojeISO: SEXTA, agoraMin: 630 });
    expect(prox.map((a) => a.id)).toEqual(["2", "5"]);
  });
  it("formatarBRL", () => expect(formatarBRL(75)).toContain("75,00"));
});

describe("exemplos fictícios", () => {
  it("gera exemplos pra hoje e amanhã", () => {
    const ex = gerarExemplos(SEXTA);
    expect(ex.length).toBeGreaterThan(0);
    expect(ex.every((a) => a.cliente.includes("Exemplo"))).toBe(true);
    expect(ex.some((a) => a.data === SEXTA)).toBe(true);
  });
  it("domingo joga exemplos pra segunda", () => {
    const ex = gerarExemplos(DOMINGO);
    expect(ex.some((a) => a.data === DOMINGO)).toBe(false);
    expect(ex.some((a) => a.data === SEGUNDA)).toBe(true);
  });
  it("exemplos não têm conflito entre si", () => {
    const ex = gerarExemplos(SEXTA).filter((a) => a.status !== "cancelado");
    for (const a of ex) {
      const outros = ex.filter((o) => o.id !== a.id);
      expect(
        temConflito(
          { data: a.data, profissionalId: a.profissionalId, inicioMin: a.inicioMin, duracaoMin: 1 },
          outros.filter((o) => o.inicioMin === a.inicioMin),
        ),
      ).toBe(false);
    }
  });
});

describe("regressões da revisão 10x", () => {
  const agora = { hojeISO: SEXTA, agoraMin: 0 };
  const novo = { cliente: "Ana", telefone: "(11) 97777-6666", servicoId: "corte", profissionalId: "rafa", data: SEGUNDA, inicioMin: 540 };
  it("data que não existe no calendário é erro (2026-13-01 passava!)", () => {
    expect(validarNovoAgendamento({ ...novo, data: "2026-13-01" }, [], agora).join(" ")).toContain("Data inválida");
    expect(validarNovoAgendamento({ ...novo, data: "2027-02-31" }, [], agora).join(" ")).toContain("Data inválida");
    expect(validarNovoAgendamento({ ...novo, data: "9999-99-99" }, [], agora).length).toBeGreaterThan(0);
  });
  it("telefone com +55 do WhatsApp vale", () => {
    expect(telefoneValido("+55 11 97777-6666")).toBe(true);
    expect(telefoneValido("+55 (11) 3333-4444")).toBe(true);
    expect(telefoneValido("+54 11 5555-0132")).toBe(false);
  });
  it("sanitizarAgendamentos filtra lixo do storage", () => {
    const ok = ag({});
    expect(sanitizarAgendamentos([ok, { id: 1 }, { ...ok, data: "2026-13-01" }, null])).toHaveLength(1);
    expect(sanitizarAgendamentos("lixo")).toBeNull();
  });
});
