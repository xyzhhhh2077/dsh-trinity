import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as routes from '../routes.js'
import { preferences } from '../preferences.js'

const roles = ['lead', 'plan', 'exec', 'review', 'backup']

test('solo selects one explicit role and treats everything after -- as task text', () => {
  const task = '--exec-helper=not/a-pin\n只执行本岗位'
  for (const role of roles) {
    assert.deepEqual(routes.parse(`solo --${role}=p/org/m --${role}-effort=high -- ${task}`), {
      action: 'solo', solo: role, pins: { [role]: 'p/org/m' }, efforts: { [role]: 'high' }, task
    })
  }
  assert.deepEqual(routes.parse('solo --exec=p/model -- 工作').efforts, {})
  for (const args of [
    '任务', '--exec=p/model 任务', '--exec=p/model --', '--exec-effort=high -- 任务',
    '--exec=p/a --plan=p/b -- 任务', '--exec=p/a --exec=p/a -- 任务',
    '--exec=p/a --plan-effort=high -- 任务', '--exec=p/a --exec-helper=p/b -- 任务'
  ]) assert.throws(() => routes.parse(`solo ${args}`), Error, args)
})

test('solo requires only its own unique authorized route and never falls back', () => {
  const model = { provider: 'p', model: 'org/m' }
  for (const role of roles) {
    const selection = routes.resolveSolo([{ ...model, extra: 'ignored' }], { [role]: 'p/org/m' })
    assert.equal(selection.ready, true)
    assert.deepEqual(selection.team, { [role]: model })
    assert.match(selection.text, /p\/org\/m/)
  }
  for (const [allowed, pins] of [
    [[model], { exec: 'other/org/m' }], [[model, model], { exec: 'p/org/m' }],
    [[model], {}], [[model], { unknown: 'p/org/m' }], [[model], { exec: 'p/org/m', review: 'p/org/m' }]
  ]) {
    const selection = routes.resolveSolo(allowed, pins)
    assert.equal(selection.ready, false)
    assert.deepEqual(selection.team, {})
  }
})

test('run and check keep optional helpers and their efforts separate from primary roles', () => {
  const flags = '--exec=p/main --exec-effort=high --exec-helper-effort=low --exec-helper=p/org/m ' +
    '--plan-helper=p/a --lead-helper=p/b --review-helper=p/c --backup-helper=p/d --backup=p/fallback'
  for (const request of [routes.parse(`check ${flags}`), routes.parse(`run ${flags} -- 任务`)]) {
    assert.deepEqual(request.pins, { exec: 'p/main', backup: 'p/fallback' })
    assert.deepEqual(request.efforts, { exec: 'high' })
    assert.deepEqual(request.helpers, {
      lead: { route: 'p/b' }, plan: { route: 'p/a' }, exec: { route: 'p/org/m', effort: 'low' },
      review: { route: 'p/c' }, backup: { route: 'p/d' }
    })
  }
  assert.deepEqual(routes.parse('run --plan-effort=high -- 工作'), {
    action: 'run', task: '工作', pins: {}, efforts: { plan: 'high' }
  })
  for (const args of [
    '--exec-helper-effort=low', '--exec-helper=missing', '--exec-helper=p/', '--unknown-helper=p/m',
    '--exec-helper=p/a --exec-helper=p/b', '--plan-helper=p/m --exec-helper-effort=low',
    '--plan-helper=p/m --plan-helper-effort=low --plan-helper-effort=high',
    '--exec-helper=p/a --exec-helper-effort=bad/id', '--backup-helper=p/b'
  ]) {
    assert.throws(() => routes.parse(`check ${args}`), Error, args)
    assert.throws(() => routes.parse(`run ${args} -- 任务`), Error, args)
  }
})

test('helpers resolve only unique authorized routes, independently checking their own effort', async () => {
  const model = { provider: 'p', model: 'org/m' }
  const allowed = [{ ...model, extra: 'ignored' }]
  const helpers = { exec: { route: 'p/org/m', effort: 'low' } }
  assert.deepEqual(routes.resolveHelpers(allowed), {})
  const team = routes.resolveHelpers(allowed, helpers)
  assert.deepEqual(team, { exec: model })
  assert.throws(() => routes.resolveHelpers([], helpers), /授权/)
  assert.throws(() => routes.resolveHelpers([...allowed, model], helpers), /唯一|多个/)
  assert.throws(() => routes.resolveHelpers(allowed, { typo: helpers.exec }))
  const groups = [{ id: 'p', models: [{ id: 'org/m', reasoning: { efforts: [{ id: 'low' }] } }] }]
  const ctx = { modelController: { catalog: async () => ({ groups }) } }
  await routes.verifyEfforts(ctx, team, { exec: 'low' })
  await assert.rejects(routes.verifyEfforts(ctx, team, { exec: 'high' }), /unsupported effort/)
})

test('usage documents the single role, optional helper and scoped stage controls', () => {
  for (const example of ['/trinity solo --exec=', '--exec-helper=', '--exec-helper-effort=',
    '/trinity pause runId stepUid', '/trinity retry runId stepUid', '/trinity replay runId stepUid']) {
    assert.ok(routes.usage.includes(example), example)
  }
})

const legacy = { pins: { lead: '', plan: 'p/a', exec: 'p/b', review: '', backup: '' }, efforts: { review: 'low' } }

function store() {
  const disk = { global: structuredClone(legacy) }
  const kv = { open: async () => ({
    loadAll: async () => structuredClone(disk),
    setGlobal: async value => { disk.global = structuredClone(value) },
    close: async () => {}
  }) }
  return { disk, open: () => preferences({ storage: { backend: { get: () => ({ kv }) } } }) }
}

test('preferences keep only helper routes and efforts, including a disabled backup draft', async () => {
  const { disk, open } = store()
  const choices = open()
  assert.deepEqual(await choices.read(), { preferences: legacy, preferenceError: false })
  const helpers = { exec: { route: 'p/org/m', effort: 'low' }, backup: { route: 'q/b' } }
  await choices.write({ ...legacy, task: 'private', helpers: {
    ...helpers, exec: { ...helpers.exec, task: 'private', token: 'private' }, unknown: { route: 'p/c' }
  } })
  assert.deepEqual(disk.global, { ...legacy, helpers })
  assert.deepEqual((await open().read()).preferences, { ...legacy, helpers })
  await choices.write({ ...legacy, helpers: {} })
  assert.deepEqual((await open().read()).preferences, legacy)
  await choices.write({ ...legacy, helpers })
  await choices.write(null)
  assert.equal((await open().read()).preferences, null)
})

test('malformed helper drafts do not replace stored preferences', async () => {
  const { disk, open } = store()
  const choices = open()
  for (const helper of [
    { effort: 'high' }, { route: '' }, { route: 'p/' }, { route: 'p/a b' }, { route: 'p/' + 'a'.repeat(511) },
    { route: { task: 'private' } }, { route: 'p/a', effort: { task: 'private' } },
    { route: 'p/a', effort: 'not valid' }, { route: 'p/a', effort: 'a'.repeat(65) }
  ]) {
    await assert.rejects(async () => choices.write({ ...legacy, helpers: { plan: helper } }), /invalid/)
  }
  assert.deepEqual(disk.global, legacy)
})
