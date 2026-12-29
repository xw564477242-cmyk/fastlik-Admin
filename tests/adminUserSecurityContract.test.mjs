import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseUserSecurityView} from '../src/adminUserSecurityContract.ts'
const scope={customerId:'user-A',tenantId:'tenant-A',environment:'TEST'}
const profile={...scope,displayName:'A',firstName:null,lastName:null,emailMasked:'a***@example.com',emailVerification:'UNKNOWN',phoneVerification:'NOT_AVAILABLE',version:1,editableFields:['displayName']}
test('self-scoped profile projection excludes internal and write capability fields',()=>{
 const result=parseUserSecurityView('profile',profile,scope)
 assert.equal(result.displayName,'A');assert.ok(!('editableFields'in result));assert.ok(!('version'in result))
 for(const diff of [{tenantId:'tenant-B'},{passwordHash:'not-allowed'},{emailMasked:'raw@example.com'},{environment:'PRODUCTION'}])
   assert.throws(()=>parseUserSecurityView('profile',{...profile,...diff},scope))
})
test('security empty is distinct from malformed, duplicate or sensitive event data',()=>{
 const empty={...scope,isActive:true,events:[],truncated:false}
 assert.deepEqual(parseUserSecurityView('security',empty,scope).events,[])
 const event={eventId:'1',type:'PASSWORD_RESET',result:'SUCCESS',createdAt:'2026-10-31T00:00:00Z'}
 assert.equal(parseUserSecurityView('security',{...empty,events:[event]},scope).isActive,true)
 for(const events of [[event,event],[{...event,token:'not-allowed'}],[{...event,type:'SECRET'}]])assert.throws(()=>parseUserSecurityView('security',{...empty,events},scope))
})
