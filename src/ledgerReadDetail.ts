import type { Journal } from './productionApi'

// Projection of the existing journals DTO. Never render idempotency or unknown fields.
export type JournalRead = Omit<Journal, 'idempotencyKey'>
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{2,128}$/.test(v)
export function readJournalDetails(raw:unknown):JournalRead[]{
 if(!Array.isArray(raw))throw Error('Journal response is not a verified list')
 const seen=new Set<string>()
 return raw.map(row=>{
  if(!record(row)||!id(row.id)||seen.has(row.id)||typeof row.referenceType!=='string'
   ||typeof row.description!=='string'||typeof row.status!=='string'||typeof row.postedAt!=='string'
   ||!Number.isFinite(Date.parse(row.postedAt))||!Array.isArray(row.entries)
   ||row.referenceId!==undefined&&row.referenceId!==null&&typeof row.referenceId!=='string')throw Error('Journal public detail contract mismatch')
  seen.add(row.id);const entryIds=new Set<string>()
  const entries=row.entries.map(entry=>{
   if(!record(entry)||!id(entry.id)||entryIds.has(entry.id)||!id(entry.walletAccountId)
    ||!['DEBIT','CREDIT'].includes(String(entry.side))||typeof entry.amount!=='string'
    ||!/^\d{1,36}(?:\.\d{1,18})?$/.test(entry.amount)||typeof entry.assetCode!=='string'
    ||!/^[A-Z0-9]{2,12}$/.test(entry.assetCode)
    ||entry.journalId!==undefined&&entry.journalId!==row.id
    ||entry.memo!==undefined&&entry.memo!==null&&typeof entry.memo!=='string')throw Error('Journal entry contract mismatch')
   entryIds.add(entry.id)
   return {id:entry.id,walletAccountId:entry.walletAccountId,side:entry.side as 'DEBIT'|'CREDIT',
    amount:entry.amount,assetCode:entry.assetCode,...(typeof entry.memo==='string'?{memo:entry.memo}:{})}
  })
  return {id:row.id,referenceType:row.referenceType,...(typeof row.referenceId==='string'?{referenceId:row.referenceId}:{}),
   description:row.description,status:row.status,postedAt:row.postedAt,entries}
 })
}
