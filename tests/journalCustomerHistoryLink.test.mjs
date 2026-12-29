import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Module, { createRequire } from 'node:module'
import ts from 'typescript'
import React, { createElement } from 'react'
import { act, create } from 'react-test-renderer'
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const require = createRequire(import.meta.url), src = fileURLToPath(new URL('../src/', import.meta.url))
const tenantId = 'unit_tenant', accountId = 'unit_account'
const session = { accessToken: 'mock-unusable-token', expiresAt: '2099-01-01T00:00:00Z', user: { id: 'unit_admin', tenantId, environment: 'TEST' } }
const now = () => Date.parse('2026-10-31T00:00:00Z')
const journal = { id: 'unit_journal', referenceType: 'UNIT_REFERENCE', referenceId: null, description: 'unit journal', status: 'POSTED', postedAt: '2026-10-31T00:00:00Z', entries: [{ id: 'unit_entry', journalId: 'unit_journal', walletAccountId: accountId, side: 'DEBIT', amount: '1.00', assetCode: 'USD', memo: null }] }
const account = { id: accountId, accountCode: 'SYS:misleading-prefix', name: 'unit account', customerId: 'unit_customer', assetCode: 'USD', purpose: 'CUSTOMER', status: 'ACTIVE', postedBalance: '0', pendingBalance: '0' }
function loadWorkspace(onHistory) {
  const cache = new Map()
  const load = name => {
    const file = path.resolve(src, name)
    if (cache.has(file)) return cache.get(file).exports
    const mod = new Module(file); cache.set(file, mod)
    mod.require = key => {
      if (key === './productionApi') return { ApiError: class extends Error {}, DEFAULT_API: '/api', productionApi: {} }
      if (key === './WalletAccountHistoryWorkspace') return { WalletAccountHistoryWorkspace: props => { onHistory(props.linkedAccountId); return createElement('div', { 'data-test-history': props.linkedAccountId }) } }
      if (!key.startsWith('.')) return require(key)
      const target = path.resolve(path.dirname(file), key)
      return load(path.relative(src, path.extname(target) ? target : existsSync(target + '.tsx') ? target + '.tsx' : target + '.ts'))
    }
    mod._compile(ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText, file)
    return mod.exports
  }
  return load('LedgerWorkspace.tsx').LedgerWorkspace
}
const text = tree => JSON.stringify(tree.toJSON())
const button = (tree, label) => tree.root.findAllByType('button').find(node => node.children.filter(child => typeof child === 'string').join('') === label)
const panel = tree => tree.root.find(node => typeof node.type === 'function' && node.type.name === 'JournalsPanel')
const props = (accounts, history) => ({ session, tenantId, now, invalidateSession() {}, client: { accounts, journals: async () => [journal], trialBalance: async () => [] }, history })

test('only exact current-scope CUSTOMER record enables customer history, regardless of accountCode prefix', async () => {
  const history = [], Ledger = loadWorkspace(id => history.push(id))
  let tree
  await act(async () => { tree = create(createElement(Ledger, props(async () => [account]))) })
  await act(async () => button(tree, '查看分录').props.onClick())
  await act(async () => button(tree, '查看该分录账户历史').props.onClick())
  assert.deepEqual(history, [accountId])
  await act(async () => tree.unmount())
})

test('system, missing, unknown, duplicate and failed account evidence never open customer history even via handler', async () => {
  const cases = [
    { accounts: async () => [{ ...account, purpose: 'TREASURY', accountCode: 'CUSTOMER:misleading' }], label: '现有客户历史合同不适用' },
    { accounts: async () => [], label: '账户类型未核' },
    { accounts: async () => [{ ...account, purpose: 'UNKNOWN' }], label: '账户类型未核' },
    { accounts: async () => [account, account], label: '账户类型未核' },
    { accounts: async () => { throw new Error('unit account request failed') }, label: '账户类型未核' },
  ]
  for (const item of cases) {
    const history = [], Ledger = loadWorkspace(id => history.push(id))
    let tree
    await act(async () => { tree = create(createElement(Ledger, props(item.accounts))) })
    await act(async () => button(tree, '查看分录').props.onClick())
    assert.ok(text(tree).includes(item.label))
    assert.equal(button(tree, '查看该分录账户历史'), undefined)
    await act(async () => panel(tree).props.onAccount(accountId))
    assert.deepEqual(history, [])
    await act(async () => tree.unmount())
  }
})

test('captured old link handler cannot use customer evidence after account refresh changes purpose', async () => {
  let customer = true
  const history = [], Ledger = loadWorkspace(id => history.push(id))
  let tree
  await act(async () => { tree = create(createElement(Ledger, props(async () => [{ ...account, purpose: customer ? 'CUSTOMER' : 'TREASURY' }]))) })
  await act(async () => button(tree, '查看分录').props.onClick())
  const oldHandler = panel(tree).props.onAccount
  customer = false
  await act(async () => button(tree, '刷新账务数据').props.onClick())
  await act(async () => oldHandler(accountId))
  assert.deepEqual(history, [])
  assert.ok(text(tree).includes('现有客户历史合同不适用'))
  await act(async () => tree.unmount())
})
