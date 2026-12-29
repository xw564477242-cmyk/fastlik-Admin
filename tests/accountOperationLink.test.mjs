import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Module, { createRequire } from 'node:module'
import ts from 'typescript'
import React, { createElement } from 'react'
import { act, create } from 'react-test-renderer'
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const require = createRequire(import.meta.url)
const src = fileURLToPath(new URL('../src/', import.meta.url))
class ApiError extends Error { constructor(status, traceId = 'unit-safe-trace') { super('not-for-display'); this.status = status; this.traceId = traceId } }
const tenantId = 'unit_tenant', accountId = 'unit_account', operationId = 'unit_operation'
const now = () => Date.parse('2026-10-31T00:00:00Z')
const session = { accessToken: 'mock-unusable-token', expiresAt: '2099-01-01T00:00:00Z', user: { id: 'unit_admin', tenantId, environment: 'TEST', roles: [], permissions: ['admin:read'] } }
const operation = { id: operationId, tenantId, environment: 'TEST', type: 'DEPOSIT', status: 'COMPLETED', idempotencyKey: 'unit-hidden-key', assetCode: 'USD', amount: '9007199254740993.0100', sourceAccountId: null, destinationAccountId: accountId, externalReference: null, journalIds: ['unit_journal'], failureReason: null, createdAt: '2026-10-01T00:00:00.000Z', completedAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-10-01T00:00:00.000Z' }
function detail(patch = {}) {
  const op = { ...operation, ...patch }
  const ids = [...new Set([op.sourceAccountId, op.destinationAccountId].filter(Boolean))]
  return { operation: op, accounts: ids.map(id => ({ id, accountCode: 'CUSTOMER', assetCode: 'USD', postedBalance: '0', pendingBalance: '0' })), journals: [{ id: 'unit_journal', status: 'POSTED', referenceType: 'UNIT_REFERENCE', entries: [{ side: 'DEBIT', assetCode: 'USD', amount: '1', walletAccountId: accountId }, { side: 'CREDIT', assetCode: 'USD', amount: '1', walletAccountId: 'unit_other_account' }] }], treasury: null, unknownPrivate: 'unit-hidden-field' }
}
function modules(api) {
  const cache = new Map()
  const load = name => {
    const file = path.resolve(src, name)
    if (cache.has(file)) return cache.get(file).exports
    const mod = new Module(file); cache.set(file, mod)
    mod.require = key => {
      if (key.replace(/\.ts$/, '') === './productionApi') return { ApiError, productionApi: api, DEFAULT_API: '/api' }
      if (!key.startsWith('.')) return require(key)
      const target = path.resolve(path.dirname(file), key)
      return load(path.relative(src, path.extname(target) ? target : existsSync(target + '.tsx') ? target + '.tsx' : target + '.ts'))
    }
    mod._compile(ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText, file)
    return mod.exports
  }
  return load
}
const text = tree => JSON.stringify(tree.toJSON())
const button = (tree, label) => tree.root.findAllByType('button').find(node => node.children.join('') === label)
const defer = () => { let resolve; const promise = new Promise(done => { resolve = done }); return { promise, resolve } }

test('account history opens exact Operation, keeps decimal/projection and returns through fresh filtered list GET', async () => {
  const lists = [], reads = []
  const api = { walletOperation: async (...args) => { reads.push(args); return detail() } }
  const load = modules(api)
  const { WalletAccountHistoryWorkspace } = load('WalletAccountHistoryWorkspace.tsx')
  const client = { list: async (_token, tenant, account, env, query) => {
    lists.push({ tenant, account, env, query })
    return JSON.stringify({ items: [operation], pagination: { total: 1, limit: query.limit, offset: query.offset, hasMore: false } })
  } }
  let tree
  await act(async () => { tree = create(createElement(WalletAccountHistoryWorkspace, { session, tenantId, linkedAccountId: accountId, client, now, invalidateSession() {} })) })
  const status = tree.root.findAllByType('select')[0]
  await act(async () => status.props.onChange({ target: { value: 'COMPLETED' } }))
  await act(async () => button(tree, '查看 Operation ' + operationId).props.onClick())
  assert.equal(reads.length, 1)
  assert.deepEqual(reads[0].slice(2, 5), [tenantId, operationId, 'TEST'])
  assert.ok(reads[0][5] instanceof AbortSignal)
  assert.ok(text(tree).includes(operation.amount))
  assert.ok(!text(tree).includes('unit-hidden-key'))
  assert.ok(!text(tree).includes('unit-hidden-field'))
  assert.ok(text(tree).includes('unit_journal'))
  const beforeReturn = lists.length
  await act(async () => button(tree, '返回账户历史并重新读取').props.onClick())
  assert.equal(lists.length, beforeReturn + 1)
  assert.equal(lists.at(-1).query.status, 'COMPLETED')
  assert.equal(tree.root.findAllByType('select')[0].props.value, 'COMPLETED')
  assert.ok(text(tree).includes('当前已验证记录的 walletAccountId'))
  await act(async () => tree.unmount())
})

test('detail refuses mismatched operation, tenant, environment or source-account relationship', async () => {
  for (const patch of [{ id: 'unit_other' }, { tenantId: 'unit_other' }, { environment: 'SANDBOX' }, { destinationAccountId: 'unit_foreign_account' }]) {
    const load = modules({ walletOperation: async () => detail(patch) })
    const { AccountOperationReadPanel } = load('AccountOperationReadPanel.tsx')
    let tree
    await act(async () => { tree = create(createElement(AccountOperationReadPanel, { session, tenantId, accountId, operationId, scope: 'unit-scope', now, invalidateSession() {}, onBack() {} })) })
    assert.ok(text(tree).includes('Operation 响应合同或账户关联不符'))
    assert.ok(!text(tree).includes(operation.amount))
    assert.ok(button(tree, '返回账户历史并重新读取'))
    await act(async () => tree.unmount())
  }
})

test('changing scope aborts and discards late old Operation response; unmount aborts new request', async () => {
  const pending = [defer(), defer()], signals = []
  const load = modules({ walletOperation: (...args) => { signals.push(args[5]); return pending[signals.length - 1].promise } })
  const { AccountOperationReadPanel } = load('AccountOperationReadPanel.tsx')
  const props = { session, tenantId, accountId, operationId, scope: 'scope-one', now, invalidateSession() {}, onBack() {} }
  let tree
  await act(async () => { tree = create(createElement(AccountOperationReadPanel, props)) })
  await act(async () => tree.update(createElement(AccountOperationReadPanel, { ...props, operationId: 'unit_new_operation', scope: 'scope-two' })))
  assert.equal(signals[0].aborted, true)
  await act(async () => pending[0].resolve(detail()))
  assert.ok(!text(tree).includes(operation.amount))
  await act(async () => tree.unmount())
  assert.equal(signals[1].aborted, true)
  await act(async () => pending[1].resolve(detail({ id: 'unit_new_operation' })))
})

test('unchanged session that expires hides verified detail and blocks another request', async () => {
  let time = now(), calls = 0
  const clock = () => time
  const fixed = { ...session, expiresAt: new Date(time + 1000).toISOString() }
  const load = modules({ walletOperation: async () => { calls++; return detail() } })
  const { AccountOperationReadPanel } = load('AccountOperationReadPanel.tsx')
  const props = { session: fixed, tenantId, accountId, operationId, scope: 'scope-one', now: clock, invalidateSession() {}, onBack() {} }
  let tree
  await act(async () => { tree = create(createElement(AccountOperationReadPanel, props)) })
  assert.ok(text(tree).includes(operation.amount))
  time += 1001
  await act(async () => tree.update(createElement(AccountOperationReadPanel, { ...props })))
  assert.ok(!text(tree).includes(operation.amount))
  assert.ok(text(tree).includes('当前会话不可读取'))
  assert.equal(calls, 1)
  await act(async () => tree.unmount())
})

test('unauthorized detail invalidates only requesting session and does not echo raw error', async () => {
  const invalidated = []
  const load = modules({ walletOperation: async () => { throw new ApiError(401) } })
  const { AccountOperationReadPanel } = load('AccountOperationReadPanel.tsx')
  let tree
  await act(async () => { tree = create(createElement(AccountOperationReadPanel, { session, tenantId, accountId, operationId, scope: 'scope-one', now, invalidateSession: token => invalidated.push(token), onBack() {} })) })
  assert.deepEqual(invalidated, [session.accessToken])
  assert.ok(!text(tree).includes('not-for-display'))
  assert.ok(!text(tree).includes(operation.amount))
  await act(async () => tree.unmount())
})

test('history row without requested account relationship cannot start detail request', async () => {
  let reads = 0
  const load = modules({ walletOperation: async () => { reads++; return detail() } })
  const { WalletAccountHistoryWorkspace } = load('WalletAccountHistoryWorkspace.tsx')
  const client = { list: async (_token, _tenant, _account, _env, query) => JSON.stringify({ items: [{ ...operation, destinationAccountId: 'unit_foreign_account' }], pagination: { total: 1, limit: query.limit, offset: 0, hasMore: false } }) }
  let tree
  await act(async () => { tree = create(createElement(WalletAccountHistoryWorkspace, { session, tenantId, linkedAccountId: accountId, client, now, invalidateSession() {} })) })
  const link = button(tree, '查看 Operation ' + operationId)
  assert.equal(link.props.disabled, true)
  await act(async () => link.props.onClick())
  assert.equal(reads, 0)
  await act(async () => tree.unmount())
})

test('failure categories distinguish 503/network/contracts, unify forbidden/not-found, and erase prior detail', async () => {
  const cases = [
    { error: new ApiError(503), expected: 'Operation 服务暂不可用', trace: true },
    { error: new ApiError(0), expected: 'Operation 网络连接或请求超时', trace: true },
    { error: new ApiError(403), expected: '对象不可访问或不存在', trace: false },
    { error: new ApiError(404), expected: '对象不可访问或不存在', trace: false },
    { error: new ApiError(503, 'unverified/path?secret=value'), expected: 'Operation 服务暂不可用', trace: false },
    { error: new ApiError(503, null), expected: 'Operation 服务暂不可用', trace: false },
    { response: detail({ destinationAccountId: 'unit_other_account' }), expected: 'Operation 响应合同或账户关联不符', trace: false },
  ]
  for (const item of cases) {
    let calls = 0
    const load = modules({ walletOperation: async () => { if (++calls === 1) return detail(); if (item.error) throw item.error; return item.response } })
    const { AccountOperationReadPanel } = load('AccountOperationReadPanel.tsx')
    const props = { session, tenantId, accountId, operationId, scope: 'scope-one', now, invalidateSession() {}, onBack() {} }
    let tree
    await act(async () => { tree = create(createElement(AccountOperationReadPanel, props)) })
    assert.ok(text(tree).includes(operation.amount))
    await act(async () => tree.update(createElement(AccountOperationReadPanel, { ...props, scope: 'scope-two' })))
    assert.ok(text(tree).includes(item.expected))
    assert.ok(!text(tree).includes(operation.amount))
    assert.ok(!text(tree).includes('not-for-display'))
    assert.ok(!text(tree).includes('unverified/path'))
    assert.equal(text(tree).includes('unit-safe-trace'), item.trace)
    await act(async () => tree.unmount())
  }
})
