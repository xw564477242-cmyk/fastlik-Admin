// Deterministic offline contract fixtures, not DEV seed SQL or financial execution.
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root = path.dirname(fileURLToPath(import.meta.url))
const prefix = 'fl_s3_20261101', tenantId = 'b9_tenant_A_20261016', environment = 'TEST'
const customerId = 'b10_customer_A_20261017'
const id = suffix => `${prefix}_${suffix}`
const stamp = index => new Date(Date.UTC(2026, 10, 1, 0, 0, index)).toISOString()
const decimal = cents => `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`
const accounts = [
  { id: id('customer_usd'), accountCode: `${prefix}:CUSTOMER:USD`, name: 'Offline customer USD', customerId, assetCode: 'USD', accountClass: 'LIABILITY', purpose: 'CUSTOMER', status: 'ACTIVE', postedBalance: '277.00', pendingBalance: '0' },
  { id: id('treasury_usd'), accountCode: 'SYS:TREASURY:USD', name: 'Offline USD treasury', customerId: null, assetCode: 'USD', accountClass: 'ASSET', purpose: 'TREASURY', status: 'ACTIVE', postedBalance: '277.00', pendingBalance: '0' },
  { id: id('treasury_myr'), accountCode: 'SYS:TREASURY:MYR', name: 'Offline MYR treasury minor', customerId: null, assetCode: 'MYR', accountClass: 'ASSET', purpose: 'TREASURY', status: 'ACTIVE', postedBalance: '10', pendingBalance: '0' },
  { id: id('clearing_myr'), accountCode: 'SYS:TREASURY_CLEARING:MYR', name: 'Offline MYR clearing minor', customerId: null, assetCode: 'MYR', accountClass: 'LIABILITY', purpose: 'SETTLEMENT', status: 'ACTIVE', postedBalance: '10', pendingBalance: '0' },
].map(account => ({ ...account, tenantId, environment, allowNegative: false }))
const operations = [], journals = []
function operation(index, patch = {}) {
  return { id: id(`operation_${String(index).padStart(3, '0')}`), tenantId, environment, type: 'DEPOSIT', status: 'COMPLETED', idempotencyKey: id(`offline_operation_${index}`), assetCode: 'USD', amount: '10.25', sourceAccountId: null, destinationAccountId: accounts[0].id, externalReference: null, journalIds: [], failureReason: null, createdAt: stamp(index), completedAt: stamp(index), updatedAt: stamp(index), ...patch }
}
function journal(index, op, debit, credit, amount, assetCode, referenceType) {
  const journalId = id(`journal_${String(index).padStart(3, '0')}`)
  return { id: journalId, tenantId, environment, idempotencyKey: id(`offline_journal_${index}`), referenceType, referenceId: op.id, description: `OFFLINE ONLY ${referenceType} ${index}`, status: 'POSTED', postedAt: stamp(index), createdAt: stamp(index), entries: [
    { id: id(`entry_${index}_debit`), journalId, tenantId, environment, walletAccountId: debit, side: 'DEBIT', amount, assetCode, memo: 'Offline contract debit', createdAt: stamp(index) },
    { id: id(`entry_${index}_credit`), journalId, tenantId, environment, walletAccountId: credit, side: 'CREDIT', amount, assetCode, memo: 'Offline contract credit', createdAt: stamp(index) },
  ] }
}
let totalCents = 0n
for (let index = 1; index <= 26; index++) {
  const cents = index === 26 ? 2075n : 1025n
  totalCents += cents
  const op = operation(index, { amount: decimal(cents) })
  const entry = journal(index, op, accounts[1].id, accounts[0].id, op.amount, 'USD', 'WALLET_DEPOSIT')
  op.journalIds = [entry.id]; operations.push(op); journals.push(entry)
}
operations.push(operation(27, { status: 'FAILED', amount: '1.00', completedAt: null, failureReason: 'OFFLINE_DECLINED_NO_POSTING' }))
const treasuryOperation = operation(28, { type: 'TREASURY_RESERVE', assetCode: 'MYR', amount: '10', sourceAccountId: accounts[3].id, destinationAccountId: accounts[2].id, externalReference: id('instruction_myr') })
const treasuryJournal = journal(28, treasuryOperation, accounts[2].id, accounts[3].id, '10', 'MYR', 'TREASURY_FUNDS_INSTRUCTION')
treasuryOperation.journalIds = [treasuryJournal.id]; operations.push(treasuryOperation); journals.push(treasuryJournal)
operations.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
journals.sort((a, b) => b.postedAt.localeCompare(a.postedAt) || b.id.localeCompare(a.id))
const receipt = { instructionId: treasuryOperation.externalReference, operationId: treasuryOperation.id, status: 'COMPLETED', direction: 'INFLOW', assetCode: 'MYR', amountMinor: '10', completedAt: treasuryOperation.completedAt,
  journal: { id: treasuryJournal.id, status: 'POSTED', entries: [{ accountRole: 'CLEARING', side: 'CREDIT', assetCode: 'MYR', amountMinor: '10' }, { accountRole: 'TREASURY', side: 'DEBIT', assetCode: 'MYR', amountMinor: '10' }] },
  treasury: { availableBalanceMinor: '10', version: 1 }, auditRecorded: true }
const data = {
  classification: 'OFFLINE_SYNTHETIC_CONTRACT_FIXTURES_NOT_DEV_BUSINESS_EVIDENCE',
  namespace: prefix, tenantId, customerId, environment,
  evidence: { historyInherited: ['H08', 'H09', 'H59'], databaseExecuted: false, providerCalled: false, persistedAuditCreated: false, receiptAuditFlag: 'Mock DTO expected field only; NOT a real AuditLog or proof of acceptance', currentBrowserVerified: false },
  units: { USD: 'Wallet asset main-unit decimal strings', MYR: 'Dedicated Treasury instruction integer minor-unit contract; no conversion to Wallet main units', openingBalances: '0 for all four offline accounts; no real funding provenance asserted' },
  customers: [{ id: customerId, tenantId, environment }], accounts, operations, journals,
  treasuryPositions: [{ id: id('position_usd'), tenantId, environment, assetCode: 'USD', availableBalance: decimal(totalCents), version: 26 }, { id: id('position_myr'), tenantId, environment, assetCode: 'MYR', availableBalance: '10', version: 1 }],
  receipts: [receipt], auditLogRows: [], walletTransactionRows: [], cardRows: [],
  expected: { customerHistoryTotal: 27, completedDeposits: 26, failedUnposted: 1, operationTotal: 28, journalTotal: 27, entryTotal: 54, accountTotal: 4,
    pageSize: 25, allHistoryPages: [25, 2], completedHistoryPages: [25, 1], failedHistoryPages: [1], absentAsset: 'EUR', absentAssetCount: 0,
    completedUsdMainTotal: decimal(totalCents), receiptMyrMinor: '10', trialBalance: [{ assetCode: 'USD', debit: '277.00', credit: '277.00', balanced: true }, { assetCode: 'MYR', debit: '10', credit: '10', balanced: true }],
    paginationNotApplicable: ['Journal list is a bounded maximum-100 endpoint, not a paginated contract', 'Receipt is one exact operation lookup, not a list'],
    receiptOperationId: treasuryOperation.id, receiptJournalId: treasuryJournal.id, customerAccountId: accounts[0].id, systemAccountIds: accounts.slice(1).map(x => x.id),
  },
}
await fs.writeFile(path.join(root, 'data.json'), JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
console.log(JSON.stringify({ status: 'OFFLINE_DATA_GENERATED_NOT_IMPORTED', expected: data.expected }))
