import { useEffect, useMemo, useRef, useState } from "react";
import {
  agendamentosDoDia,
  formatarBRL,
  formatarDataBR,
  gerarExemplos,
  gradeDoDia,
  minutosParaHora,
  nomeProfissional,
  nomeServico,
  ocupacaoPercentual,
  PROFISSIONAIS,
  proximosAgendamentos,
  receitaDoDia,
  sanitizarAgendamentos,
  receitaPorProfissional,
  SERVICOS,
  somarDias,
  validarNovoAgendamento,
  expedienteDoDia,
  fimDoAgendamento,
  type Agendamento,
} from "./lib/agenda";
import { criarAuth, type Usuario } from "./lib/auth";

/** Chave antiga (era localStorage): migra pra conta no primeiro login. */
const CHAVE_LEGADA = "barbearia-agenda-v1";
const auth = criarAuth("barbearia-agenda");

function hojeISO(): string {
  const agora = new Date();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${agora.getFullYear()}-${mes}-${dia}`;
}

export default function App() {
  const hoje = hojeISO();
  const agoraMin = new Date().getHours() * 60 + new Date().getMinutes();

  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [pronto, setPronto] = useState(false);
  const [modoAuth, setModoAuth] = useState<"entrar" | "cadastrar">("entrar");
  const [authForm, setAuthForm] = useState({ nome: "", email: "", senha: "" });
  const [erroAuth, setErroAuth] = useState("");
  const [ocupadoAuth, setOcupadoAuth] = useState(false);
  const [agendamentos, setAgendamentos] = useState<Agendamento[]>(() => gerarExemplos(hoje));
  const [data, setData] = useState(hoje);
  const [profissionalId, setProfissionalId] = useState(PROFISSIONAIS[0].id);
  const [servicoId, setServicoId] = useState(SERVICOS[0].id);
  const [inicioMin, setInicioMin] = useState<number | null>(null);
  const [cliente, setCliente] = useState("");
  const [telefone, setTelefone] = useState("");
  const [aviso, setAviso] = useState("");

  const ultimoSalvoRef = useRef<string | null>(null);

  // Abre a agenda DA CONTA a partir do banco (sincroniza entre aparelhos).
  // Sem dados no servidor + agenda antiga neste navegador (mesmo e-mail) =
  // migra pra cima. Conta nova começa com os exemplos fictícios.
  async function abrirConta(u: Usuario) {
    const dados = await auth.carregarDados<Agendamento[]>();
    if (dados) {
      const lista = sanitizarAgendamentos(dados);
      if (!lista) throw new Error("Os dados da tua conta vieram estranhos do servidor. Recarrega aí.");
      ultimoSalvoRef.current = JSON.stringify(lista);
      setAgendamentos(lista);
    } else {
      const antigos = auth.lerDadosLocaisAntigos(u.email, CHAVE_LEGADA);
      const listaAntiga = antigos ? sanitizarAgendamentos(antigos.dados) : null;
      if (antigos && listaAntiga) {
        await auth.salvarDados(listaAntiga);
        antigos.limpar();
        ultimoSalvoRef.current = JSON.stringify(listaAntiga);
        setAgendamentos(listaAntiga);
        setAviso("☁️ Tua agenda que tava só neste navegador subiu pra tua conta — agora sincroniza entre aparelhos.");
      } else {
        ultimoSalvoRef.current = null; // exemplos serão salvos na conta
        setAgendamentos(gerarExemplos(hoje));
      }
    }
    setUsuario(u);
    setPronto(true);
  }

  // Sessão aberta (cookie)? Volta direto pra agenda da conta.
  useEffect(() => {
    auth
      .sessaoAtual()
      .then(async (u) => {
        if (u) await abrirConta(u);
      })
      .catch((e) => {
        setErroAuth(e instanceof Error ? e.message : "Não deu pra conferir tua sessão.");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Salva no banco (debounce), só depois de carregar os dados da conta.
  useEffect(() => {
    if (!usuario || !pronto) return;
    const payload = JSON.stringify(agendamentos);
    if (payload === ultimoSalvoRef.current) return;
    const timer = setTimeout(() => {
      auth
        .salvarDados(agendamentos)
        .then(() => { ultimoSalvoRef.current = payload; })
        .catch(() => setAviso("⚠️ Não consegui salvar no servidor agora — confere a internet. A alteração tá na tela e tento de novo na próxima mexida."));
    }, 600);
    return () => clearTimeout(timer);
  }, [agendamentos, usuario, pronto]);

  async function enviarAuth(e: React.FormEvent) {
    e.preventDefault();
    setErroAuth("");
    setOcupadoAuth(true);
    try {
      if (modoAuth === "cadastrar") {
        const { usuario: u } = await auth.cadastrar(
          authForm.nome,
          authForm.email,
          authForm.senha,
        );
        await abrirConta(u);
        setAviso(
          `Conta criada, ${u.nome.split(" ")[0]}! Se já tinha agenda neste navegador com esse e-mail, ela subiu pra tua conta; senão, começa com exemplos fictícios.`,
        );
      } else {
        const u = await auth.entrar(authForm.email, authForm.senha);
        await abrirConta(u);
        setAviso(`Bem-vindo de volta, ${u.nome.split(" ")[0]}! Cadeira te esperando. ✂`);
      }
      setAuthForm({ nome: "", email: "", senha: "" });
    } catch (erro) {
      setErroAuth(erro instanceof Error ? erro.message : "Não deu pra entrar. Tenta de novo aí.");
    } finally {
      setOcupadoAuth(false);
    }
  }

  async function sair() {
    await auth.sair();
    setUsuario(null);
    setPronto(false);
    setAgendamentos(gerarExemplos(hoje));
    setAviso("");
    setModoAuth("entrar");
  }

  const servico = SERVICOS.find((s) => s.id === servicoId) ?? SERVICOS[0];
  const grade = useMemo(
    () => gradeDoDia(data, profissionalId, servico.duracaoMin, agendamentos, { hojeISO: hoje, agoraMin }),
    [data, profissionalId, servico, agendamentos, hoje, agoraMin],
  );
  const doDia = useMemo(() => agendamentosDoDia(agendamentos, data), [agendamentos, data]);
  const receita = receitaDoDia(agendamentos, data);
  const porProfissional = receitaPorProfissional(agendamentos, data);
  const proximos = proximosAgendamentos(agendamentos, { hojeISO: hoje, agoraMin }, 4);
  const fechado = !expedienteDoDia(data);
  const diasChips = Array.from({ length: 7 }, (_, i) => somarDias(hoje, i));

  function agendar(e: React.FormEvent) {
    e.preventDefault();
    if (inicioMin === null) {
      setAviso("Escolhe um horário livre na grade primeiro, mano.");
      return;
    }
    const novo = { cliente, telefone, servicoId, profissionalId, data, inicioMin };
    const erros = validarNovoAgendamento(novo, agendamentos, { hojeISO: hoje, agoraMin });
    if (erros.length) {
      setAviso(erros.join(" "));
      return;
    }
    setAgendamentos((atual) => [
      ...atual,
      { ...novo, id: `ag-${Date.now()}`, status: "confirmado" },
    ]);
    setAviso(
      `Fechado! ${cliente.trim()} — ${servico.nome} com ${nomeProfissional(profissionalId)} ` +
        `${formatarDataBR(data)} às ${minutosParaHora(inicioMin)} (${formatarBRL(servico.preco)}).`,
    );
    setCliente("");
    setTelefone("");
    setInicioMin(null);
  }

  function mudarStatus(id: string, status: Agendamento["status"]) {
    setAgendamentos((atual) => atual.map((a) => (a.id === id ? { ...a, status } : a)));
  }

  function restaurarExemplo() {
    setAgendamentos(gerarExemplos(hoje));
    setAviso("Agenda restaurada pros agendamentos fictícios de exemplo.");
  }

  const cabecalho = (
    <>
      <div className="poste" aria-hidden="true" />
      <header className="cabecalho">
        <p className="selo">✂ BARBEARIA CLÁSSICA · DESDE SEMPRE (EXEMPLO)</p>
        <h1>Navalha &amp; Agenda</h1>
        <p className="subtitulo">
          Agendador pra barbearia/salão: escolhe o serviço, o profissional e o horário livre —
          sem conflito, sem cliente esperando à toa.
        </p>
      </header>
    </>
  );

  if (!usuario) {
    return (
      <main className="pagina">
        {cabecalho}
        <section className="cartao-login" aria-label={modoAuth === "entrar" ? "Entrar" : "Criar conta"}>
          <h2>{modoAuth === "entrar" ? "Entra pra ver tua agenda" : "Cria a conta da tua barbearia"}</h2>
          <p className="login-texto">
            Cada barbearia/salão tem a própria agenda no banco: uma conta não enxerga os
            clientes da outra, e os agendamentos sincronizam entre celular e PC. Senha só
            como hash com salt no servidor. Já tinha conta neste navegador? Entra com o
            mesmo e-mail que tua agenda sobe pra conta.
          </p>
          <form className="formulario-login" onSubmit={enviarAuth}>
            {modoAuth === "cadastrar" && (
              <label>
                Nome da barbearia / teu nome
                <input
                  required
                  autoComplete="name"
                  value={authForm.nome}
                  onChange={(e) => setAuthForm({ ...authForm, nome: e.target.value })}
                  placeholder="Ex.: Barbearia do Rafa"
                />
              </label>
            )}
            <label>
              E-mail
              <input
                required
                type="email"
                autoComplete="email"
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                placeholder="barbearia@exemplo.com"
              />
            </label>
            <label>
              Senha
              <input
                required
                type="password"
                autoComplete={modoAuth === "cadastrar" ? "new-password" : "current-password"}
                value={authForm.senha}
                onChange={(e) => setAuthForm({ ...authForm, senha: e.target.value })}
                placeholder={modoAuth === "cadastrar" ? "pelo menos 8 caracteres" : "tua senha"}
              />
            </label>
            {erroAuth && (
              <p className="erro-auth" role="alert">
                {erroAuth}
              </p>
            )}
            <button type="submit" className="botao-principal" disabled={ocupadoAuth}>
              {ocupadoAuth
                ? "Conferindo…"
                : modoAuth === "entrar"
                  ? "Entrar na agenda"
                  : "Criar conta e abrir a agenda"}
            </button>
          </form>
          <button
            type="button"
            className="alternar-auth"
            onClick={() => {
              setModoAuth(modoAuth === "entrar" ? "cadastrar" : "entrar");
              setErroAuth("");
            }}
          >
            {modoAuth === "entrar"
              ? "Primeira vez aqui? Cria a conta da tua barbearia"
              : "Já tem conta? Entra aí"}
          </button>
        </section>
        <footer>
          Projeto de portfólio do Victor · React + Vite + TypeScript · conta e dados no
          banco (Vercel Blob privado), sincronizando entre aparelhos.
        </footer>
      </main>
    );
  }

  return (
    <main className="pagina">
      {cabecalho}

      <p className="barra-usuario">
        <span>
          Agenda de <strong>{usuario.nome}</strong> ({usuario.email}) — só esta conta vê
          estes agendamentos.
        </span>
        <button type="button" onClick={sair}>
          Sair
        </button>
      </p>

      <p className="nota-exemplo">
        ⚠ Profissionais, clientes e horários são <strong>exemplos fictícios</strong>. Os
        agendamentos da tua conta ficam salvos no banco e sincronizam entre aparelhos.
      </p>

      <section className="resumo" aria-label="Resumo do dia">
        <div className="cartao">
          <span>Atendimentos {data === hoje ? "hoje" : formatarDataBR(data)}</span>
          <strong>{doDia.length}</strong>
        </div>
        <div className="cartao">
          <span>Receita prevista do dia</span>
          <strong>{formatarBRL(receita)}</strong>
        </div>
        <div className="cartao">
          <span>Ocupação de {nomeProfissional(profissionalId).split(" ")[0]}</span>
          <strong>{ocupacaoPercentual(agendamentos, data, profissionalId)}%</strong>
        </div>
        <div className="cartao">
          <span>Próximo cliente</span>
          <strong className="menor">
            {proximos[0]
              ? `${proximos[0].cliente} · ${formatarDataBR(proximos[0].data)} ${minutosParaHora(proximos[0].inicioMin)}`
              : "ninguém na fila"}
          </strong>
        </div>
      </section>

      {aviso && (
        <p className="aviso" role="status">
          {aviso}
        </p>
      )}

      <div className="colunas">
        <section className="painel" aria-label="Novo agendamento">
          <h2>1 · Escolhe o dia</h2>
          <div className="dias">
            {diasChips.map((d) => (
              <button
                key={d}
                type="button"
                className={d === data ? "chip ativo" : "chip"}
                onClick={() => {
                  setData(d);
                  setInicioMin(null);
                }}
              >
                {d === hoje ? "Hoje" : formatarDataBR(d)}
                {!expedienteDoDia(d) && <small>fechado</small>}
              </button>
            ))}
            <input
              type="date"
              value={data}
              min={hoje}
              onChange={(e) => {
                setData(e.target.value);
                setInicioMin(null);
              }}
              aria-label="Outra data"
            />
          </div>

          <h2>2 · Profissional</h2>
          <div className="profissionais">
            {PROFISSIONAIS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={p.id === profissionalId ? "profissional ativo" : "profissional"}
                onClick={() => {
                  setProfissionalId(p.id);
                  setInicioMin(null);
                }}
              >
                <strong>{p.nome}</strong>
                <small>{p.especialidade}</small>
                <small>{ocupacaoPercentual(agendamentos, data, p.id)}% ocupado no dia</small>
              </button>
            ))}
          </div>

          <h2>3 · Serviço</h2>
          <div className="servicos">
            {SERVICOS.map((s) => (
              <button
                key={s.id}
                type="button"
                className={s.id === servicoId ? "servico ativo" : "servico"}
                onClick={() => {
                  setServicoId(s.id);
                  setInicioMin(null);
                }}
              >
                <span>
                  <strong>{s.nome}</strong>
                  <small>{s.descricao}</small>
                </span>
                <span className="preco">
                  {formatarBRL(s.preco)}
                  <small>{s.duracaoMin} min</small>
                </span>
              </button>
            ))}
          </div>

          <h2>4 · Horário livre</h2>
          {fechado ? (
            <p className="fechado">Domingo a barbearia tá fechada. Escolhe outro dia aí. 💈</p>
          ) : (
            <div className="grade">
              {grade.map((h) => (
                <button
                  key={h.inicioMin}
                  type="button"
                  disabled={!h.livre}
                  className={h.inicioMin === inicioMin ? "hora ativo" : "hora"}
                  onClick={() => setInicioMin(h.inicioMin)}
                  title={h.livre ? "Livre" : h.motivo === "passado" ? "Já passou" : "Ocupado"}
                >
                  {minutosParaHora(h.inicioMin)}
                </button>
              ))}
            </div>
          )}
          <p className="legenda">Horário riscado = ocupado ou já passou. Almoço seg–sex 12h–13h nem aparece.</p>

          <h2>5 · Teus dados</h2>
          <form className="formulario" onSubmit={agendar}>
            <label>
              Nome
              <input
                required
                value={cliente}
                onChange={(e) => setCliente(e.target.value)}
                placeholder="Ex.: Carlos Exemplo"
              />
            </label>
            <label>
              Telefone / WhatsApp
              <input
                required
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                placeholder="(11) 97777-6666"
              />
            </label>
            <button type="submit" className="botao-principal">
              {inicioMin !== null
                ? `Confirmar ${formatarDataBR(data)} às ${minutosParaHora(inicioMin)} · ${formatarBRL(servico.preco)}`
                : "Confirmar agendamento"}
            </button>
          </form>
        </section>

        <aside className="lateral">
          <section className="painel" aria-label="Agenda do dia">
            <h2>Agenda · {formatarDataBR(data)}</h2>
            {doDia.length === 0 ? (
              <p className="vazio">Nenhum cliente nesse dia. Cadeira livre o dia todo.</p>
            ) : (
              <ul className="agenda-dia">
                {doDia.map((a) => (
                  <li key={a.id} className={a.status === "concluido" ? "concluido" : ""}>
                    <div className="ticket-hora">
                      {minutosParaHora(a.inicioMin)}
                      <small>até {minutosParaHora(fimDoAgendamento(a))}</small>
                    </div>
                    <div className="ticket-info">
                      <strong>{a.cliente}</strong>
                      <small>
                        {nomeServico(a.servicoId)} com {nomeProfissional(a.profissionalId)} ·{" "}
                        {formatarBRL(SERVICOS.find((s) => s.id === a.servicoId)?.preco ?? 0)}
                      </small>
                      <small>{a.telefone} · {a.status}</small>
                    </div>
                    <div className="ticket-acoes">
                      {a.status === "confirmado" && (
                        <>
                          <button type="button" onClick={() => mudarStatus(a.id, "concluido")}>
                            Concluir
                          </button>
                          <button type="button" onClick={() => mudarStatus(a.id, "cancelado")}>
                            Cancelar
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="painel" aria-label="Receita por profissional">
            <h2>Caixa do dia por profissional</h2>
            {porProfissional.length === 0 ? (
              <p className="vazio">Sem atendimento, sem caixa.</p>
            ) : (
              <ul className="caixa">
                {porProfissional.map((r) => (
                  <li key={r.profissionalId}>
                    <span>
                      {nomeProfissional(r.profissionalId)}
                      <small>{r.atendimentos} atendimento(s)</small>
                    </span>
                    <strong>{formatarBRL(r.receita)}</strong>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="restaurar" onClick={restaurarExemplo}>
              Restaurar exemplos fictícios
            </button>
          </section>
        </aside>
      </div>

      <footer>
        Projeto de portfólio do Victor · React + Vite + TypeScript · dados da conta no
        banco (Vercel Blob privado).
      </footer>
    </main>
  );
}
