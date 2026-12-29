# Hora Livre

Divide o seu tempo livre do dia entre tudo o que você quer fazer, para que nada fique semanas parado.

Você diz quantas horas livres tem em cada dia (ex.: 3h na segunda) e o que disputa esse tempo. O app devolve as fatias do dia: quanto tempo dar para cada coisa. Marcou como feito, editou um tempo ou concluiu algo antes? O plano se ajusta.

## Rodar no computador

```bash
npm install
npm run dev      # abre em http://localhost:5173
npm test         # testes do algoritmo
npm run build    # gera a pasta dist/
```

## Publicar no GitHub Pages

1. Crie um repositório no GitHub e envie o projeto para a branch `main`.
2. No repositório: **Settings → Pages → Source: GitHub Actions**.
3. Cada push na `main` roda os testes, gera o build e publica (`.github/workflows/deploy.yml`).

## Onde ficam os dados

No IndexedDB do navegador (via [Dexie](https://dexie.org)). Ficam só naquele navegador, naquele computador. Use **Ajustes → Baixar backup** de vez em quando: limpar os dados do navegador apaga tudo.

## Tipos de tarefa

| Tipo | O tempo informado é | Como entra no dia |
|---|---|---|
| Diária | minutos por dia | Todo dia. Se não fizer, não acumula. |
| Semanal | minutos por vez (e vezes por semana) | Entra quando sobra espaço; vira obrigatória quando não dá mais para esperar até domingo. |
| Com prazo | total até uma data (e, opcional, o tamanho do bloco) | Sem bloco: o que falta ÷ dias que faltam, por igual. Com bloco: um bloco inteiro por dia, quando couber; vira obrigatória quando os blocos não cabem mais nos dias que restam. |
| Sobrando tempo | meta por semana | Divide o tempo que sobra; quem está mais atrasado na semana recebe mais. |
| Única | duração num dia marcado | Entra no dia; se ficar para trás, continua até ser feita. |
| Periódica | minutos por vez, a cada N dias | Uma vez por período (contado a partir de "Começa em"); entra quando couber e vira obrigatória no último dia do período. |

Opções extras: **máximo por dia** em Sobrando tempo; **dias da semana** e **tamanho do bloco** nas tarefas com prazo; **começa em** em todas (menos a única); **pausar** (em Atividades) e **onde parei** (nota que aparece na fatia).

## Cronômetro

Liga numa fatia, ou em "Quer medir uma tarefa?" para qualquer tarefa. Fica salvo no `localStorage`, então continua contando se a página recarregar. O ícone de som (desligado por padrão) toca um alarme em loop ao atingir o tempo da fatia, até você desligar, pausar ou parar; a aba precisa estar aberta. Ao parar: registra o tempo e, se quiser, usa o valor medido como o tempo da tarefa (ou como tamanho do bloco, nas tarefas com prazo em blocos).

## Como o plano é calculado

Tudo está em `src/domain/planner.ts`, sem dependência de interface ou banco, com testes em `planner.test.ts`.

1. **Obrigatórias:** diárias, únicas do dia, com prazo e semanais que não podem mais esperar.
2. **Blocos que podem esperar:** semanais, periódicas e prazos em blocos entram se couberem, quem tem menos dias de folga primeiro.
3. **Sobrando tempo:** essas tarefas dividem o resto proporcional a *prioridade × quanto falta da meta da semana*, em blocos de 5 min. Ninguém recebe mais do que falta nem mais que o máximo do dia, nem menos que a sessão mínima.

Se as obrigatórias passam do tempo livre, o app avisa quanto passou.

**Resumo do dia:** mostra o tempo livre, a soma das atividades e o que já foi gasto. Nas fatias terminadas, gastar menos que o previsto fica verde e mais, vermelho; o do dia é o saldo entre elas. **Feito** depois de registrar um tempo encerra a fatia com esse tempo; no cronômetro, **Registrar e concluir** faz os dois.

**Sugestão de tempo:** com 3 ou mais vezes terminadas cuja média (das últimas 7) se afasta 20% do tempo da tarefa, a fatia pergunta se quer atualizar.

**Blocos** (`planBlocks`): semanais e prazos com tamanho de bloco não se dividem por dia. Se um bloco é interrompido (fez 30 de 60), o pedaço que sobrou vira o próximo bloco, em outro dia.

**Contar por entregas** (opção das semanais): conta quantidade em vez de minutos; passar da meta mantém a semana cumprida. O tempo de cada entrega é a média das últimas 7 medidas (cronômetro ou valor informado); confirmar a estimativa sem alterar não entra na média.

**Hoje não:** tira a tarefa do plano só daquele dia. Diárias e as de Sobrando tempo liberam o tempo; semanais, prazos e únicas voltam pelo que falta nos dias seguintes.

O plano de um dia usa o estado do **começo** daquele dia. Registrar tempo hoje mostra o progresso, mas não embaralha as fatias de hoje. Concluir uma tarefa, editar um tempo ou mudar as horas do dia recalcula na hora.

## Estrutura

```
src/
  domain/     tipos, datas e o algoritmo (TypeScript puro, testado)
  data/       banco (Dexie), ações e backup
  ui/         telas: Hoje, Atividades, Ajustes, Ajuda
  styles.css  Retro-Futurism (ver DESIGN.md)
```
