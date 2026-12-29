import fs from 'node:fs'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { validateGraph } from '../offline-data-20261101/validate.mjs'
export const root = fileURLToPath(new URL('.', import.meta.url))
export const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex')
export const inputs = JSON.parse(fs.readFileSync(new URL('./inputs.json', import.meta.url)))
const dataBytes = fs.readFileSync(new URL('../offline-data-20261101/data.json', import.meta.url))
export const data = JSON.parse(dataBytes)
export const dataHash = hash(dataBytes)
export const columns = {
  WalletAccount: ['id','tenantId','environment','accountCode','name','customerId','assetCode','accountClass','purpose','status','postedBalance','pendingBalance','allowNegative','version','createdAt','updatedAt'],
  WalletOperation: ['id','tenantId','environment','type','status','idempotencyKey','assetCode','amount','sourceAccountId','destinationAccountId','cardId','externalReference','journalIds','failureReason','createdAt','completedAt','updatedAt'],
  Journal: ['id','tenantId','environment','idempotencyKey','referenceType','referenceId','description','status','reversalOfId','postedAt','createdAt'],
  JournalEntry: ['id','journalId','tenantId','environment','walletAccountId','side','amount','assetCode','memo','createdAt'],
  TreasuryPosition: ['id','tenantId','environment','assetCode','sponsorReserve','requiredReserve','availableBalance','authorizationHold','pendingSettlement','version','createdAt','updatedAt'],
}
export const types = {
  WalletAccount: ['text','text','"Environment"','text','text','text','text','"LedgerAccountClass"','"WalletAccountPurpose"','"WalletAccountStatus"','numeric(36,18)','numeric(36,18)','boolean','integer','timestamp(3) without time zone','timestamp(3) without time zone'],
  WalletOperation: ['text','text','"Environment"','"WalletOperationType"','"WalletOperationStatus"','text','text','numeric(36,18)','text','text','text','text','text[]','text','timestamp(3) without time zone','timestamp(3) without time zone','timestamp(3) without time zone'],
  Journal: ['text','text','"Environment"','text','text','text','text','"JournalStatus"','text','timestamp(3) without time zone','timestamp(3) without time zone'],
  JournalEntry: ['text','text','text','"Environment"','text','"JournalEntrySide"','numeric(36,18)','text','text','timestamp(3) without time zone'],
  TreasuryPosition: ['text','text','"Environment"','text','numeric(36,18)','numeric(36,18)','numeric(36,18)','numeric(36,18)','numeric(36,18)','integer','timestamp(3) without time zone','timestamp(3) without time zone'],
}
const stamp = '2026-11-01T00:00:00.000Z'
const exact = (table, row) => Object.fromEntries(columns[table].map(c => { if (!(c in row)) throw Error(`Missing explicit field ${table}.${c}`); return [c,row[c]] }))
export function makePlan() {
  if (dataHash !== inputs.dataSha256) throw Error('Frozen source data changed')
  validateGraph(data)
  if (inputs.target.projectId !== 'vjauheoyeysgezbxhbcc' || inputs.target.database !== 'postgres' || inputs.target.schema !== 'public' || inputs.target.tenantId !== data.tenantId || inputs.target.customerId !== data.customerId || inputs.target.environment !== 'TEST' || inputs.tables.reduce((n,t)=>n+t.count,0)!==115) throw Error('Fixed inputs refused')
  const rows = {
    WalletAccount: data.accounts.map(a => exact('WalletAccount', {...a,version:0,createdAt:stamp,updatedAt:stamp})),
    WalletOperation: data.operations.map(o => exact('WalletOperation', {...o,cardId:null,externalReference:o.externalReference ?? `SIMULATED_TEST_INIT:${o.id}`})),
    Journal: data.journals.map(j => exact('Journal', {...j,reversalOfId:null,description:`SIMULATED TEST FIXTURE · ${j.description}`})),
    JournalEntry: data.journals.flatMap(j => j.entries.map(e => exact('JournalEntry', e))),
    TreasuryPosition: data.treasuryPositions.map(p => exact('TreasuryPosition', {...p,sponsorReserve:'0',requiredReserve:'0',authorizationHold:'0',pendingSettlement:'0',createdAt:stamp,updatedAt:stamp})),
  }
  for (const table of inputs.tables) {
    if (rows[table.name].length !== table.count || new Set(rows[table.name].map(r=>r.id)).size!==table.count) throw Error('Count/ID drift')
    for (const row of rows[table.name]) if(row.tenantId!==inputs.target.tenantId || row.environment!=='TEST' || !row.id.startsWith('fl_s3_20261101_')) throw Error('Row scope refused')
  }
  return {batchId:inputs.batchId,sourceDataSha256:dataHash,classification:'SIMULATED_FINANCIAL_TEST_INITIALIZER_NOT_FUNDS_BUSINESS_EXECUTION',rows,fields:columns,order:inputs.tables.map(t=>t.name),counts:Object.fromEntries(inputs.tables.map(t=>[t.name,t.count])),oldRowsUpdated:0,newWalletTransaction:0,newAuditLog:0,newFeeAssessment:0,newCard:0,realReceiptProduced:false,retention:inputs.postCommitDisposition,summaryEffect:inputs.walletAggregateEffect}
}
export function assertApproval(approval, seal) {
  if (!approval || approval.batchId!==inputs.batchId || approval.projectId!==inputs.target.projectId || approval.sealSha256!==seal || approval.explicitOwnerApproval!==true || approval.nativePlatformApprovalStillRequired!==true || approval.acceptTemporarySetAndFiveInsertPolicies!==true || approval.acceptSyntheticFinancialStateAndAggregateChange!==true || approval.acceptRetainFinancialRowsAfterCommit!==true || approval.acceptReceiptNotProduced!==true) throw Error('OWNER_APPROVAL_REQUIRED_FOR_FIXED_PACKAGE_AND_SIDE_EFFECTS')
}

// Pure contract simulation for new executor tests, never an SQL engine or DEV proof.
export function simulateBatch(state, {failAfterTable=null}={}) {
  const before=structuredClone(state), next=structuredClone(state), plan=makePlan()
  try {
    if(next.projectId!==inputs.target.projectId || next.actor!=='postgres' || next.database!=='postgres' || next.schema!=='public' || next.environment!=='TEST' || !next.parentMatches || !next.forceRls || next.userTriggers || next.eventTriggers || next.policyDrift) throw Error('PREFLIGHT_REFUSED')
    if(next.sysKeyCollision || next.positionKeyCollision || next.idCollision) throw Error('CONFLICT_NO_UPSERT')
    next.tempMember=true; next.tempPolicies=5
    for(const table of plan.order){next.rows[table]=structuredClone(plan.rows[table]); if(failAfterTable===table)throw Error('INJECTED_BEFORE_COMMIT')}
    next.tempMember=false; next.tempPolicies=0
    return {status:'SIMULATED_COMMIT',state:next}
  } catch(error) { return {status:'SIMULATED_ROLLBACK',reason:error.message,state:before} }
}
