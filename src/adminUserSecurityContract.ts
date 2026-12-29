export type UserSecurityScope = {customerId:string;tenantId:string;environment:string}
const isObject=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).sort().join(',')===keys.sort().join(',')
export function parseUserSecurityView(kind:'profile'|'security',value:unknown,scope:UserSecurityScope):Record<string,unknown>{
 if(!isObject(value)||value.customerId!==scope.customerId||value.tenantId!==scope.tenantId||value.environment!==scope.environment
   ||scope.environment!=='TEST')throw Error('用户资料范围或合同不匹配')
 if(kind==='profile'){
   if(!exact(value,['customerId','tenantId','environment','displayName','firstName','lastName','emailMasked','emailVerification','phoneVerification','version','editableFields'])
     ||!Number.isSafeInteger(value.version)||Number(value.version)<0||Number(value.version)>2147483646
     ||!Array.isArray(value.editableFields)||value.editableFields.length!==1||value.editableFields[0]!=='displayName'
     ||!['VERIFIED','UNVERIFIED','UNKNOWN'].includes(String(value.emailVerification))||value.phoneVerification!=='NOT_AVAILABLE')throw Error('用户资料字段不匹配')
   for(const key of ['displayName','firstName','lastName','emailMasked'])if(value[key]!==null&&(typeof value[key]!=='string'||String(value[key]).length>254||/[\u0000-\u001f\u007f]/.test(String(value[key]))))throw Error('用户资料字段无效')
   if(value.emailMasked!==null&&!String(value.emailMasked).includes('***'))throw Error('联系人没有脱敏')
   return {customerId:value.customerId,displayName:value.displayName,firstName:value.firstName,lastName:value.lastName,
     emailMasked:value.emailMasked,emailVerification:value.emailVerification,phoneVerification:value.phoneVerification}
 }
 if(!exact(value,['customerId','tenantId','environment','isActive','events','truncated'])||typeof value.isActive!=='boolean'||typeof value.truncated!=='boolean'
   ||!Array.isArray(value.events)||value.events.length>20)throw Error('账号安全字段不匹配')
 const ids=new Set<string>()
 for(const event of value.events){
   if(!isObject(event)||!exact(event,['eventId','type','result','createdAt'])||typeof event.eventId!=='string'||!/^[1-9][0-9]{0,19}$/.test(event.eventId)
     ||ids.has(event.eventId)||!['PASSWORD_RESET_REQUEST','PASSWORD_RESET_DELIVERY','PASSWORD_RESET','PROFILE_DISPLAY_NAME'].includes(String(event.type))
     ||!['ACCEPTED','SENT','FAILED','SUCCESS'].includes(String(event.result))||typeof event.createdAt!=='string'||!Number.isFinite(Date.parse(event.createdAt)))throw Error('安全事件不匹配')
   ids.add(event.eventId)
 }
 return {customerId:value.customerId,isActive:value.isActive,events:value.events,truncated:value.truncated}
}
