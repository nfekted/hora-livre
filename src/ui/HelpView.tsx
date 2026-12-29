import type { TaskKind } from '../domain/types';
import { KIND_HELP, KIND_LABEL } from './labels';

const KINDS: TaskKind[] = ['daily', 'weekly', 'interval', 'deadline', 'ongoing', 'once'];

export function HelpView() {
  return (
    <div className="stack">
      <section className="raised help-card">
        <h2>Como funciona</h2>
        <p className="muted">
          Você diz quanto tempo livre tem no dia e o que disputa esse tempo. O app devolve as fatias do dia: quanto
          tempo dar para cada coisa. A ordem não importa, faça na sequência que quiser.
        </p>
        <ol className="help-steps">
          <li>
            <strong>Obrigatórias primeiro:</strong> diárias, únicas do dia, com prazo e semanais que não podem mais
            esperar.
          </li>
          <li>
            <strong>Blocos que podem esperar:</strong> semanais, periódicas e prazos em blocos entram se ainda
            couberem.
          </li>
          <li>
            <strong>Sobrando tempo, divide o resto:</strong> quem está mais atrasado na meta da semana recebe mais.
          </li>
        </ol>
        <p className="muted small-text">
          Se as obrigatórias passam do seu tempo livre, a calha mostra uma linha rosa onde o tempo acaba.
        </p>
      </section>

      <section className="raised help-card">
        <h2>Tipos de tarefa</h2>
        <dl className="help-kinds">
          {KINDS.map((k) => (
            <div key={k} className="help-kind">
              <dt>{KIND_LABEL[k]}</dt>
              <dd className="muted">{KIND_HELP[k]}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="raised help-card">
        <h2>Registrar o que fez</h2>
        <p className="muted">
          Marque uma fatia como feita ou registre só parte do tempo: fez 30 de 60, ficam 30. Se for uma tarefa em
          blocos, os 30 que faltam viram um bloco de 30 em outro dia. Terminou gastando menos? Registre o tempo e aperte <strong>Feito</strong>: no resumo do dia, verde é abaixo do previsto e vermelho é acima. Terminou algo com prazo antes da hora? Conclua a
          tarefa e o tempo dela volta para as outras.
        </p>
        <p className="muted">
          <strong>Hoje não</strong> tira a tarefa só deste dia. Diárias e as de Sobrando tempo liberam o tempo; semanais, prazos
          e únicas voltam em outro dia. Dá para desfazer na seção Hoje não, abaixo das fatias.
        </p>
        <p className="muted small-text">
          Os dados ficam só neste navegador. Baixe um backup em Ajustes de vez em quando.
        </p>
      </section>

      <section className="raised help-card">
        <h2>Ferramentas da tarefa</h2>
        <dl className="help-kinds">
          <div className="help-kind">
            <dt>Contar por entregas</dt>
            <dd className="muted">
              Opção das semanais: cada vez concluída conta como uma, leve o tempo que levar. A estimativa passa a ser a
              média das últimas 7 entregas medidas. Confirmar o tempo sugerido sem mudar conta a entrega, mas não entra
              na média.
            </dd>
          </div>
          <div className="help-kind">
            <dt>Cronômetro</dt>
            <dd className="muted">
              Ligue numa fatia ou em "Quer medir uma tarefa?". Ao parar, registre o tempo e, se quiser, use o que mediu
              como o tempo da tarefa. Bom para descobrir quanto algo leva de verdade. Ligue o ícone de som para tocar um
              alarme ao atingir o tempo (a aba do app precisa estar aberta).
            </dd>
          </div>
          <div className="help-kind">
            <dt>Onde parei</dt>
            <dd className="muted">Uma nota curta que aparece na fatia. Clique nela para editar.</dd>
          </div>
          <div className="help-kind">
            <dt>Pausar</dt>
            <dd className="muted">
              Em Atividades. A tarefa sai do plano até a data que você escolher, ou até retomar, sem perder nada.
            </dd>
          </div>
          <div className="help-kind">
            <dt>Máximo por dia</dt>
            <dd className="muted">Em Sobrando tempo: o que passar do limite vai para as outras tarefas.</dd>
          </div>
          <div className="help-kind">
            <dt>Dias do prazo</dt>
            <dd className="muted">Nas tarefas com prazo: escolha em que dias da semana ela pode acontecer.</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
