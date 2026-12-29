import {useEffect,useRef,useState} from 'react'
import {apiRequest,ApiError,type AdminSession} from './productionApi'
import {parseUserSecurityView} from './adminUserSecurityContract'

export function UserAccountSecurityReadPanel({session,tenantId,userId,onUnauthorized}:{session:AdminSession;tenantId:string;userId:string;onUnauthorized:()=>void}){
 const [snapshot,setSnapshot]=useState<{session:AdminSession;userId:string;kind:'profile'|'security';value:Record<string,unknown>}|null>(null)
 const [error,setError]=useState(''),[busy,setBusy]=useState(false)
 const current=useRef({session,userId});current.current={session,userId}
 const active=useRef<AbortController|null>(null)
 const identityAllowed=tenantId==='b9_tenant_A_20261016'&&tenantId===session.user.tenantId&&session.user.environment==='TEST'&&Date.parse(session.expiresAt)>Date.now()
 const visible=identityAllowed&&snapshot?.session===session&&snapshot.userId===userId?snapshot:null
 useEffect(()=>{setSnapshot(null);setError('');setBusy(false);return()=>{active.current?.abort();active.current=null}},[session,userId,tenantId])
 async function read(kind:'profile'|'security'){
   if(active.current||!identityAllowed||!session.user.permissions.includes(`customer:${kind}:read`))return
   const controller=new AbortController(),captured=session;active.current=controller;setSnapshot(null);setError('');setBusy(true)
   try{
     const raw=await apiRequest<string>(`/admin/tenants/${encodeURIComponent(tenantId)}/users/${encodeURIComponent(userId)}/${kind}?environment=${encodeURIComponent(session.user.environment)}`,
       session.accessToken,'GET',undefined,{format:'bounded-text',maxBytes:32768},controller.signal)
     const value=parseUserSecurityView(kind,JSON.parse(raw),{customerId:userId,tenantId,environment:session.user.environment})
     if(!controller.signal.aborted&&current.current.session===captured&&current.current.userId===userId)setSnapshot({session:captured,userId,kind,value})
   }catch(e){if(!controller.signal.aborted&&current.current.session===captured&&current.current.userId===userId){
     setSnapshot(null);setError(e instanceof ApiError&&e.status===403?'没有此项资料读取权限；未当作空结果':e instanceof ApiError&&e.status===503?'资料服务尚未启用或暂不可用；未当作空结果':'资料未读取，未显示旧记录或原始响应')
     if(e instanceof ApiError&&e.status===401)onUnauthorized()
   }}finally{if(active.current===controller){active.current=null;setBusy(false)}}
 }
 return <section aria-label="用户资料与账号安全只读"><h4>用户资料与账号安全（只读）</h4>
   <p>复用当前选中用户，不提供代改资料、发送重置或撤销会话按钮。</p>
   {(['profile','security'] as const).map(kind=><button key={kind} type="button" disabled={busy||!identityAllowed||!session.user.permissions.includes(`customer:${kind}:read`)}
     onClick={()=>void read(kind)}>{kind==='profile'?'读取脱敏资料':'读取安全事件'}</button>)}
   {!session.user.permissions.includes('customer:profile:read')&&!session.user.permissions.includes('customer:security:read')&&<p>当前会话未授予这两项独立读取权限。</p>}
   {busy&&<p role="status">正在读取…</p>}{error&&<p role="alert">{error}</p>}
   {visible&&<dl>{Object.entries(visible.value).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value===null?'未提供':typeof value==='object'?JSON.stringify(value):String(value)}</dd></div>)}</dl>}
   {visible?.kind==='security'&&Array.isArray(visible.value.events)&&visible.value.events.length===0&&<p>EMPTY：未发现本功能的安全事件，不代表历史系统没有事件。</p>}
 </section>
}
