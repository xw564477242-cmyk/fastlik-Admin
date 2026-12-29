// In-memory reads of the offline package. Never opens a socket or instantiates Prisma.
import { deriveTrialBalance, validateGraph } from './validate.mjs'
export function createFixtureReads(data, error = status => Object.assign(new Error('Fixture unavailable'), { status })) {
  validateGraph(data)
  const calls = []
  const account = id => data.accounts.find(row => row.id === id)
  const scoped = (tenant, environment) => {
    if (tenant !== data.tenantId || environment !== data.environment) throw error(404)
  }
  return {
    calls,
    history: async (_token, tenantId, accountId, environment, query) => {
      calls.push({ kind: 'history', tenantId, accountId, environment, query: { ...query } })
      scoped(tenantId, environment)
      if (account(accountId)?.purpose !== 'CUSTOMER') throw error(404)
      const items = data.operations.filter(op => (op.sourceAccountId === accountId || op.destinationAccountId === accountId) && (!query.status || op.status === query.status) && (!query.type || op.type === query.type) && (!query.assetCode || op.assetCode === query.assetCode))
      return JSON.stringify({ items: items.slice(query.offset, query.offset + query.limit), pagination: { total: items.length, limit: query.limit, offset: query.offset, hasMore: query.offset + query.limit < items.length } })
    },
    operation: async (_base, _token, tenantId, operationId, environment) => {
      calls.push({ kind: 'operation', tenantId, operationId, environment })
      scoped(tenantId, environment)
      const operation = data.operations.find(op => op.id === operationId && op.tenantId === tenantId && op.environment === environment)
      if (!operation) throw error(404)
      const ids = [...new Set([operation.sourceAccountId, operation.destinationAccountId].filter(Boolean))]
      return { operation, accounts: ids.map(account), journals: operation.journalIds.map(id => data.journals.find(row => row.id === id)), treasury: null }
    },
    receipt: async (_base, _token, tenantId, operationId, environment) => {
      calls.push({ kind: 'receipt', tenantId, operationId, environment })
      scoped(tenantId, environment)
      const row = data.receipts.find(row => row.operationId === operationId)
      if (!row) throw error(404)
      return JSON.stringify(row)
    },
    ledger: {
      accounts: async (_token, tenant, env) => { scoped(tenant, env); calls.push({ kind: 'accounts' }); return data.accounts },
      journals: async (_token, tenant, env) => { scoped(tenant, env); calls.push({ kind: 'journals' }); return data.journals },
      trialBalance: async (_token, tenant, env) => { scoped(tenant, env); calls.push({ kind: 'trialBalance' }); return deriveTrialBalance(data) },
    },
  }
}
