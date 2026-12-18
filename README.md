# Navalha & Agenda — agendador pra barbearia/salão

Projeto de portfólio do Victor: agendamento sem conflito pra barbearia ou salão.
React + Vite + TypeScript, profissionais/clientes/horários **fictícios** de exemplo,
tudo salvo só no navegador (localStorage), com conta e login locais:
  cada barbearia/salão só enxerga a própria agenda.

## O que faz

- **Fluxo em 5 passos**: dia → profissional → serviço → horário livre → nome/telefone.
- **Grade inteligente**: só mostra horário que cabe no expediente, pula o almoço
  (seg–sex 12h–13h), risca ocupado e horário que já passou. Sábado 9h–17h, domingo fechado.
- **Zero conflito**: dois clientes nunca caem no mesmo profissional ao mesmo tempo —
  a conta considera a duração de cada serviço (combo de 70 min bloqueia 70 min).
  Encostar um no outro (um termina 10:40, outro começa 10:40) pode.
- **Agenda do dia** em formato de ticket: horário, cliente, serviço, profissional, valor,
  com **concluir** e **cancelar** (cancelar libera o horário na hora).
- **Caixa do dia**: receita prevista total e por profissional, ocupação % de cada um,
  próximo cliente da fila.
- **Validação de verdade**: nome, telefone com DDD, data passada, domingo, almoço,
  serviço que não cabe antes de fechar e conflito — tudo barrado com mensagem clara.
- **Persistência local** + botão pra restaurar os exemplos fictícios.

## Identidade visual

Barbearia clássica: creme, couro marrom, dourado envelhecido, poste de barbeiro
listrado no topo da página e agenda em ticket picotado. Nada de neon futurista.

## Como rodar

Pré-requisito: Node.js 20+ (no PC do Victor já tem).

```powershell
cd C:\Users\joaov\Desktop\Projetos-Victor\Agendador-Barbearia-Salao
npm.cmd install
npm.cmd run dev
```

Abre o endereço que o Vite mostrar (geralmente http://localhost:5173).
(`npm.cmd` porque o PowerShell dele bloqueia o `npm.ps1`.)

## Testes e build

```powershell
npm.cmd test        # 55 testes (48 da lógica em src/lib/agenda.ts + 7 de auth/isolamento)
npm.cmd run build   # typecheck + build de produção
```

A regra de negócio (expediente, conflito, grade, receita, ocupação) fica separada
da tela em `src/lib/agenda.ts`, coberta por `src/lib/agenda.test.ts` com Vitest.

## Estrutura

```
src/App.tsx          tela
src/index.css        identidade barbearia clássica
src/lib/agenda.ts    regras + catálogo fictício (serviços/profissionais)
src/lib/agenda.test.ts
```

## Limitações honestas

- Demonstração de portfólio: login local (sem servidor), sem confirmação por WhatsApp/SMS, sem pagamento.
- Um navegador só (localStorage) — cliente de verdade precisaria de backend pra
  agendar do celular dele e cair na agenda da barbearia.
- Expediente fixo no código; não tem feriado, folga individual nem remarcação arrastando.

## Conta, login e isolamento (auth local)

- **Criar conta / entrar** com nome, e-mail e senha (mínimo 8 caracteres). A senha
  nunca é salva em texto puro: fica só o hash **PBKDF2-SHA256** (WebCrypto, salt
  aleatório por conta, 120 mil iterações) — ver `src/lib/auth.ts`.
- **Sessão com token** aleatório, validade de 7 dias; no registro de sessões fica
  só o hash do token. "Sair" invalida o token na hora.
- **Cada conta só vê os próprios dados**: os agendamentos da barbearia moram numa chave separada do
  localStorage por usuário (`barbearia-agenda:dados:<id>:v1`). Conta nova começa com os
  exemplos fictícios; a primeira conta criada neste navegador herda os dados de
  antes do login (chave antiga é movida e apagada).
- Limitação honesta: sem backend, contas e dados vivem neste navegador (precisa
  de localhost/HTTPS pro WebCrypto). Quem tem acesso físico ao navegador lê o
  localStorage — pra produção de verdade, o próximo passo é um servidor.
