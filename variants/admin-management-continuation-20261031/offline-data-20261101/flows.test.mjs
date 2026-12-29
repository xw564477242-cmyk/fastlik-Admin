import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import Module, { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { createFixtureReads } from './fixture-adapter.mjs'
import { deriveTrialBalance, units, validateGraph } from './validate.mjs'
const root = path.dirname(fileURLToPath(import.meta.url))
const source = path.resolve(root, '../followup-source/src')
const require = createRequire(path.resolve(root, '../followup-source/package.json'))
const ts = require('typescript'), React = require('react')
const { act, create } = require('react-test-renderer')
globalThis.IS_REACT_ACT_ENVIRONMENT = true
// A hard tripwire: neither these tests nor their in-memory adapters may send requests.
globalThis.fetch = () => { throw Error('NETWORK_FORBIDDEN_IN_OFFLINE_TEST') }
const data = JSON.parse(fs.readFileSync(path.join(root, 'data.json'), 'utf8'))
const tenantId = data.tenantId, accountId = data.expected.customerAccountId
const now = () => Date.parse('2026-11-01T01:00:00.000Z')
const session = { accessToken: 'offline-not-valid-in-any-service-00000001', expiresAt: '2099-01-01T00:00:00.000Z', user: { id: 'offline_admin', tenantId, environment: 'TEST', roles: ['tenant_admin'], permissions: ['admin:read'] } }
const noop = () => {}
// Compile the exact existing ApiError declaration; never substitute a look-alike class.
const apiFile = path.join(source, 'productionApi.ts')
const apiAst = ts.createSourceFile(apiFile, fs.readFileSync(apiFile, 'utf8'), ts.ScriptTarget.Latest, true)
const classText = apiAst.statements.find(n => ts.isClassDeclaration(n) && n.name?.text === 'ApiError').getText(apiAst)
const apiClass = new Module(apiFile)
apiClass._compile(ts.transpileModule(classText, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, apiFile)
const { ApiError } = apiClass.exports
const fail = status => new ApiError(status, '/offline-only', 'offline-flow-trace', 'not-for-display')
function modules(api) {
  const cache = new Map()
  const load = name => {
    const file = path.resolve(source, name)
    if (cache.has(file)) return cache.get(file).exports
    const mod = new Module(file); cache.set(file, mod)
    mod.require = key => {
      if (key.replace(/\.ts$/, '') === './productionApi') return { ApiError, productionApi: api, DEFAULT_API: '/api' }
      if (!key.startsWith('.')) return require(key)
      const target = path.resolve(path.dirname(file), key)
      return load(path.relative(source, path.extname(target) ? target : fs.existsSync(target + '.tsx') ? target + '.tsx' : target + '.ts'))
    }
    mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText, file)
    return mod.exports
  }
  return load
}
const text = tree => JSON.stringify(tree.toJSON())
const label = node => node.children.filter(x => typeof x === 'string').join('')
const buttons = (tree, value) => tree.root.findAllByType('button').filter(x => label(x) === value)
const click = async (tree, value, index = 0) => {
  const node = buttons(tree, value)[index]
  assert.ok(node, `Missing button ${value}`); assert.notEqual(node.props.disabled, true)
  await act(async () => node.props.onClick())
}
const mount = async (Component, props) => { let tree; await act(async () => { tree = create(React.createElement(Component, props)) }); return tree }
const unmount = async tree => { await act(async () => tree.unmount()) }
const props = { session, tenantId, now, invalidateSession: noop }
const historyLinks = tree => tree.root.findAllByType('button').filter(x => label(x).startsWith('查看 Operation '))
function readers() {
  const reads = createFixtureReads(data, fail)
  return { reads, api: { walletOperation: reads.operation, walletAccountHistory: (_base, ...args) => reads.history(...args), treasuryFundsInstruction: reads.receipt } }
}

test('S01 independent graph, double-entry totals and account balances; USD main and MYR minor stay separate', async () => {
  const result = validateGraph(data)
  assert.deepEqual([result.accounts, result.operations, result.journals, result.entries, result.positions], [4, 28, 27, 54, 2])
  const completed = data.operations.filter(x => x.type === 'DEPOSIT' && x.status === 'COMPLETED')
  assert.equal(completed.length, 26)
  assert.equal(completed.reduce((sum, x) => sum + units(x.amount), 0n), 277n * 10n ** 18n)
  assert.deepEqual(deriveTrialBalance(data).sort((a,b) => a.assetCode.localeCompare(b.assetCode)), [
    { assetCode: 'MYR', debit: '10', credit: '10', balanced: true },
    { assetCode: 'USD', debit: '277.00', credit: '277.00', balanced: true },
  ])
  const alteredExpected = structuredClone(data); alteredExpected.expected.trialBalance = [{ assetCode: 'USD', debit: '999', credit: '999', balanced: true }]
  assert.deepEqual(deriveTrialBalance(alteredExpected), deriveTrialBalance(data))
  assert.equal(data.auditLogRows.length + data.walletTransactionRows.length + data.cardRows.length, 0)
  const reads = createFixtureReads(data, fail)
  assert.deepEqual(await reads.ledger.trialBalance('', tenantId, 'TEST'), deriveTrialBalance(data))
})

test('S02 actual history component: 27 rows page 25+2, COMPLETED 26 page 25+1, FAILED 1 and EUR empty', async () => {
  const { reads, api } = readers(), load = modules(api)
  const tree = await mount(load('WalletAccountHistoryWorkspace.tsx').WalletAccountHistoryWorkspace, { ...props, linkedAccountId: accountId, client: { list: reads.history } })
  assert.equal(historyLinks(tree).length, 25); assert.ok(text(tree).includes('27'))
  await click(tree, '下一页'); assert.equal(historyLinks(tree).length, 2); assert.equal(reads.calls.at(-1).query.offset, 25)
  await act(async () => tree.root.findAllByType('select')[0].props.onChange({ target: { value: 'COMPLETED' } }))
  assert.equal(historyLinks(tree).length, 25); assert.equal(reads.calls.at(-1).query.offset, 0)
  await click(tree, '下一页'); assert.equal(historyLinks(tree).length, 1)
  assert.equal(buttons(tree, '下一页')[0].props.disabled, true)
  await act(async () => tree.root.findAllByType('select')[0].props.onChange({ target: { value: 'FAILED' } }))
  assert.equal(historyLinks(tree).length, 1); assert.ok(text(tree).includes('FAILED'))
  await act(async () => tree.root.findByProps({ placeholder: 'USDT' }).props.onChange({ target: { value: 'EUR' } }))
  assert.equal(historyLinks(tree).length, 0); assert.ok(text(tree).includes('没有 Wallet Operation'))
  assert.equal(buttons(tree, '下一页')[0].props.disabled, true)
  await unmount(tree)
})

test('S03 page-two Operation -> exact Journal summary -> fresh back retains filter and offset', async () => {
  const { reads, api } = readers(), load = modules(api)
  const tree = await mount(load('WalletAccountHistoryWorkspace.tsx').WalletAccountHistoryWorkspace, { ...props, linkedAccountId: accountId, client: { list: reads.history } })
  await act(async () => tree.root.findAllByType('select')[0].props.onChange({ target: { value: 'COMPLETED' } }))
  await click(tree, '下一页')
  assert.equal(historyLinks(tree).length, 1)
  await act(async () => historyLinks(tree)[0].props.onClick())
  const selected = reads.calls.filter(x => x.kind === 'operation').at(-1).operationId
  const operation = data.operations.find(x => x.id === selected)
  assert.ok(text(tree).includes(operation.journalIds[0])); assert.ok(text(tree).includes(operation.amount))
  assert.ok(!text(tree).includes(operation.idempotencyKey))
  const before = reads.calls.filter(x => x.kind === 'history').length
  await click(tree, '返回账户历史并重新读取')
  assert.equal(reads.calls.filter(x => x.kind === 'history').length, before + 1)
  assert.equal(reads.calls.at(-1).query.status, 'COMPLETED'); assert.equal(reads.calls.at(-1).query.offset, 25)
  assert.equal(historyLinks(tree).length, 1)
  await unmount(tree)
})

test('S04 actual Ledger displays 27 Journals/2 entries, links only CUSTOMER, returns through fresh reads', async () => {
  const { reads, api } = readers(), load = modules(api)
  const tree = await mount(load('LedgerWorkspace.tsx').LedgerWorkspace, { ...props, client: reads.ledger })
  assert.equal(buttons(tree, '查看分录').length, 27)
  await click(tree, '查看分录', 0) // MYR Treasury: both system accounts, no customer history link.
  assert.equal(buttons(tree, '查看该分录账户历史').length, 0)
  assert.ok(text(tree).includes('现有客户历史合同不适用'))
  await click(tree, '查看分录', 1) // USD deposit has one CUSTOMER and one TREASURY.
  assert.equal(buttons(tree, '查看该分录账户历史').length, 1)
  const detail = tree.root.findByProps({ 'aria-label': 'Journal 分录详情' })
  assert.equal(detail.findAllByType('tbody')[0].findAllByType('tr').length, 2)
  await click(tree, '查看该分录账户历史'); assert.equal(historyLinks(tree).length, 25)
  const before = reads.calls.filter(x => x.kind === 'journals').length
  await click(tree, '返回账本并重新读取原 Journal')
  assert.equal(reads.calls.filter(x => x.kind === 'journals').length, before + 1)
  assert.equal(buttons(tree, '查看分录').length, 27)
  await unmount(tree)
})

async function lookup(tree, id) {
  await act(async () => tree.root.findByProps({ placeholder: '真实 Treasury operationId' }).props.onChange({ target: { value: id } }))
  await act(async () => tree.root.findByType('form').props.onSubmit({ preventDefault: noop }))
}
test('S05 exact Treasury operation receipt, integer minor 10, Journal ID cannot substitute, unknown is not empty success', async () => {
  const { reads, api } = readers(), load = modules(api)
  const tree = await mount(load('TreasuryJournalReceiptPanel.tsx').TreasuryJournalReceiptPanel, { ...props, runtimeEnvironment: 'TEST', reader: reads.receipt })
  await lookup(tree, data.expected.receiptOperationId)
  assert.ok(text(tree).includes('Funds Instruction Receipt')); assert.ok(text(tree).includes(data.expected.receiptJournalId))
  assert.ok(text(tree).includes('MYR')); assert.ok(text(tree).includes('10'))
  assert.equal(reads.calls.at(-1).operationId, data.expected.receiptOperationId)
  await lookup(tree, data.expected.receiptJournalId)
  assert.ok(text(tree).includes('不存在该 Treasury operation')); assert.ok(!text(tree).includes('Funds Instruction Receipt'))
  await lookup(tree, 'fl_s3_20261101_operation_unknown')
  assert.ok(text(tree).includes('不存在该 Treasury operation')); assert.ok(!text(tree).includes('Funds Instruction Receipt'))
  await unmount(tree)
})

test('S06 graph refuses nested foreign tenant/environment, missing parents, duplicate IDs and altered balances', () => {
  const cases = [
    d => { d.journals[0].entries[0].tenantId = 'other_tenant' },
    d => { d.operations[0].environment = 'SANDBOX' },
    d => { d.accounts[0].customerId = 'unknown_customer' },
    d => { d.journals[1].entries[0].walletAccountId = 'unknown_account' },
    d => { d.operations[1].journalIds = ['unknown_journal'] },
    d => { d.journals[0].referenceId = 'unknown_operation' },
    d => { d.accounts[0].postedBalance = '278.00' },
    d => { d.journals[0].entries[0].amount = '11' },
    d => { d.journals[1].entries[0].id = d.journals[0].entries[0].id },
    d => { d.receipts[0].operationId = d.operations[1].id },
  ]
  for (const change of cases) { const altered = structuredClone(data); change(altered); assert.throws(() => createFixtureReads(altered, fail)) }
})

test('S07 new dataset detail classifies actual ApiError 403/404/503/0 and refuses malformed scoped response', async () => {
  for (const status of [403, 404, 503, 0]) {
    const load = modules({ walletOperation: async () => { throw fail(status) } })
    const tree = await mount(load('AccountOperationReadPanel.tsx').AccountOperationReadPanel, { ...props, accountId, operationId: data.operations[1].id, scope: 'offline-error', onBack: noop })
    assert.ok(text(tree).includes(status === 403 || status === 404 ? '对象不可访问或不存在' : status === 503 ? '服务暂不可用' : '网络连接或请求超时'))
    assert.ok(!text(tree).includes('not-for-display')); assert.ok(!text(tree).includes('277.00'))
    await unmount(tree)
  }
  const { reads } = readers()
  const wrong = await reads.operation('', '', tenantId, data.operations[1].id, 'TEST')
  const altered = structuredClone(wrong); altered.operation.tenantId = 'other_tenant'
  const load = modules({ walletOperation: async () => altered })
  const tree = await mount(load('AccountOperationReadPanel.tsx').AccountOperationReadPanel, { ...props, accountId, operationId: altered.operation.id, scope: 'offline-foreign', onBack: noop })
  assert.ok(text(tree).includes('响应合同或账户关联不符'))
  await unmount(tree)
})

test('S08 fixture reader denies foreign scope/system history; receipt contract rejects unequal entries; expired session calls zero', async () => {
  const { reads, api } = readers(), load = modules(api)
  await assert.rejects(reads.history('', 'other_tenant', accountId, 'TEST', { limit: 25, offset: 0 }), e => e instanceof ApiError && e.status === 404)
  await assert.rejects(reads.history('', tenantId, data.expected.systemAccountIds[0], 'TEST', { limit: 25, offset: 0 }), e => e instanceof ApiError && e.status === 404)
  await assert.rejects(reads.operation('', '', tenantId, data.operations[0].id, 'SANDBOX'), e => e instanceof ApiError && e.status === 404)
  const { parseTreasuryFundsInstructionReceipt } = load('treasuryFundsInstructionContract.ts')
  const wrong = structuredClone(data.receipts[0]); wrong.journal.entries[1].amountMinor = '11'
  assert.throws(() => parseTreasuryFundsInstructionReceipt(JSON.stringify(wrong), data.expected.receiptOperationId))
  const before = reads.calls.length
  const tree = await mount(load('WalletAccountHistoryWorkspace.tsx').WalletAccountHistoryWorkspace, { ...props, session: { ...session, expiresAt: '2000-01-01T00:00:00.000Z' }, linkedAccountId: accountId, client: { list: reads.history } })
  assert.ok(text(tree).includes('Account History Gate Closed')); assert.equal(reads.calls.length, before)
  await unmount(tree)
})
