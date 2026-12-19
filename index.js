/**
 * Host half of dsh-run-control.
 *
 * The UI talks to this half through the `/runcontrol` session command. One
 * tools/execute wrapper owns the cancellation signal of every root-level tool
 * call. A "suspend" claims that wrapper and returns a synthetic model-facing
 * result immediately, while the real call keeps running as a producer for a
 * regular ctx.jobs background job. The job-tools surface can then read, wait
 * for, and cancel it exactly like any other background job.
 */
import { randomUUID } from 'node:crypto'

export const name = 'dsh-run-control'
export const inject = ['commands']

const COMMAND_NAME = 'runcontrol'
const ROLLBACK_MARKER = 'ROLLBACK_SESSION_ID='
const MAX_BACKGROUND_TEXT = 128 * 1024
const LIVE_JOB = new Set(['running', 'stopping'])
const TERMINATE_MESSAGE = 'Terminated by run control.'
const ROLLBACK_MESSAGE = 'Rolled back by run control.'

const isObject = (value) => value !== null && typeof value === 'object'
const errorMessage = (error) => error instanceof Error ? error.message : String(error)
const sleep = (ms) => new Promise((resolve) => {
  const timer = setTimeout(resolve, ms)
  timer.unref?.()
})

const text = (locale, zh, en) => (locale === 'zh' ? zh : en)

function jobSummary(exec) {
  const args = exec.arguments
  let summary = ''
  if (isObject(args)) {
    for (const key of ['description', 'title', 'command', 'file_path', 'path', 'prompt', 'url']) {
      const value = args[key]
      if (typeof value === 'string' && value.trim() !== '') {
        summary = value.trim().replace(/\s+/g, ' ')
        break
      }
    }
  }
  if (summary === '') summary = String(exec.callId)
  if (summary.length > 96) summary = `${summary.slice(0, 93)}...`
  return `${exec.name} - ${summary}`
}

/** Turn one lossless tool result into the text stored in the background job ring. */
function resultText(result) {
  const parts = []
  if (Array.isArray(result?.content)) {
    for (const block of result.content) {
      if (block?.type === 'text' && typeof block.text === 'string') parts.push(block.text)
    }
  }
  let body = parts.join('\n')
  if (body === '' && result?.value !== undefined) {
    try { body = JSON.stringify(result.value) } catch { /* not serializable; use fallback */ }
  }
  if (body === '') body = result?.isError === true ? '(tool call failed without output)' : '(no output)'
  if (body.length > MAX_BACKGROUND_TEXT) {
    body = `${body.slice(0, MAX_BACKGROUND_TEXT)}\n[output clipped by run control at ${MAX_BACKGROUND_TEXT} characters]`
  }
  return body
}

function failureDetail(result) {
  if (result?.error === undefined) return 'tool call failed'
  if (typeof result.error === 'string') return result.error
  return result.error.message ?? result.error.reason ?? 'tool call failed'
}

function suspendedMessage(toolName, jobId, foreignOwnerId) {
  const access = foreignOwnerId === undefined
    ? `Use job_list to see its status, job_output with job_id "${jobId}" to read output (wait: true blocks), and job_kill to stop it.`
    : `This job is owned by the lead session (${foreignOwnerId}); the lead Agent can inspect it with job_list and job_output, and can stop it with job_kill.`
  return [
    `Tool call "${toolName}" was suspended by the user and continues in the background as job ${jobId}.`,
    'It is still running; its result will be recorded when it finishes.',
    access,
  ].join(' ')
}

/**
 * A successful wrapper result is normalized through the dispatched tool's own
 * output contract, so the synthetic value must satisfy that contract. Shell
 * tools have a natural "promoted / completed with text output" shape. For any
 * other output contract, an explicit failed result carries the same suspension
 * instructions without pretending to know a valid structured value.
 */
function suspendedResult(entry, jobId, agent) {
  const foreignOwnerId = agent !== undefined && agent.id !== entry.sessionId ? String(agent.id) : undefined
  const message = suspendedMessage(entry.name, jobId, foreignOwnerId)
  const schema = entry.definition?.output?.schema
  const shapes = Array.isArray(schema?.oneOf) ? schema.oneOf : [schema]
  const asCustomBash = shapes.some((shape) => shape?.properties?.status !== undefined
    && shape?.properties?.timedOut !== undefined
    && shape?.properties?.stdout !== undefined
    && shape?.properties?.stderr !== undefined)
  if (asCustomBash) {
    return {
      isError: false,
      value: {
        status: 'completed',
        timedOut: false,
        timeoutMs: 0,
        stdout: { text: message, truncated: false },
        stderr: { text: '', truncated: false },
      },
      content: [{ type: 'text', text: message }],
    }
  }
  const asBuiltInBash = shapes.some((shape) => shape?.properties?.kind !== undefined
    && shape?.properties?.jobId !== undefined
    && shape?.properties?.output !== undefined
    && (shape.properties.kind.const === 'promoted'
      || (Array.isArray(shape.properties.kind.enum) && shape.properties.kind.enum.includes('promoted'))))
  if (asBuiltInBash) {
    return {
      isError: false,
      value: {
        kind: 'promoted',
        cwd: agent?.session?.header?.cwd ?? '',
        jobId,
        timeoutMs: 0,
        output: message,
      },
      content: [{ type: 'text', text: message }],
    }
  }
  return {
    isError: true,
    error: { message, info: { name: 'RunControlSuspended', code: 'RUN_CONTROL_SUSPENDED' } },
    content: [{ type: 'text', text: message }],
  }
}

/**
 * Wrap an already-running tool call in an ordinary background job. No work is
 * restarted: the job producer is simply the still-pending tools/execute promise.
 * @returns the registry-issued job id.
 */
function createBackgroundJob(jobs, agent, entry, controlledJobs) {
  let killRequested = false
  let killReason
  // Subagent-owned jobs would be killed by owner cleanup as soon as the
  // child's turn goes idle. The caller passes the lead/root Agent as `agent`,
  // so a suspended subagent call stays alive after the child settles.
  const owner = agent.id
  const fromSubagent = agent.id !== entry.sessionId
  const done = entry.running.then(
    (outcome) => {
      let status = 'completed'
      let detail
      let body
      if (outcome.kind === 'error') {
        status = 'failed'
        detail = errorMessage(outcome.error)
        body = `[tool call error] ${detail}`
      } else if (outcome.result?.isError === true) {
        status = 'failed'
        detail = failureDetail(outcome.result)
        body = resultText(outcome.result)
      } else {
        body = resultText(outcome.result)
      }
      if (killRequested) {
        status = 'killed'
        detail = killReason !== undefined && killReason !== '' ? killReason : detail
      }
      return { status, ...(detail === undefined ? {} : { detail }), output: body }
    },
    (error) => ({ status: 'failed', detail: errorMessage(error), output: `[tool call error] ${errorMessage(error)}` }),
  ).then((settled) => {
    try { entry.jobHandle?.append(settled.output) } catch { /* the registry may already be torn down */ }
    return {
      status: settled.status,
      ...(settled.detail === undefined ? {} : { detail: settled.detail }),
      result: settled.output,
    }
  })

  const id = jobs.start({
    kind: 'tool',
    label: fromSubagent ? `(subagent) ${entry.label}` : entry.label,
    owner,
    toolCall: { callId: entry.callId, rootCallId: entry.rootCallId },
    run(job) {
      entry.jobHandle = job
      job.updateProgress('running in background after user suspension')
      return {
        done,
        cancel(reason) {
          killRequested = true
          killReason = reason
          if (!entry.controller.signal.aborted) {
            entry.controller.abort(new Error(reason ?? 'background task cancelled'))
          }
        },
      }
    },
  })
  controlledJobs.set(id, owner)
  void done.then(() => controlledJobs.delete(id), () => controlledJobs.delete(id))
  return id
}

async function readEvents(session) {
  if (typeof session?.readEvents === 'function') return await session.readEvents()
  if (typeof session?.snapshotEvents === 'function') return session.snapshotEvents()
  return []
}

function lastIndex(events, predicate) {
  for (let i = events.length - 1; i >= 0; i--) if (predicate(events[i])) return i
  return -1
}

/**
 * Derive an inclusive fork boundary immediately before the current/latest turn
 * or its last step. The boundary is null only when the cut begins at seq 0, in
 * which case there is no prefix to fork and a fresh blank session is used.
 */
function rollbackBoundary(events, kind) {
  const turnIndex = lastIndex(events, (event) => event?.type === 'turn/start')
  if (turnIndex < 0) return { error: 'rollback-no-turn' }
  const turnStart = events[turnIndex]
  let cutIndex = turnIndex
  if (kind === 'step') {
    cutIndex = -1
    for (let i = events.length - 1; i > turnIndex; i--) {
      if (events[i]?.type === 'step/start') { cutIndex = i; break }
    }
    if (cutIndex < 0) return { error: 'rollback-no-step' }
  }
  return {
    boundarySeq: cutIndex > 0 ? Number(events[cutIndex - 1].seq) : null,
    cutIndex,
    cutEvent: events[cutIndex],
    turnStart,
  }
}

function directCutSubagents(events, cutIndex) {
  const ids = new Set()
  for (let i = cutIndex; i < events.length; i++) {
    const event = events[i]
    if (event?.type === 'subagent/catalog') {
      const id = event.data?.childId
      if (typeof id === 'string' && id !== '') ids.add(id)
    }
  }
  return ids
}

async function listTree(ctx, rootId) {
  const service = ctx.get('subagents')
  if (service === undefined || typeof service.listDescendants !== 'function') return []
  try {
    const rows = await Promise.race([service.listDescendants(rootId), sleep(2500).then(() => [])])
    return Array.isArray(rows) ? rows.filter((row) => row?.kind === 'child') : []
  } catch (error) {
    ctx.logger?.warn?.(`run control: could not list subagents for ${rootId}: ${errorMessage(error)}`)
    return []
  }
}

async function affectedSubagents(ctx, children, cutTime, directIds) {
  const affected = new Set(directIds)
  for (const row of children) {
    if (row.createdAt >= cutTime) affected.add(row.id)
  }
  // A resident child created earlier can receive new work in the cut window.
  const agents = ctx.get('agents')
  for (const row of children) {
    if (affected.has(row.id)) continue
    const live = agents?.get?.(row.id)
    if (live === undefined) continue
    try {
      const events = await readEvents(live.session)
      if (events.some((event) => (event?.type === 'turn/start' || event?.type === 'step/start') && event.time >= cutTime)) {
        affected.add(row.id)
      }
    } catch { /* an unreadable child is still handled by the archive fallback below */ }
  }
  // Descendants of an affected child were created by work in the cut window.
  let changed = true
  while (changed) {
    changed = false
    for (const row of children) {
      if (!affected.has(row.id) && affected.has(row.parentId)) {
        affected.add(row.id)
        changed = true
      }
    }
  }
  return affected
}

async function stopAgentsAndJobs(ctx, agent, stopIds, reason) {
  const agents = ctx.get('agents')
  const jobs = ctx.get('jobs')
  const idle = []
  for (const id of stopIds) {
    const live = id === agent.id ? agent : agents?.get?.(id)
    if (live === undefined) continue
    try {
      if (typeof live.cancel === 'function') live.cancel({ kind: 'user' })
      if (typeof live.inbox?.clear === 'function') live.inbox.clear()
    } catch (error) {
      ctx.logger?.warn?.(`run control: could not cancel agent ${id}: ${errorMessage(error)}`)
    }
    if (typeof live.whenIdle === 'function') {
      idle.push(Promise.resolve(live.whenIdle()).catch(() => undefined))
    }
  }
  await Promise.race([Promise.allSettled(idle), sleep(900)])

  const liveJobs = new Map()
  for (const id of stopIds) {
    let views = []
    try { views = jobs?.list?.(id) ?? [] } catch { views = [] }
    for (const view of views) {
      if (LIVE_JOB.has(view?.status) && !liveJobs.has(view.id)) liveJobs.set(view.id, { id: view.id, caller: id })
    }
  }
  for (const job of liveJobs.values()) {
    try { jobs.kill(job.id, job.caller, reason) } catch (error) {
      ctx.logger?.warn?.(`run control: could not stop job ${job.id}: ${errorMessage(error)}`)
    }
  }
  if (liveJobs.size > 0 && jobs !== undefined) {
    await Promise.race([
      Promise.allSettled([...liveJobs.values()].map((job) => jobs.wait(job.id, 2500, job.caller).catch(() => undefined))),
      sleep(2800),
    ])
  }
  return liveJobs.size
}

async function createBlankLike(ctx, agent) {
  const controller = ctx.get('sessionController')
  if (controller === undefined || typeof controller.create !== 'function') {
    throw new Error('sessionController is unavailable')
  }
  const header = agent.session.header
  let workspace
  try {
    workspace = ctx.get('workspaceRegistry')?.list?.().find((candidate) => candidate.sessionIds?.includes(agent.id))
  } catch { workspace = undefined }
  const request = {}
  if (workspace !== undefined) request.workspaceId = workspace.id
  else if (typeof header.cwd === 'string' && header.cwd !== '') request.cwd = header.cwd
  if (typeof header.agentPreset === 'string' && header.agentPreset !== '') request.agentPreset = header.agentPreset
  const created = await controller.create(request)
  return created.sessionId
}

/**
 * Fork the captured prefix the way SessionController.fork does, but own the
 * child identity before agent creation. That lets the agent/created listener
 * below clear any inbox item inherited from the reverted turn before the agent
 * loop releases queued input — otherwise the prompt for the reverted turn
 * would immediately replay as a new turn in the child.
 */
async function forkSessionAt(ctx, agent, boundarySeq, clearInboxOnCreate) {
  const controller = ctx.get('sessionController')
  const query = ctx.get('sessionQuery')
  const helper = controller?.agents
  if (controller === undefined || query === undefined || helper === undefined
    || typeof query.observeSession !== 'function' || typeof helper.composeAgent !== 'function'
    || typeof helper.presetForObservation !== 'function') {
    throw new Error('sessionController fork helpers are unavailable')
  }
  const observation = await query.observeSession(agent.id)
  const childId = `session-${randomUUID()}`
  const warnings = []
  let workspace
  clearInboxOnCreate.add(childId)
  try {
    workspace = ctx.get('workspaceRegistry')?.list?.().find((candidate) => candidate.sessionIds?.includes(agent.id))
    const composition = await helper.composeAgent(helper.presetForObservation(observation))
    const selection = ctx.get('agentDefaultModel')?.currentSelection?.()
    const meta = {
      origin: 'rewind',
      parentSession: agent.id,
      ...(composition?.agentPreset === undefined ? {} : { agentPreset: composition.agentPreset }),
    }
    const childData = await observation.data.fork(childId, { at: boundarySeq, meta })
    await ctx.get('agents').createFromData(childData, {
      mode: 'create',
      agentOptions: selection === undefined ? {} : { provider: selection.provider, model: selection.model },
      ...(composition?.setup === undefined ? {} : { setup: composition.setup }),
    })
  } catch (error) {
    clearInboxOnCreate.delete(childId)
    try { await observation[Symbol.dispose]?.() } catch { /* already disposed */ }
    throw error
  }
  try {
    if (workspace !== undefined) await workspace.attachSession(childId)
  } catch (error) {
    warnings.push(`new session ${childId} was created but could not attach to its workspace: ${errorMessage(error)}`)
    ctx.logger?.warn?.(`run control: ${warnings[warnings.length - 1]}`)
  }
  // The agent/created listener reads this set synchronously. Keeping the id
  // until here also covers any synchronous release ahead of the first await.
  clearInboxOnCreate.delete(childId)
  try { await observation[Symbol.dispose]?.() } catch { /* already disposed */ }
  return { childId, warnings }
}

async function rollback(ctx, agent, kind, locale, clearInboxOnCreate) {
  const sessionId = agent.id
  let events
  try { events = await readEvents(agent.session) } catch (error) {
    return { kind: 'error', text: text(locale, `无法读取会话记录：${errorMessage(error)}`, `Could not read the session log: ${errorMessage(error)}`) }
  }
  const plan = rollbackBoundary(events, kind)
  if (plan.error === 'rollback-no-turn') {
    return { kind: 'error', text: text(locale, '没有可回退的轮次。', 'Nothing to roll back: this session has no turn.') }
  }
  if (plan.error === 'rollback-no-step') {
    return { kind: 'error', text: text(locale, '当前轮次没有可回退的步骤。', 'Nothing to roll back: the latest turn has no step.') }
  }

  const cutTime = typeof plan.cutEvent?.time === 'number' ? plan.cutEvent.time : 0
  const directIds = directCutSubagents(events, plan.cutIndex)
  const children = await listTree(ctx, sessionId)
  const affected = await affectedSubagents(ctx, children, cutTime, directIds)
  const stopIds = new Set([sessionId, ...children.map((row) => row.id)])
  const warnings = []

  // Stop new work first; the prefix needed for the fork is already captured
  // above and cannot be invalidated by these cancellations.
  await stopAgentsAndJobs(ctx, agent, stopIds, ROLLBACK_MESSAGE)

  // Archive subagent sessions that belong to the cut region. Their durable
  // logs and any resume path are then blocked by the archived-session gate.
  const workspaceRegistry = ctx.get('workspaceRegistry')
  if (workspaceRegistry !== undefined && typeof workspaceRegistry.archiveSession === 'function') {
    for (const id of affected) {
      try { await workspaceRegistry.archiveSession(id, { stopActivity: true }) } catch (error) {
        warnings.push(`subagent ${id}: ${errorMessage(error)}`)
        ctx.logger?.warn?.(`run control: could not archive affected subagent ${id}: ${errorMessage(error)}`)
      }
    }
  } else if (affected.size > 0) {
    warnings.push('workspaceRegistry is unavailable; affected subagent sessions were stopped but not archived')
  }

  try {
    const rootIdle = typeof agent.whenIdle === 'function' ? agent.whenIdle() : undefined
    await Promise.race([Promise.resolve(rootIdle).catch(() => undefined), sleep(2500)])
  } catch { /* cancellation may have torn down the wait; the fork still uses the captured prefix */ }

  let childId
  try {
    if (plan.boundarySeq === null) {
      childId = await createBlankLike(ctx, agent)
    } else {
      const forked = await forkSessionAt(ctx, agent, plan.boundarySeq, clearInboxOnCreate)
      childId = forked.childId
      warnings.push(...forked.warnings)
    }
  } catch (error) {
    return {
      kind: 'error',
      text: text(
        locale,
        `已停止当前工作，但创建回退会话失败：${errorMessage(error)}`,
        `Stopped the active work, but creating the rollback session failed: ${errorMessage(error)}`,
      ),
    }
  }

  let sourceArchived = true
  if (workspaceRegistry !== undefined && typeof workspaceRegistry.archiveSession === 'function') {
    try { await workspaceRegistry.archiveSession(sessionId, { stopActivity: true }) } catch (error) {
      sourceArchived = false
      warnings.push(`source ${sessionId}: ${errorMessage(error)}`)
      ctx.logger?.warn?.(`run control: could not archive source session ${sessionId}: ${errorMessage(error)}`)
    }
  } else {
    sourceArchived = false
  }

  const whatZh = kind === 'turn' ? '本轮' : '本步'
  const whatEn = kind === 'turn' ? 'turn' : 'step'
  const base = text(
    locale,
    `已回退${whatZh}，新会话为 ${childId}。${sourceArchived ? '' : '原会话未能归档，仍会保留在会话列表中。'}`,
    `Rolled back the ${whatEn}. The new session is ${childId}.${sourceArchived ? '' : ' The source session could not be archived and remains in the session list.'}`,
  )
  const warningText = warnings.length === 0
    ? ''
    : text(locale, `\n清理提醒：${warnings.join('; ')}`, `\nCleanup warnings: ${warnings.join('; ')}`)
  return { kind: 'success', text: `${base}${warningText}\n${ROLLBACK_MARKER}${childId}` }
}

/** The addressed Agent plus every live agent reachable through its subagent tree. */
async function controlScope(ctx, agent) {
  const rows = await listTree(ctx, agent.id)
  const registry = ctx.get('agents')
  const members = []
  const seen = new Set()
  for (const id of [agent.id, ...rows.map((row) => row.id)]) {
    if (seen.has(id)) continue
    seen.add(id)
    const live = id === agent.id ? agent : registry?.get?.(id)
    if (live !== undefined) members.push(live)
  }
  return members
}

async function terminate(ctx, agent, locale, activeCalls) {
  const members = await controlScope(ctx, agent)
  const calls = []
  for (const member of members) {
    const entries = activeCalls.get(member.id)
    if (entries !== undefined) calls.push(...entries.values())
  }
  let aborted = 0
  for (const entry of calls) {
    if (!entry.controller.signal.aborted) {
      entry.controller.abort(new Error(TERMINATE_MESSAGE))
      aborted++
    }
  }

  const jobs = ctx.get('jobs')
  const victims = new Map()
  for (const member of members) {
    try {
      for (const view of jobs?.list?.(member.id) ?? []) {
        if (LIVE_JOB.has(view.status)) victims.set(view.id, view)
      }
    } catch (error) {
      ctx.logger?.warn?.(`run control: could not list jobs for ${member.id}: ${errorMessage(error)}`)
    }
  }
  let killed = 0
  for (const view of victims.values()) {
    try {
      const outcome = jobs.kill(view.id, view.owner, TERMINATE_MESSAGE)
      if (outcome === 'requested') killed++
    } catch (error) {
      ctx.logger?.warn?.(`run control: could not terminate job ${view.id}: ${errorMessage(error)}`)
    }
  }

  if (calls.length > 0) await Promise.race([Promise.allSettled(calls.map((entry) => entry.finishedPromise)), sleep(1200)])
  if (victims.size > 0 && jobs !== undefined) {
    await Promise.race([Promise.allSettled([...victims.values()].map((view) => jobs.wait(view.id, 900, view.owner).catch(() => undefined))), sleep(1200)])
  }

  if (aborted === 0 && killed === 0) {
    return {
      kind: 'error',
      text: text(locale, '当前没有可终止的工具调用或后台任务。', 'No running tool call or background task to terminate.'),
    }
  }
  return {
    kind: 'success',
    text: text(
      locale,
      `已请求终止 ${aborted} 个正在运行的工具调用和 ${killed} 个后台任务。`,
      `Requested termination of ${aborted} running tool call(s) and ${killed} background task(s).`,
    ),
  }
}

async function suspend(ctx, agent, locale, activeCalls, controlledJobs) {
  const members = await controlScope(ctx, agent)
  const candidates = []
  for (const member of members) {
    const map = activeCalls.get(member.id)
    if (map === undefined) continue
    for (const entry of map.values()) {
      if (entry.doneState !== 'completed' && !entry.claimed) candidates.push({ entry, owner: member })
    }
  }
  if (candidates.length === 0) {
    return {
      kind: 'error',
      text: text(locale, '当前没有可挂起的前台工具调用。', 'No running foreground tool call to suspend.'),
    }
  }
  const jobs = ctx.get('jobs')
  if (jobs === undefined || typeof jobs.start !== 'function') {
    return {
      kind: 'error',
      text: text(locale, '后台任务服务不可用，无法挂起。', 'The background job service is unavailable, so the call cannot be suspended.'),
    }
  }

  // A subagent's Agent is disposed once it goes idle, which would kill a job
  // it owns. Anchor every suspended call to the lead/root Agent so the job
  // outlives the child turn and the lead can still read or stop it.
  const jobOwner = ctx.get('subagents')?.rootOf?.(agent) ?? agent

  const moved = []
  const failures = []
  for (const { entry, owner } of candidates) {
    if (entry.doneState === 'completed' || entry.claimed) continue
    entry.claimed = true
    let jobId
    try {
      jobId = createBackgroundJob(jobs, jobOwner, entry, controlledJobs)
      entry.jobId = jobId
      entry.detach({ kind: 'detach', result: suspendedResult(entry, jobId, jobOwner) })
      await Promise.race([entry.finishedPromise, sleep(1500)])
      if (entry.outcome === 'detached') {
        moved.push({ jobId, name: entry.name })
      } else {
        // The original call won the race and already returned its real result.
        try { jobs.kill(jobId, jobOwner.id, 'suspension superseded by call completion') } catch { /* already gone */ }
        failures.push(`${entry.name}: call finished before it could be suspended`)
      }
    } catch (error) {
      entry.claimed = false
      failures.push(`${entry.name}: ${errorMessage(error)}`)
    }
  }

  if (moved.length === 0) {
    return {
      kind: 'error',
      text: text(
        locale,
        `挂起失败：${failures.join('; ') || '无法转为后台任务'}`,
        `Suspend failed: ${failures.join('; ') || 'could not move the call to the background'}`,
      ),
    }
  }
  const ids = moved.map((item) => item.jobId).join(', ')
  const names = moved.map((item) => item.name).join(', ')
  const warning = failures.length === 0 ? '' : text(locale, `；部分调用未挂起：${failures.join('; ')}`, `; not suspended: ${failures.join('; ')}`)
  return {
    kind: 'success',
    text: text(
      locale,
      `已挂起 ${names}，现为后台任务 ${ids}。Agent 可继续用 job_output 读取、用 job_kill 停止。${warning}`,
      `Suspended ${names} as background job(s) ${ids}. The Agent can keep using job_output to read them and job_kill to stop them.${warning}`,
    ),
  }
}

export function apply(ctx) {
  /** sessionId -> Map<callId, active entry> */
  const activeCalls = new Map()
  /** job ids created by this plugin, mapped to their owner for unload cleanup */
  const controlledJobs = new Map()
  /** child ids whose inherited inbox must be cleared before queued input is released */
  const clearInboxOnCreate = new Set()

  ctx.on('agent/created', ({ agent }) => {
    if (!clearInboxOnCreate.has(agent.id)) return
    try { agent.inbox?.clear?.() } catch (error) {
      ctx.logger?.warn?.(`run control: could not clear inherited inbox for ${agent.id}: ${errorMessage(error)}`)
    }
  })

  ctx.on('tools/execute', async (exec, next) => {
    if (exec.parent !== undefined || exec.agent === undefined) return next()
    const incomingSignal = exec.signal
    const controller = new AbortController()
    const forwardAbort = () => {
      if (!controller.signal.aborted) controller.abort(incomingSignal.reason ?? new Error('tool call cancelled'))
    }
    if (incomingSignal.aborted) forwardAbort()
    else incomingSignal.addEventListener('abort', forwardAbort, { once: true })
    // Replacing the signal makes this call independently cancellable. The
    // dispatch pipeline fuses it with the caller signal and preserves any
    // timeout wrapper installed before or after this listener.
    //
    // A detached call outlives this tools/execute frame, while the pipeline
    // freezes exec once the synthetic result is committed. The downstream
    // dispatch body always restores exec.signal in its finally block, so keep
    // that property as an accessor: Object.freeze locks the accessor but its
    // setter still lets the late-finishing body restore its saved signal.
    let signalValue = incomingSignal
    const signalDescriptor = Object.getOwnPropertyDescriptor(exec, 'signal')
    if (signalDescriptor === undefined || signalDescriptor.configurable === true) {
      Object.defineProperty(exec, 'signal', {
        configurable: true,
        enumerable: true,
        get() { return signalValue },
        set(value) { signalValue = value },
      })
    }
    exec.signal = controller.signal

    let detach
    const detachment = new Promise((resolve) => { detach = resolve })
    let finished
    const finishedPromise = new Promise((resolve) => { finished = resolve })
    const entry = {
      sessionId: exec.agent.id,
      callId: exec.callId,
      rootCallId: exec.rootCallId ?? exec.callId,
      name: exec.name,
      label: jobSummary(exec),
      definition: exec.definition,
      controller,
      claimed: false,
      doneState: 'running',
      outcome: undefined,
      jobId: undefined,
      jobHandle: undefined,
      detach,
      finishedPromise,
    }
    const running = Promise.resolve().then(() => next()).then(
      (result) => { entry.doneState = 'completed'; return { kind: 'result', result } },
      (error) => { entry.doneState = 'completed'; return { kind: 'error', error } },
    )
    entry.running = running
    let calls = activeCalls.get(exec.agent.id)
    if (calls === undefined) {
      calls = new Map()
      activeCalls.set(exec.agent.id, calls)
    }
    calls.set(exec.callId, entry)

    try {
      const first = await Promise.race([running, detachment])
      if (first?.kind === 'detach') {
        entry.outcome = 'detached'
        return first.result
      }
      entry.outcome = 'completed'
      if (first?.kind === 'error') throw first.error
      return first.result
    } finally {
      const current = activeCalls.get(exec.agent.id)
      if (current?.get(exec.callId) === entry) {
        current.delete(exec.callId)
        if (current.size === 0) activeCalls.delete(exec.agent.id)
      }
      incomingSignal.removeEventListener('abort', forwardAbort)
      exec.signal = incomingSignal
      finished()
    }
  })

  ctx.effect(() => ctx.commands.register({
    name: COMMAND_NAME,
    description: 'Run control: terminate, suspend, or roll back the current turn/step',
    input: { hint: '<terminate|suspend|rollback-turn|rollback-step> [zh|en]' },
    recordInput: false,
    async handler({ agent, rawInput }) {
      const tokens = String(rawInput).trim().split(/\s+/).filter(Boolean)
      const action = tokens[0]
      const locale = (tokens[1] ?? 'en').toLowerCase().startsWith('zh') ? 'zh' : 'en'
      switch (action) {
        case 'terminate': return await terminate(ctx, agent, locale, activeCalls)
        case 'suspend': return await suspend(ctx, agent, locale, activeCalls, controlledJobs)
        case 'rollback-turn': return await rollback(ctx, agent, 'turn', locale, clearInboxOnCreate)
        case 'rollback-step': return await rollback(ctx, agent, 'step', locale, clearInboxOnCreate)
        default:
          return {
            kind: 'error',
            text: text(locale, '未知操作。可用操作：terminate、suspend、rollback-turn、rollback-step。', 'Unknown action. Use terminate, suspend, rollback-turn, or rollback-step.'),
          }
      }
    },
  }), 'dsh-run-control: command')

  // In-flight wrappers keep their closures until they settle, so a reload must
  // not cancel the caller's active work. Background jobs are owned by the job
  // registry and remain readable/controllable through the ordinary job tools.
  ctx.effect(() => () => {
    activeCalls.clear()
    controlledJobs.clear()
    clearInboxOnCreate.clear()
  }, 'dsh-run-control: state cleanup on unload')
}

// Pure helpers, exported for the package's own regression tests.
export const __testing = { rollbackBoundary, directCutSubagents, resultText, suspendedResult, controlScope }
