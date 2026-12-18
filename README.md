# Navalha & Agenda — agendador pra barbearia/salão

Projeto de portfólio do Victor: agendamento sem conflito pra barbearia ou salão.
React + Vite + TypeScript, profissionais/clientes/horários **fictícios** de exemplo,
conta e agendamentos salvos no **banco** (Vercel Blob privado, sincroniza entre
aparelhos): cada barbearia/salão só enxerga a própria agenda.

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
npm.cmd test        # 60 testes (51 da lógica + 5 do cliente da API/migração + 4 do servidor/isolamento)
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

- Demonstração de portfólio: sem confirmação por WhatsApp/SMS, sem pagamento.
- A agenda é da conta da barbearia (banco, sincroniza entre aparelhos dela) —
  cliente final agendando sozinho pelo link seria o próximo passo.
- Expediente fixo no código; não tem feriado, folga individual nem remarcação arrastando.

## Conta, login e banco (Vercel Blob privado)

- **Criar conta / entrar** com nome, e-mail e senha (mínimo 8 caracteres). A conta
  e os agendamentos moram num **Vercel Blob privado** conectado ao projeto (mesmo padrão
  do mini-SIEM/encurtador/uptime): sincroniza entre celular e PC, e limpar o
  navegador não apaga nada. Token do Blob é injetado pela Vercel — nenhuma
  credencial no código.
- Senha nunca em texto puro: **scrypt + salt por conta no servidor**
  (`api/conta.js`); sessão de 7 dias em **cookie HttpOnly** (no banco fica
  só o hash do token). "Sair" invalida a sessão na hora.
- **Cada conta só vê os próprios dados**: o servidor tira o dono da sessão, nunca
  do corpo da requisição. Conta nova começa com os exemplos fictícios.
- **Migração sem perda**: quem já tinha conta/dados neste navegador (era
  localStorage) entra com o **mesmo e-mail** — se o servidor ainda não tem dados
  pra conta, os dados locais sobem pro banco e as chaves antigas são limpas
  (ver `src/lib/auth.ts`). localStorage não guarda mais conta, sessão nem dado.
- Limitações honestas: Blob não é banco relacional (duas gravações simultâneas
  da mesma conta = última escrita vence; escala de verdade pede Postgres), sem
  recuperação de senha por e-mail, e rodando local sem o token do Blob a API usa
  memória temporária só pra desenvolver (na Vercel sem store conectado, responde
  500 em vez de fingir que salvou). Conferir de fora: `GET /api/conta?acao=saude`.
