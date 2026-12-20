import assert from 'node:assert/strict'
import fs from 'node:fs'
import { __testing } from '../index.js'

const { rollbackBoundary, directCutSubagents, resultText, suspendedResult, controlScope, terminate } = __testing

const ev = (seq, type, extra = {}) => ({ seq, type, time: 1000 + seq, data: {}, ...extra })
const events = [
  ev(0, 'turn/start'),
  ev(1, 'user/message'),
  ev(2, 'step/start'),
  ev(3, 'tool/call'),
  ev(4, 'tool/result'),
  ev(5, 'step/end'),
  ev(6, 'step/start'),
  ev(7, 'assistant/message'),
  ev(8, 'step/end'),
  ev(9, 'turn/end'),
  ev(10, 'turn/start'),
  ev(11, 'user/message'),
  ev(12, 'step/start'),
  ev(13, 'assistant/message'),
]

assert.equal(rollbackBoundary(events, 'turn').boundarySeq, 9)
assert.equal(rollbackBoundary(events, 'turn').cutIndex, 10)
assert.equal(rollbackBoundary(events, 'step').boundarySeq, 11)
assert.equal(rollbackBoundary(events, 'step').cutIndex, 12)
assert.equal(rollbackBoundary(events.filter((event) => event.seq <= 9), 'turn').boundarySeq, null)
assert.equal(rollbackBoundary([], 'turn').error, 'rollback-no-turn')
assert.equal(rollbackBoundary([ev(0, 'turn/start')], 'step').error, 'rollback-no-step')
assert.equal(rollbackBoundary([ev(0, 'turn/start')], 'turn').boundarySeq, null)

const withSubagents = [
  ev(0, 'turn/start'),
  ev(1, 'subagent/catalog', { data: { childId: 'child-a' } }),
  ev(2, 'step/start'),
  ev(3, 'subagent/catalog', { data: { childId: 'child-b' } }),
  ev(4, 'subagent/catalog', { data: { childId: 'child-c' } }),
]
assert.deepEqual([...directCutSubagents(withSubagents, 2)], ['child-b', 'child-c'])
assert.equal(directCutSubagents(withSubagents, 4).size, 1)

assert.equal(resultText({ isError: false, content: [{ type: 'text', text: 'one' }, { type: 'text', text: 'two' }] }), 'one\ntwo')
assert.equal(resultText({ isError: false, value: { ok: true } }), '{"ok":true}')
assert.ok(resultText({ isError: false, content: [{ type: 'text', text: 'x'.repeat(140000) }] }).includes('output clipped by run control'))
const customBash = {
  name: 'bash',
  definition: { output: { schema: { type: 'object', properties: {
    status: { type: 'string' }, timedOut: { type: 'boolean' }, timeoutMs: { type: 'number' },
    stdout: { type: 'object' }, stderr: { type: 'object' },
  } } } },
}
const synthetic = suspendedResult(customBash, 'tool-abc', { session: { header: { cwd: 'C:/work' } } })
assert.equal(synthetic.isError, false)
assert.equal(synthetic.value.status, 'completed')
assert.match(synthetic.value.stdout.text, /job_output/)
assert.match(synthetic.value.stdout.text, /tool-abc/)

const builtInBash = {
  name: 'bash',
  definition: { output: { schema: { oneOf: [
    { type: 'object', properties: {} },
    { type: 'object', properties: { kind: { const: 'promoted' }, cwd: {}, jobId: {}, timeoutMs: {}, output: {} } },
  ] } } },
}
const builtInSynthetic = suspendedResult(builtInBash, 'bash-abc', { session: { header: { cwd: 'C:/work' } } })
assert.equal(builtInSynthetic.isError, false)
assert.equal(builtInSynthetic.value.kind, 'promoted')
assert.equal(builtInSynthetic.value.cwd, 'C:/work')
assert.match(builtInSynthetic.value.output, /bash-abc/)

const generic = suspendedResult({ name: 'other', definition: { output: { schema: { type: 'object', properties: { answer: {} } } } } }, 'tool-xyz', {})
assert.equal(generic.isError, true)
assert.equal(generic.error.info.code, 'RUN_CONTROL_SUSPENDED')
assert.match(generic.content[0].text, /job_output/)

// A control action covers the addressed agent plus every live descendant.
const scopeRoot = { id: 'lead' }
const scopeChild = { id: 'child' }
const scopeCtx = {
  get(key) {
    if (key === 'subagents') return { listDescendants: async () => [
      { kind: 'child', id: 'child' }, { kind: 'child', id: 'cold-child' }, { kind: 'diagnostic', id: 'diagnostic' },
    ] }
    if (key === 'agents') return { get: (id) => (id === 'child' ? scopeChild : undefined) }
    return undefined
  },
}
assert.deepEqual((await controlScope(scopeCtx, scopeRoot)).map((member) => member.id), ['lead', 'child'])

// Terminate aborts active tool calls only; it must not kill background jobs.
let killRequested = false
const abortController = {
  signal: { aborted: false, reason: undefined },
  abort(reason) { this.signal.aborted = true; this.signal.reason = reason },
}
const terminateEntry = { controller: abortController, finishedPromise: Promise.resolve() }
const terminateCtx = {
  get(key) {
    if (key === 'jobs') return {
      list: () => [{ id: 'tool-keep-running', status: 'running', owner: 'lead' }],
      kill: () => { killRequested = true; return 'requested' },
    }
    return undefined
  },
}
const terminateCalls = new Map([['lead', new Map([['call-1', terminateEntry]])]])
const terminated = await terminate(terminateCtx, { id: 'lead' }, 'en', terminateCalls)
assert.equal(terminated.kind, 'success')
assert.equal(abortController.signal.aborted, true)
assert.equal(killRequested, false)
assert.match(terminated.text, /Background tasks are left running/)
const noCallTerminate = await terminate(terminateCtx, { id: 'lead' }, 'en', new Map())
assert.equal(noCallTerminate.kind, 'error')
assert.equal(killRequested, false)

// Load the browser artifact just far enough to inspect its locale dictionaries.
const clientSource = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')
let clientModule
const stubReact = {
  createElement() {}, useState() {}, useEffect() {}, useLayoutEffect() {}, useRef() {}, useId() {}, useCallback() {},
}
globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      clientModule = definition.factory(() => stubReact)
    },
  },
}
await import(`data:text/javascript;base64,${Buffer.from(clientSource).toString('base64')}`)
delete globalThis.window

const localeIds = ['zh', 'en', 'ja', 'es', 'fr', 'de', 'ru', 'pt']
assert.deepEqual(Object.keys(clientModule.locales), localeIds)
assert.deepEqual(clientModule.inject, ['slots', 'remote', 'remote.commands', 'locale', 'uiWorkspace'])
const baselineKeys = Object.keys(clientModule.locales.zh).sort()
for (const id of localeIds) {
  assert.deepEqual(Object.keys(clientModule.locales[id]).sort(), baselineKeys, `dictionary keys differ for ${id}`)
  for (const value of Object.values(clientModule.locales[id])) assert.ok(typeof value === 'string' && value.length > 0)
}
for (const id of localeIds) {
  const metadata = JSON.parse(fs.readFileSync(new URL(`../locale/${id}.json`, import.meta.url), 'utf8'))
  assert.ok(metadata.meta?.title?.length > 0, `missing meta.title for ${id}`)
  assert.ok(metadata.meta?.description?.length > 0, `missing meta.description for ${id}`)
}

console.log('run-control unit checks passed')
