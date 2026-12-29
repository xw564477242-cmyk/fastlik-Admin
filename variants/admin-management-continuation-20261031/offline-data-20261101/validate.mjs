// Offline graph checks only. No database, financial mutation, or production-safety claim.
const SCALE = 10n ** 18n
export function units(value) {
  if (typeof value !== 'string' || !/^\d{1,36}(?:\.\d{1,18})?$/.test(value)) throw Error('Invalid decimal string')
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole) * SCALE + BigInt(fraction.padEnd(18, '0'))
}
function format(value, places) {
  const whole = value / SCALE, fraction = String(value % SCALE).padStart(18, '0').slice(0, places)
  return places ? `${whole}.${fraction}` : String(whole)
}
export function deriveTrialBalance(data) {
  const sums = new Map()
  for (const journal of data.journals) for (const entry of journal.entries) {
    if (!['DEBIT', 'CREDIT'].includes(entry.side)) throw Error('Invalid entry side')
    const row = sums.get(entry.assetCode) ?? { debit: 0n, credit: 0n, places: 0 }
    row[entry.side.toLowerCase()] += units(entry.amount)
    row.places = Math.max(row.places, (entry.amount.split('.')[1] ?? '').length)
    sums.set(entry.assetCode, row)
  }
  return [...sums].map(([assetCode, row]) => ({ assetCode, debit: format(row.debit, row.places), credit: format(row.credit, row.places), balanced: row.debit === row.credit }))
}
export function validateGraph(data) {
  const ensure = (yes, label) => { if (!yes) throw Error(label) }
  const scope = row => ensure(row.tenantId === data.tenantId && row.environment === data.environment, 'Row scope mismatch')
  const keyed = (rows, label) => {
    const result = new Map()
    for (const row of rows) { scope(row); ensure(typeof row.id === 'string' && !result.has(row.id), `Duplicate ${label}`); result.set(row.id, row) }
    return result
  }
  const customers = keyed(data.customers, 'customer'), accounts = keyed(data.accounts, 'account')
  const operations = keyed(data.operations, 'operation'), journals = keyed(data.journals, 'journal')
  keyed(data.treasuryPositions, 'position')
  const balances = new Map(), allEntries = new Set(), accountCodes = new Set()
  for (const account of accounts.values()) {
    ensure(!accountCodes.has(account.accountCode), 'Duplicate account code'); accountCodes.add(account.accountCode)
    ensure(['ASSET', 'LIABILITY', 'EXPENSE', 'REVENUE', 'EQUITY'].includes(account.accountClass), 'Unknown account class')
    ensure(account.customerId === null || customers.has(account.customerId), 'Missing customer parent')
    ensure(account.purpose !== 'CUSTOMER' || customers.has(account.customerId), 'Missing CUSTOMER owner')
    units(account.postedBalance); units(account.pendingBalance)
  }
  for (const operation of operations.values()) {
    const refs = [operation.sourceAccountId, operation.destinationAccountId].filter(Boolean)
    ensure(refs.length > 0 && refs.every(id => accounts.has(id) && accounts.get(id).assetCode === operation.assetCode), 'Operation account parent mismatch')
    units(operation.amount)
    ensure(new Set(operation.journalIds).size === operation.journalIds.length, 'Duplicate operation journal')
    if (operation.status === 'FAILED') ensure(operation.journalIds.length === 0, 'Failed operation posted')
    else ensure(operation.status === 'COMPLETED' && operation.journalIds.length === 1, 'Unexpected operation state')
    for (const id of operation.journalIds) {
      const journal = journals.get(id)
      ensure(journal && journal.referenceId === operation.id, 'Operation journal parent mismatch')
    }
  }
  for (const journal of journals.values()) {
    const operation = operations.get(journal.referenceId)
    ensure(operation && operation.journalIds.includes(journal.id) && operation.status === 'COMPLETED', 'Journal operation parent mismatch')
    let debit = 0n, credit = 0n
    ensure(journal.status === 'POSTED' && journal.entries.length === 2, 'Journal contract mismatch')
    for (const entry of journal.entries) {
      scope(entry)
      ensure(!allEntries.has(entry.id), 'Duplicate entry'); allEntries.add(entry.id)
      const account = accounts.get(entry.walletAccountId)
      ensure(account && entry.journalId === journal.id && entry.assetCode === account.assetCode && entry.assetCode === operation.assetCode, 'Entry parent mismatch')
      ensure(['DEBIT', 'CREDIT'].includes(entry.side), 'Entry side mismatch')
      const amount = units(entry.amount)
      ensure(amount > 0n && amount === units(operation.amount), 'Entry amount mismatch')
      if (entry.side === 'DEBIT') debit += amount; else credit += amount
      const debitNormal = ['ASSET', 'EXPENSE'].includes(account.accountClass)
      const sign = debitNormal === (entry.side === 'DEBIT') ? 1n : -1n
      balances.set(account.id, (balances.get(account.id) ?? 0n) + sign * amount)
    }
    ensure(debit === credit, 'Unbalanced journal')
    if (operation.type === 'DEPOSIT') {
      ensure(journal.referenceType === 'WALLET_DEPOSIT' && journal.entries.some(e => e.side === 'CREDIT' && e.walletAccountId === operation.destinationAccountId), 'Deposit reference mismatch')
    } else {
      ensure(operation.type === 'TREASURY_RESERVE' && journal.referenceType === 'TREASURY_FUNDS_INSTRUCTION', 'Treasury reference mismatch')
      ensure(journal.entries.some(e => e.side === 'DEBIT' && e.walletAccountId === operation.destinationAccountId) && journal.entries.some(e => e.side === 'CREDIT' && e.walletAccountId === operation.sourceAccountId), 'Treasury accounts mismatch')
    }
  }
  for (const account of accounts.values()) ensure((balances.get(account.id) ?? 0n) === units(account.postedBalance), 'Posted balance mismatch')
  const assets = new Set()
  for (const position of data.treasuryPositions) {
    ensure(!assets.has(position.assetCode), 'Duplicate position asset'); assets.add(position.assetCode)
    const matching = data.accounts.filter(a => a.assetCode === position.assetCode && a.purpose === 'TREASURY')
    ensure(matching.length === 1 && units(position.availableBalance) === units(matching[0].postedBalance), 'Position balance mismatch')
  }
  for (const receipt of data.receipts) {
    const operation = operations.get(receipt.operationId), journal = journals.get(receipt.journal.id)
    ensure(operation?.type === 'TREASURY_RESERVE' && operation.externalReference === receipt.instructionId && operation.journalIds.includes(receipt.journal.id), 'Receipt operation parent mismatch')
    ensure(journal?.referenceId === operation.id && receipt.assetCode === operation.assetCode && receipt.amountMinor === operation.amount, 'Receipt journal/asset mismatch')
    ensure(receipt.journal.entries.length === 2 && receipt.journal.entries.every(e => e.amountMinor === receipt.amountMinor && e.assetCode === receipt.assetCode), 'Receipt entry mismatch')
  }
  ensure(data.auditLogRows.length === 0 && data.walletTransactionRows.length === 0 && data.cardRows.length === 0, 'Unexpected side-effect rows')
  return { accounts: accounts.size, operations: operations.size, journals: journals.size, entries: allEntries.size, positions: data.treasuryPositions.length, trialBalance: deriveTrialBalance(data) }
}
