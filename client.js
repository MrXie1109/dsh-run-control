window.__ModuleLoader__.load({
  id: 'dsh-run-control',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useLayoutEffect, useRef, useId, useCallback } = React

    const NS = 'runControl'
    const zh = {
      trigger: '控制',
      triggerAria: '运行控制：终止、挂起、回退本轮或本步',
      menuTitle: '运行控制',
      menuAria: '运行控制菜单',
      'terminate.label': '终止',
      'terminate.desc': '中止当前会话及其子代理树中正在进行的工具调用。后台任务不受影响。',
      'suspend.label': '挂起',
      'suspend.desc': '把当前会话或子代理的前台工具调用转入后台继续运行，Agent 仍可用 job_output 跟进。',
      'rollback-turn.label': '回退本轮',
      'rollback-turn.desc': '撤销最近一轮的对话、工具结果与子代理工作。',
      'rollback-step.label': '回退本步',
      'rollback-step.desc': '只撤销最近一轮中最后一个步骤的结果。',
      confirmTurnTitle: '确认回退本轮？',
      confirmTurnBody: '本轮对话、工具结果及其子代理将退出 AI 记忆；正在运行的工作会先被停止。',
      confirmStepTitle: '确认回退本步？',
      confirmStepBody: '最后一个步骤及其中的子代理工作将被撤销；正在运行的工作会先被停止。',
      confirmImpact: '将新建一个回退会话，原会话归档。已写入工作区的文件不会自动还原。',
      cancel: '取消',
      confirm: '确认回退',
      busy: '处理中…',
      resultTerminated: '已请求终止当前工具调用，后台任务保持运行。',
      resultSuspended: '已挂起为后台任务，Agent 可继续用 job_output 跟进。',
      errorUnavailable: '运行控制服务尚未就绪，请稍后重试。',
      errorNetwork: '无法连接主进程：{message}',
      errorGeneric: '操作失败：{message}',
    }
    const en = {
      trigger: 'Control',
      triggerAria: 'Run control: terminate, suspend, roll back turn or step',
      menuTitle: 'Run control',
      menuAria: 'Run control menu',
      'terminate.label': 'Terminate',
      'terminate.desc': 'Stop running tool calls in this session and its subagent tree. Background tasks are left untouched.',
      'suspend.label': 'Suspend',
      'suspend.desc': 'Move a foreground tool call from this session or a subagent to the background; the Agent can keep reading it with job_output.',
      'rollback-turn.label': 'Roll back turn',
      'rollback-turn.desc': 'Undo the latest turn’s conversation, tool results, and subagent work.',
      'rollback-step.label': 'Roll back step',
      'rollback-step.desc': 'Undo only the last step of the latest turn.',
      confirmTurnTitle: 'Roll back this turn?',
      confirmTurnBody: 'This turn’s conversation, tool results, and subagents leave the AI’s memory; active work is stopped first.',
      confirmStepTitle: 'Roll back this step?',
      confirmStepBody: 'The last step and the subagent work inside it are removed; active work is stopped first.',
      confirmImpact: 'A rollback session is created and the original is archived. Files already written to the workspace are not restored.',
      cancel: 'Cancel',
      confirm: 'Roll back',
      busy: 'Working…',
      resultTerminated: 'Requested termination of the current tool calls. Background tasks keep running.',
      resultSuspended: 'Suspended as a background task. The Agent can keep following it with job_output.',
      errorUnavailable: 'Run control is not ready yet. Please try again.',
      errorNetwork: 'Could not reach the Host: {message}',
      errorGeneric: 'The action failed: {message}',
    }
    const ja = {
      trigger: '制御',
      triggerAria: '実行制御：ツール呼び出しの終了・保留・ターン/ステップの巻き戻し',
      menuTitle: '実行制御',
      menuAria: '実行制御メニュー',
      'terminate.label': '終了',
      'terminate.desc': 'このセッションとサブエージェントツリーで実行中のツール呼び出しを中止します。バックグラウンドタスクには影響しません。',
      'suspend.label': '保留',
      'suspend.desc': '現在のフォアグラウンドのツール呼び出しをバックグラウンドへ移し、Agent は job_output で引き続き確認できます。',
      'rollback-turn.label': 'このターンを巻き戻す',
      'rollback-turn.desc': '直近のターンの会話・ツール結果・サブエージェントの作業を取り消します。',
      'rollback-step.label': 'このステップを巻き戻す',
      'rollback-step.desc': '直近のターンの最後のステップだけを取り消します。',
      confirmTurnTitle: 'このターンを巻き戻しますか？',
      confirmTurnBody: 'このターンの会話、ツール結果、サブエージェントは AI の記憶から外れ、実行中の作業は先に停止されます。',
      confirmStepTitle: 'このステップを巻き戻しますか？',
      confirmStepBody: '最後のステップとその中のサブエージェントの作業が取り消され、実行中の作業は先に停止されます。',
      confirmImpact: '新しい巻き戻しセッションを作成し、元のセッションはアーカイブされます。ワークスペースに書き込まれたファイルは自動的に元に戻りません。',
      cancel: 'キャンセル',
      confirm: '巻き戻す',
      busy: '処理中…',
      resultTerminated: '現在のツール呼び出しの終了を要求しました。バックグラウンドタスクはそのまま実行されます。',
      resultSuspended: 'バックグラウンドタスクとして保留しました。Agent は job_output で引き続き確認できます。',
      errorUnavailable: '実行制御の準備ができていません。しばらくしてから再試行してください。',
      errorNetwork: 'ホストに接続できません：{message}',
      errorGeneric: '操作に失敗しました：{message}',
    }
    const es = {
      trigger: 'Control',
      triggerAria: 'Control de ejecución: terminar, suspender, revertir turno o paso',
      menuTitle: 'Control de ejecución',
      menuAria: 'Menú de control de ejecución',
      'terminate.label': 'Terminar',
      'terminate.desc': 'Detiene las llamadas a herramientas en curso de esta sesión y su árbol de subagentes. Las tareas en segundo plano no se ven afectadas.',
      'suspend.label': 'Suspender',
      'suspend.desc': 'Mueve la llamada a herramienta en primer plano a segundo plano; el Agent puede seguir leyéndola con job_output.',
      'rollback-turn.label': 'Revertir turno',
      'rollback-turn.desc': 'Deshace la conversación, los resultados de herramientas y el trabajo de subagentes del último turno.',
      'rollback-step.label': 'Revertir paso',
      'rollback-step.desc': 'Deshace solo el último paso del último turno.',
      confirmTurnTitle: '¿Revertir este turno?',
      confirmTurnBody: 'La conversación, los resultados de herramientas y los subagentes de este turno salen de la memoria de la IA; el trabajo activo se detiene primero.',
      confirmStepTitle: '¿Revertir este paso?',
      confirmStepBody: 'El último paso y el trabajo de subagentes dentro de él se eliminan; el trabajo activo se detiene primero.',
      confirmImpact: 'Se crea una sesión de reversión y se archiva la original. Los archivos ya escritos en el espacio de trabajo no se restauran.',
      cancel: 'Cancelar',
      confirm: 'Revertir',
      busy: 'Procesando…',
      resultTerminated: 'Se solicitó terminar las llamadas a herramientas actuales. Las tareas en segundo plano siguen en ejecución.',
      resultSuspended: 'Suspendido como tarea en segundo plano. El Agent puede seguir consultándola con job_output.',
      errorUnavailable: 'El control de ejecución aún no está listo. Inténtalo de nuevo.',
      errorNetwork: 'No se pudo conectar con el Host: {message}',
      errorGeneric: 'La acción falló: {message}',
    }
    const fr = {
      trigger: 'Contrôle',
      triggerAria: 'Contrôle d’exécution : arrêter, suspendre, revenir au tour ou à l’étape',
      menuTitle: 'Contrôle d’exécution',
      menuAria: 'Menu de contrôle d’exécution',
      'terminate.label': 'Arrêter',
      'terminate.desc': 'Arrête les appels d’outils en cours de cette session et de son arbre de sous-agents. Les tâches d’arrière-plan ne sont pas affectées.',
      'suspend.label': 'Suspendre',
      'suspend.desc': 'Passe l’appel d’outil au premier plan en arrière-plan ; l’Agent peut continuer à le lire avec job_output.',
      'rollback-turn.label': 'Revenir au tour',
      'rollback-turn.desc': 'Annule la conversation, les résultats d’outils et le travail des sous-agents du dernier tour.',
      'rollback-step.label': 'Revenir à l’étape',
      'rollback-step.desc': 'Annule uniquement la dernière étape du dernier tour.',
      confirmTurnTitle: 'Revenir à ce tour ?',
      confirmTurnBody: 'La conversation, les résultats d’outils et les sous-agents de ce tour quittent la mémoire de l’IA ; le travail actif est d’abord arrêté.',
      confirmStepTitle: 'Revenir à cette étape ?',
      confirmStepBody: 'La dernière étape et le travail des sous-agents qu’elle contient sont supprimés ; le travail actif est d’abord arrêté.',
      confirmImpact: 'Une session de retour est créée et l’originale est archivée. Les fichiers déjà écrits dans l’espace de travail ne sont pas restaurés.',
      cancel: 'Annuler',
      confirm: 'Revenir',
      busy: 'Traitement…',
      resultTerminated: 'Arrêt demandé pour les appels d’outils en cours. Les tâches d’arrière-plan continuent.',
      resultSuspended: 'Suspendu comme tâche d’arrière-plan. L’Agent peut continuer à le suivre avec job_output.',
      errorUnavailable: 'Le contrôle d’exécution n’est pas encore prêt. Réessayez.',
      errorNetwork: 'Impossible de joindre le Host : {message}',
      errorGeneric: 'L’action a échoué : {message}',
    }
    const de = {
      trigger: 'Steuerung',
      triggerAria: 'Ausführungssteuerung: Beenden, Anhalten, Zug oder Schritt zurücksetzen',
      menuTitle: 'Ausführungssteuerung',
      menuAria: 'Menü der Ausführungssteuerung',
      'terminate.label': 'Beenden',
      'terminate.desc': 'Beendet laufende Tool-Aufrufe dieser Sitzung und ihres Subagentenbaums. Hintergrundaufgaben bleiben unberührt.',
      'suspend.label': 'Anhalten',
      'suspend.desc': 'Verschiebt den aktuellen Tool-Aufruf im Vordergrund in den Hintergrund; der Agent kann ihn mit job_output weiter lesen.',
      'rollback-turn.label': 'Zug zurücksetzen',
      'rollback-turn.desc': 'Macht Unterhaltung, Tool-Ergebnisse und Subagenten-Arbeit des letzten Zugs rückgängig.',
      'rollback-step.label': 'Schritt zurücksetzen',
      'rollback-step.desc': 'Macht nur den letzten Schritt des letzten Zugs rückgängig.',
      confirmTurnTitle: 'Diesen Zug zurücksetzen?',
      confirmTurnBody: 'Unterhaltung, Tool-Ergebnisse und Subagenten dieses Zugs verlassen das Gedächtnis der KI; aktive Arbeit wird zuerst gestoppt.',
      confirmStepTitle: 'Diesen Schritt zurücksetzen?',
      confirmStepBody: 'Der letzte Schritt und darin enthaltene Subagenten-Arbeit werden entfernt; aktive Arbeit wird zuerst gestoppt.',
      confirmImpact: 'Eine Rücksetzsitzung wird erstellt und die ursprüngliche archiviert. Bereits in den Arbeitsbereich geschriebene Dateien werden nicht wiederhergestellt.',
      cancel: 'Abbrechen',
      confirm: 'Zurücksetzen',
      busy: 'Wird verarbeitet…',
      resultTerminated: 'Beenden der aktuellen Tool-Aufrufe wurde angefordert. Hintergrundaufgaben laufen weiter.',
      resultSuspended: 'Als Hintergrundaufgabe angehalten. Der Agent kann sie mit job_output weiter verfolgen.',
      errorUnavailable: 'Die Ausführungssteuerung ist noch nicht bereit. Bitte erneut versuchen.',
      errorNetwork: 'Der Host ist nicht erreichbar: {message}',
      errorGeneric: 'Die Aktion ist fehlgeschlagen: {message}',
    }
    const ru = {
      trigger: 'Управление',
      triggerAria: 'Управление выполнением: остановить, приостановить, откатить ход или шаг',
      menuTitle: 'Управление выполнением',
      menuAria: 'Меню управления выполнением',
      'terminate.label': 'Остановить',
      'terminate.desc': 'Останавливает текущие вызовы инструментов этой сессии и её дерева субагентов. Фоновые задачи не затрагиваются.',
      'suspend.label': 'Приостановить',
      'suspend.desc': 'Переводит текущий вызов инструмента из переднего плана в фон; Agent сможет читать его через job_output.',
      'rollback-turn.label': 'Откатить ход',
      'rollback-turn.desc': 'Отменяет разговор, результаты инструментов и работу субагентов последнего хода.',
      'rollback-step.label': 'Откатить шаг',
      'rollback-step.desc': 'Отменяет только последний шаг последнего хода.',
      confirmTurnTitle: 'Откатить этот ход?',
      confirmTurnBody: 'Разговор, результаты инструментов и субагенты этого хода исчезнут из памяти ИИ; активная работа сначала будет остановлена.',
      confirmStepTitle: 'Откатить этот шаг?',
      confirmStepBody: 'Последний шаг и работа субагентов внутри него будут удалены; активная работа сначала будет остановлена.',
      confirmImpact: 'Будет создана сессия отката, а исходная архивирована. Уже записанные в рабочей области файлы не восстанавливаются.',
      cancel: 'Отмена',
      confirm: 'Откатить',
      busy: 'Выполняется…',
      resultTerminated: 'Запрошена остановка текущих вызовов инструментов. Фоновые задачи продолжают работу.',
      resultSuspended: 'Приостановлено как фоновая задача. Agent может дальше следить за ней через job_output.',
      errorUnavailable: 'Управление выполнением ещё не готово. Повторите попытку.',
      errorNetwork: 'Не удалось связаться с Host: {message}',
      errorGeneric: 'Действие не выполнено: {message}',
    }
    const pt = {
      trigger: 'Controle',
      triggerAria: 'Controle de execução: encerrar, suspender, reverter turno ou etapa',
      menuTitle: 'Controle de execução',
      menuAria: 'Menu de controle de execução',
      'terminate.label': 'Encerrar',
      'terminate.desc': 'Interrompe chamadas de ferramenta em andamento desta sessão e de sua árvore de subagentes. As tarefas em segundo plano não são afetadas.',
      'suspend.label': 'Suspender',
      'suspend.desc': 'Move a chamada de ferramenta em primeiro plano para segundo plano; o Agent pode continuar lendo-a com job_output.',
      'rollback-turn.label': 'Reverter turno',
      'rollback-turn.desc': 'Desfaz a conversa, os resultados de ferramentas e o trabalho de subagentes do último turno.',
      'rollback-step.label': 'Reverter etapa',
      'rollback-step.desc': 'Desfaz apenas a última etapa do último turno.',
      confirmTurnTitle: 'Reverter este turno?',
      confirmTurnBody: 'A conversa, os resultados de ferramentas e os subagentes deste turno saem da memória da IA; o trabalho ativo é interrompido primeiro.',
      confirmStepTitle: 'Reverter esta etapa?',
      confirmStepBody: 'A última etapa e o trabalho de subagentes nela são removidos; o trabalho ativo é interrompido primeiro.',
      confirmImpact: 'Uma sessão de reversão é criada e a original é arquivada. Arquivos já gravados no espaço de trabalho não são restaurados.',
      cancel: 'Cancelar',
      confirm: 'Reverter',
      busy: 'Processando…',
      resultTerminated: 'Foi solicitado encerrar as chamadas de ferramenta atuais. As tarefas em segundo plano continuam em execução.',
      resultSuspended: 'Suspenso como tarefa em segundo plano. O Agent pode continuar acompanhando-a com job_output.',
      errorUnavailable: 'O controle de execução ainda não está pronto. Tente novamente.',
      errorNetwork: 'Não foi possível conectar ao Host: {message}',
      errorGeneric: 'A ação falhou: {message}',
    }

    const ACTIONS = [
      { action: 'terminate', tone: 'danger', icon: 'terminate' },
      { action: 'suspend', tone: 'warn', icon: 'suspend' },
      { action: 'rollback-turn', tone: 'danger', icon: 'rollbackTurn' },
      { action: 'rollback-step', tone: 'danger', icon: 'rollbackStep' },
    ]

    const STYLE = `
.dsh-run-control-root { position: relative; display: inline-flex; min-width: 0; }
.dsh-run-control-trigger { display: inline-flex; align-items: center; gap: 4px; height: 28px; padding: 0 6px 0 7px; border: 0; border-radius: 8px; outline: none; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; line-height: 20px; white-space: nowrap; cursor: pointer; }
.dsh-run-control-trigger:hover:not(:disabled), .dsh-run-control-trigger[aria-expanded="true"] { background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); color: var(--dsw-alias-label-primary); }
.dsh-run-control-trigger:focus-visible, .dsh-run-control-item:focus-visible, .dsh-run-control-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dsh-run-control-trigger:disabled { color: var(--dsw-alias-state-idle-primary); cursor: default; }
.dsh-run-control-trigger svg { flex: 0 0 auto; }
.dsh-run-control-chevron { transition: transform 120ms ease; }
.dsh-run-control-trigger[aria-expanded="true"] .dsh-run-control-chevron { transform: rotate(180deg); }
.dsh-run-control-label { overflow: hidden; text-overflow: ellipsis; }
.dsh-run-control-card { position: fixed; z-index: 1200; box-sizing: border-box; padding: 6px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary); box-shadow: 0 12px 32px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent); font-size: 13px; line-height: 20px; overflow-y: auto; overscroll-behavior: contain; }
.dsh-run-control-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 8px 7px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; font-weight: 500; }
.dsh-run-control-items { display: flex; flex-direction: column; gap: 1px; }
.dsh-run-control-item { box-sizing: border-box; display: flex; align-items: flex-start; gap: 9px; width: 100%; padding: 7px 8px; border: 0; border-radius: 8px; outline: none; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; text-align: left; cursor: pointer; }
.dsh-run-control-item:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); }
.dsh-run-control-item[data-tone="danger"]:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }
.dsh-run-control-item[data-tone="warn"]:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); }
.dsh-run-control-item:disabled { opacity: 0.5; cursor: default; }
.dsh-run-control-glyph { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; width: 26px; height: 26px; margin-top: 1px; border-radius: 7px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-secondary); }
.dsh-run-control-item[data-tone="danger"] .dsh-run-control-glyph { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); color: var(--dsw-alias-state-error-primary); }
.dsh-run-control-item[data-tone="warn"] .dsh-run-control-glyph { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 15%, transparent); color: var(--dsw-alias-state-warn-primary); }
.dsh-run-control-item-copy { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.dsh-run-control-item-title { font-size: 13px; line-height: 19px; font-weight: 500; }
.dsh-run-control-item-desc { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 17px; }
.dsh-run-control-result { display: flex; align-items: flex-start; gap: 7px; margin: 0 0 4px; padding: 7px 8px; border-radius: 8px; background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 11%, transparent); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; white-space: pre-wrap; overflow-wrap: anywhere; }
.dsh-run-control-result[data-tone="error"] { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 11%, transparent); }
.dsh-run-control-result svg { flex: 0 0 auto; margin-top: 2px; color: var(--dsw-alias-state-success-primary); }
.dsh-run-control-result[data-tone="error"] svg { color: var(--dsw-alias-state-error-primary); }
.dsh-run-control-confirm { padding: 7px 7px 5px; }
.dsh-run-control-confirm-head { display: flex; align-items: flex-start; gap: 9px; }
.dsh-run-control-confirm-head > svg { flex: 0 0 auto; margin-top: 2px; color: var(--dsw-alias-state-warn-primary); }
.dsh-run-control-confirm-title { margin: 0; font-size: 14px; line-height: 21px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.dsh-run-control-confirm-body { margin: 3px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.dsh-run-control-confirm-note { margin: 9px 0 0; padding: 7px 9px; border-radius: 8px; background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 13%, transparent); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; }
.dsh-run-control-confirm-actions { display: flex; justify-content: flex-end; gap: 6px; margin-top: 10px; }
.dsh-run-control-btn { height: 28px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; outline: none; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; line-height: 18px; cursor: pointer; }
.dsh-run-control-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-1); }
.dsh-run-control-btn[data-variant="danger"] { border-color: var(--dsw-alias-state-error-primary); background: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-bg-base); font-weight: 500; }
.dsh-run-control-btn[data-variant="danger"]:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 85%, var(--dsw-alias-label-primary)); }
.dsh-run-control-btn:disabled { opacity: 0.55; cursor: default; }
.dsh-run-control-busy { padding: 2px 8px 5px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.dsh-run-control-readonly { box-sizing: border-box; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px; margin: 0 24px 20px; min-height: 54px; padding: 10px 16px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dsh-run-control-readonly-copy { display: flex; flex: 1 1 210px; flex-wrap: wrap; align-items: baseline; justify-content: center; gap: 4px 8px; min-width: 0; text-align: center; }
.dsh-run-control-readonly-copy strong { color: var(--dsw-alias-label-primary); font-weight: 510; }
.dsh-run-control-readonly .dsh-run-control-root { flex: 0 0 auto; }
@media (max-width: 480px) { .dsh-run-control-label { display: none; } }
`

    function Glyph({ name, size = 16, className }) {
      const base = {
        viewBox: '0 0 16 16', width: size, height: size, 'aria-hidden': true,
        className, focusable: false,
      }
      const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }
      if (name === 'control') {
        return h('svg', base,
          h('path', { d: 'M2.5 4.5h11M2.5 8h11M2.5 11.5h11', ...stroke }),
          h('circle', { cx: 5.2, cy: 4.5, r: 1.55, fill: 'currentColor' }),
          h('circle', { cx: 10.6, cy: 8, r: 1.55, fill: 'currentColor' }),
          h('circle', { cx: 6.7, cy: 11.5, r: 1.55, fill: 'currentColor' }),
        )
      }
      if (name === 'chevron') {
        return h('svg', base, h('path', { d: 'm4 6 4 4 4-4', ...stroke }))
      }
      if (name === 'terminate') {
        return h('svg', base, h('rect', { x: 3.5, y: 3.5, width: 9, height: 9, rx: 1.8, fill: 'currentColor' }))
      }
      if (name === 'suspend') {
        return h('svg', base,
          h('rect', { x: 2.6, y: 3, width: 2.4, height: 10, rx: 0.9, fill: 'currentColor' }),
          h('rect', { x: 6.6, y: 3, width: 2.4, height: 10, rx: 0.9, fill: 'currentColor' }),
          h('path', { d: 'M11 8h3m-1.9-1.9L14 8l-1.9 1.9', ...stroke }),
        )
      }
      if (name === 'rollbackTurn') {
        return h('svg', base,
          h('path', { d: 'M3.5 6.1A5.25 5.25 0 1 1 3.1 9.7', ...stroke }),
          h('path', { d: 'M2.5 2.8v3.8h3.8', ...stroke }),
        )
      }
      if (name === 'rollbackStep') {
        return h('svg', base, h('path', { d: 'M6.8 3.2 3 7l3.8 3.8M3.5 7h5.15a4 4 0 0 1 4 4v1.5', ...stroke }))
      }
      if (name === 'success') {
        return h('svg', base,
          h('circle', { cx: 8, cy: 8, r: 6.2, ...stroke }),
          h('path', { d: 'm5.2 8.2 1.9 1.9 3.7-4', ...stroke }),
        )
      }
      if (name === 'error') {
        return h('svg', base,
          h('circle', { cx: 8, cy: 8, r: 6.2, ...stroke }),
          h('path', { d: 'm5.8 5.8 4.4 4.4m0-4.4-4.4 4.4', ...stroke }),
        )
      }
      return h('svg', base,
        h('path', { d: 'M8 2.2 14.1 13H1.9L8 2.2Z', ...stroke }),
        h('path', { d: 'M8 6.1v3.1', ...stroke }),
        h('circle', { cx: 8, cy: 11, r: 0.8, fill: 'currentColor' }),
      )
    }

    function format(template, vars) {
      return String(template).replace(/\{(\w+)\}/g, (match, key) => (vars && vars[key] !== undefined ? String(vars[key]) : match))
    }

    function RunControl(props) {
      const { t, sessionId, useDocumentPortal, runControlContext: ctx } = props
      const Portal = useDocumentPortal()
      const rootRef = useRef(null)
      const triggerRef = useRef(null)
      const menuRef = useRef(null)
      const [open, setOpen] = useState(false)
      const [confirm, setConfirm] = useState(null)
      const [busy, setBusy] = useState(null)
      const [result, setResult] = useState(null)
      const [position, setPosition] = useState(null)
      const headingId = useId()

      const reset = useCallback(() => {
        setConfirm(null)
        setResult(null)
        setBusy(null)
      }, [])

      const close = useCallback((refocus) => {
        setOpen(false)
        reset()
        if (refocus) window.setTimeout(() => triggerRef.current?.focus(), 0)
      }, [reset])

      const place = useCallback(() => {
        const rect = triggerRef.current?.getBoundingClientRect()
        if (!rect) return
        const width = Math.min(348, window.innerWidth - 24)
        const maxRight = Math.max(12, window.innerWidth - 12 - width)
        const right = Math.min(Math.max(window.innerWidth - rect.right, 12), maxRight)
        setPosition({
          right,
          bottom: Math.max(12, window.innerHeight - rect.top + 8),
          width,
          maxHeight: Math.max(170, Math.min(560, rect.top - 16)),
        })
      }, [])

      useLayoutEffect(() => {
        if (!open) return undefined
        place()
        window.addEventListener('resize', place)
        return () => window.removeEventListener('resize', place)
      }, [open, place])

      useEffect(() => {
        if (!open) return undefined
        const inside = (target) => rootRef.current?.contains(target) === true || menuRef.current?.contains(target) === true
        const onPointer = (event) => { if (!inside(event.target)) close(false) }
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          close(true)
        }
        document.addEventListener('pointerdown', onPointer, true)
        document.addEventListener('mousedown', onPointer, true)
        document.addEventListener('keydown', onKey, true)
        return () => {
          document.removeEventListener('pointerdown', onPointer, true)
          document.removeEventListener('mousedown', onPointer, true)
          document.removeEventListener('keydown', onKey, true)
        }
      }, [open, close])

      useEffect(() => {
        if (!open) return undefined
        const frame = window.requestAnimationFrame(() => {
          if (confirm !== null) {
            menuRef.current?.querySelector('[data-run-control-cancel]')?.focus()
            return
          }
          const items = menuRef.current?.querySelectorAll('[role="menuitem"]:not(:disabled)') ?? []
          if (items.length > 0) items[0].focus()
        })
        return () => window.cancelAnimationFrame(frame)
      }, [open, confirm])

      const focusables = () => Array.from(menuRef.current?.querySelectorAll('[role="menuitem"]:not(:disabled), button:not(:disabled)') ?? [])
      const moveFocus = (event, delta) => {
        const all = focusables()
        if (all.length === 0) return
        const index = all.indexOf(document.activeElement)
        const next = index < 0 ? (delta > 0 ? 0 : all.length - 1) : (index + delta + all.length) % all.length
        all[next].focus()
      }
      const onMenuKeyDown = (event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          event.stopPropagation()
          moveFocus(event, event.key === 'ArrowDown' ? 1 : -1)
        } else if (event.key === 'Home' || event.key === 'End') {
          const all = focusables()
          if (all.length === 0) return
          event.preventDefault()
          event.stopPropagation()
          all[event.key === 'Home' ? 0 : all.length - 1].focus()
        }
      }

      const openMenu = () => {
        if (open) {
          close(true)
          return
        }
        reset()
        setPosition(null)
        setOpen(true)
      }

      const execute = async (action) => {
        if (busy !== null) return
        setBusy(action)
        setResult(null)
        try {
          const active = String(ctx.locale.getLocale?.()?.active ?? '').toLowerCase()
          const language = active.startsWith('zh') ? 'zh' : 'en'
          const response = await ctx.remote.commands.execute(sessionId, `/runcontrol ${action} ${language}`, [])
          if (!response?.ok) throw new Error(response?.error?.message ?? 'remote command failed')
          if (response.value === undefined) {
            setConfirm(null)
            setResult({ tone: 'error', text: t('errorUnavailable') })
            return
          }
          const outcome = response.value.result
          if (outcome?.kind !== 'success') {
            setConfirm(null)
            setResult({ tone: 'error', text: outcome?.text || t('errorGeneric', { message: 'unknown error' }) })
            return
          }
          if (action === 'rollback-turn' || action === 'rollback-step') {
            const match = /ROLLBACK_SESSION_ID=([A-Za-z0-9._:-]+)/.exec(outcome.text ?? '')
            if (!match) {
              setConfirm(null)
              setResult({ tone: 'error', text: t('errorGeneric', { message: 'missing session id' }) })
              return
            }
            close(false)
            ctx.uiWorkspace.openSession(match[1])
            return
          }
          setConfirm(null)
          const message = action === 'terminate'
            ? t('resultTerminated')
            : action === 'suspend' ? t('resultSuspended') : outcome.text
          setResult({ tone: 'success', text: message })
        } catch (error) {
          setConfirm(null)
          setResult({ tone: 'error', text: t('errorNetwork', { message: error instanceof Error ? error.message : String(error) }) })
        } finally {
          setBusy(null)
        }
      }

      const title = confirm === 'turn' ? t('confirmTurnTitle') : t('confirmStepTitle')
      const body = confirm === 'turn' ? t('confirmTurnBody') : t('confirmStepBody')

      let content
      if (confirm !== null) {
        content = h('div', { className: 'dsh-run-control-confirm', role: 'alertdialog', 'aria-labelledby': headingId, 'aria-describedby': `${headingId}-body` },
          h('div', { className: 'dsh-run-control-confirm-head' },
            h(Glyph, { name: 'warning', size: 18 }),
            h('div', null,
              h('h2', { id: headingId, className: 'dsh-run-control-confirm-title' }, title),
              h('p', { id: `${headingId}-body`, className: 'dsh-run-control-confirm-body' }, body),
            ),
          ),
          h('p', { className: 'dsh-run-control-confirm-note' }, t('confirmImpact')),
          h('div', { className: 'dsh-run-control-confirm-actions' },
            h('button', {
              type: 'button', className: 'dsh-run-control-btn', disabled: busy !== null,
              'data-run-control-cancel': '', onClick: () => { setConfirm(null); window.setTimeout(() => triggerRef.current?.focus(), 0) },
            }, t('cancel')),
            h('button', {
              type: 'button', className: 'dsh-run-control-btn', 'data-variant': 'danger',
              disabled: busy !== null, 'data-run-control-confirm': confirm,
              onClick: () => { void execute(confirm === 'turn' ? 'rollback-turn' : 'rollback-step') },
            }, busy !== null ? t('busy') : t('confirm')),
          ),
        )
      } else {
        content = h(React.Fragment, null,
          result !== null && h('div', {
            className: 'dsh-run-control-result', 'data-tone': result.tone, 'data-run-control-result': result.tone,
            role: result.tone === 'error' ? 'alert' : 'status',
          },
            h(Glyph, { name: result.tone === 'error' ? 'error' : 'success', size: 15 }),
            h('span', null, result.text),
          ),
          h('div', { className: 'dsh-run-control-items' },
            ACTIONS.map((item) => h('button', {
              key: item.action,
              type: 'button', role: 'menuitem',
              className: 'dsh-run-control-item', 'data-tone': item.tone,
              'data-run-control-action': item.action,
              disabled: busy !== null,
              onClick: () => {
                if (item.action === 'rollback-turn' || item.action === 'rollback-step') {
                  setResult(null)
                  setConfirm(item.action === 'rollback-turn' ? 'turn' : 'step')
                  return
                }
                void execute(item.action)
              },
            },
              h('span', { className: 'dsh-run-control-glyph' }, h(Glyph, { name: item.icon, size: 16 })),
              h('span', { className: 'dsh-run-control-item-copy' },
                h('span', { className: 'dsh-run-control-item-title' }, t(`${item.action}.label`)),
                h('span', { className: 'dsh-run-control-item-desc' }, t(`${item.action}.desc`)),
              ),
            )),
          ),
          busy !== null && h('div', { className: 'dsh-run-control-busy', role: 'status' }, t('busy')),
        )
      }

      return h('div', { className: 'dsh-run-control-root', ref: rootRef, onKeyDown: onMenuKeyDown },
        h('style', null, STYLE),
        h('button', {
          ref: triggerRef, type: 'button', className: 'dsh-run-control-trigger',
          'data-run-control-trigger': '', 'aria-label': t('triggerAria'), title: t('triggerAria'),
          'aria-haspopup': 'menu', 'aria-expanded': open, 'aria-controls': open ? `${headingId}-menu` : undefined,
          onClick: openMenu,
          onKeyDown: (event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              if (!open) setOpen(true)
              else moveFocus(event, event.key === 'ArrowDown' ? 1 : -1)
            }
          },
        },
          h(Glyph, { name: 'control', size: 15 }),
          h('span', { className: 'dsh-run-control-label' }, t('trigger')),
          h(Glyph, { name: 'chevron', size: 12, className: 'dsh-run-control-chevron' }),
        ),
        open && h(Portal, null,
          h('div', {
            ref: menuRef, id: `${headingId}-menu`, className: 'dsh-run-control-card',
            'data-run-control-menu': '', role: confirm === null ? 'menu' : 'dialog',
            'aria-label': confirm === null ? t('menuAria') : undefined,
            'aria-busy': busy !== null,
            style: position ?? { right: 16, bottom: 120, width: 340, maxHeight: 520 },
          },
            confirm === null && h('div', { className: 'dsh-run-control-heading' },
              h('span', null, t('menuTitle')),
            ),
            content,
          ),
        ),
      )
    }

    // The slot renderer passes `t` and all standard hooks as props. This tiny
    // wrapper captures the plugin context for the imperative remote call and
    // navigation actions without duplicating the translated view component.
    function makeView(ctx) {
      return function RunControlView(props) {
        return h(RunControl, { ...props, runControlContext: ctx })
      }
    }

    /**
     * The built-in one-shot/unknown subagent composer is read-only, so the
     * normal composer toolbar (and conversation.input.right) never mounts.
     * This later chain candidate takes over that same composer seat and keeps
     * the read-only explanation while adding the run-control button beside it.
     * Continuable children and ordinary sessions still get the normal composer.
     */
    function selectReadOnlySubagent(owner) {
      const subagent = owner?.session?.subagent
      if (subagent === undefined || subagent === null) return null
      if (subagent.address?.mode === 'one-shot') return { reason: 'one-shot' }
      if (subagent.address?.mode === 'unknown') return { reason: 'unknown' }
      return null
    }

    function readOnlySubagentCopy(ctx, reason) {
      const oneShot = reason === 'one-shot'
      const titleKey = oneShot ? 'readonly.oneShot.title' : 'readonly.title'
      const bodyKey = oneShot ? 'readonly.oneShot.body' : 'readonly.unknown.body'
      try {
        const tSubagent = ctx.locale.bind('subagent')
        const title = tSubagent(titleKey)
        const body = tSubagent(bodyKey)
        if (title !== titleKey && body !== bodyKey) return { title, body }
      } catch { /* the subagent UI may not be composed in a minimal profile */ }
      return oneShot
        ? { title: 'One-shot subagent record', body: 'One-shot tasks do not accept follow-ups; review the full execution record here.' }
        : { title: 'This subagent is read-only for now', body: 'Read the child session to determine whether it can be continued.' }
    }

    function ReadOnlyRunControlComposer(props) {
      const ctx = props.runControlContext
      const reason = props.matched?.reason === 'one-shot' ? 'one-shot' : 'unknown'
      const copy = readOnlySubagentCopy(ctx, reason)
      return h('div', { className: 'dsh-run-control-readonly', 'data-run-control-readonly': '' },
        h('div', { className: 'dsh-run-control-readonly-copy', role: 'status' },
          h('strong', null, copy.title),
          h('span', null, copy.body),
        ),
        h(RunControl, props),
      )
    }

    function makeReadOnlyView(ctx) {
      return function ReadOnlyRunControlView(props) {
        return h(ReadOnlyRunControlComposer, { ...props, runControlContext: ctx })
      }
    }

    return {
      inject: ['slots', 'remote', 'remote.commands', 'locale', 'uiWorkspace'],
      // Exposed for the package's dictionary-parity regression test; the slot loader ignores extra fields.
      locales: { zh, en, ja, es, fr, de, ru, pt },
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'dsh-run-control: dictionaries')
        ctx.effect(() => ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
          name: 'conversation.input.right',
          id: 'run-control',
          order: 10,
          locale: NS,
        }, makeView(ctx))), 'dsh-run-control: composer button')
        ctx.effect(() => ctx.slots.inject('conversation.composer', () => ctx.slots.register({
          name: 'conversation.composer',
          // Priority is ascending here: -20 is tried before the built-in
          // read-only subagent elector at -10, while still declining every
          // continuable child and ordinary Session.
          priority: -20,
          locale: NS,
          select: selectReadOnlySubagent,
        }, makeReadOnlyView(ctx))), 'dsh-run-control: read-only subagent composer')
      },
    }
  },
})
