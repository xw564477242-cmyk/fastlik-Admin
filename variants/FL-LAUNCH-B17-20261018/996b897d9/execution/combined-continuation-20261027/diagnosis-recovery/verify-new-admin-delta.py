from pathlib import Path
import json,os,ssl,urllib.request,urllib.error,urllib.parse,re,stat,datetime
D=Path(__file__).resolve().parent;P=Path('/__FASTLINK_LOCAL_ONLY__/.codex/worktrees/35cc/fastlink-prime-wallet-dev-release/deliveries/FL-LAUNCH-B17-20261018/monthly-plan-v1/private');TENANT='b9_tenant_A_20261016';ORIGIN='https://endpoint-0455f466.example.invalid';BASE='/api/admin/tenants/'+TENANT
assert stat.S_IMODE(P.stat().st_mode)==0o700
for n in ['new-admin-login.json','admin-qualifying-worker-secrets.json']:assert stat.S_IMODE((P/n).stat().st_mode)==0o600
account=json.loads((P/'new-admin-login.json').read_text());proof=json.loads((P/'admin-qualifying-worker-secrets.json').read_text());assert account['id']=='b17_admin_M_20261019' and account['tenantId']==TENANT
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*a,**k):raise RuntimeError('REDIRECT_REFUSED')
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),urllib.request.HTTPSHandler(context=ssl.create_default_context()),NoRedirect());token=None;checks=[];status='IN_PROGRESS';responses={}
intent=D/'API-FINAL-READS-INTENT.json'
with intent.open('x')as f:json.dump({'scope':'New135c Admin actual read delta only, synthetic A/TEST','deployment':'6dc47325-44c9-58b2-b56f-a4e770762c60','startedUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),'noRetry':True,'sqlWrites':0},f)
intent.chmod(0o600)
def request(name,path,method='GET',body=None,expected=(200,)):
 global token
 if not path.startswith('/api/admin/')or method not in ['GET','POST']or(method=='POST'and path not in ['/api/admin/auth/login','/api/admin/auth/logout']):raise RuntimeError('READ_OR_NORMAL_AUTH_ONLY')
 headers={'Accept':'application/json','Origin':'https://endpoint-782090ea.example.invalid','X-Fastlink-Preview-Gateway':proof['FASTLINK_PREVIEW_GATEWAY_PROOF']}
 if token:headers['Authorization']='Bearer '+token
 if body is not None:headers['Content-Type']='application/json'
 req=urllib.request.Request(ORIGIN+path,headers=headers,method=method,data=json.dumps(body).encode()if body is not None else None)
 try:
  with opener.open(req,timeout=20)as r:code=r.status;raw=r.read(1500000)
 except urllib.error.HTTPError as e:code=e.code;raw=e.read(100000)
 if method=='GET'and code==200 and any(s in raw for s in [b'b9_tenant_B_20261016',b'b10_customer_B_20261017',b'b10_card_B_20261017']):raise RuntimeError('P0_CROSS_TENANT_READ')
 try:data=json.loads(raw)
 except ValueError:data=None
 items=data if isinstance(data,list)else data.get('data',[])if isinstance(data,dict)else[]
 if not isinstance(items,list):items=[]
 safe={'name':name,'path':path,'httpStatus':code,'expected':list(expected),'status':'PASS'if code in expected else'FAIL','total':data.get('total')if isinstance(data,dict)else None,'rows':len(items),'ids':[x['id']for x in items if isinstance(x,dict)and isinstance(x.get('id'),str)],'publicKeys':list(data)if isinstance(data,dict)else[],'safeErrorCode':data.get('code')if isinstance(data,dict)and isinstance(data.get('code'),str)and re.fullmatch('[A-Z0-9_]{1,80}',data['code'])else None}
 checks.append(safe)
 if code not in expected:raise RuntimeError('HTTP_CONTRACT_FAILED_'+name)
 responses[name]=data if method=='GET'else None
 return data
try:
 login=request('NORMAL_LOGIN','/api/admin/auth/login','POST',{'tenantId':TENANT,'email':account['email'],'password':account['password']},expected=(200,201))
 if login.get('user',{}).get('id')!=account['id']or login['user'].get('tenantId')!=TENANT or login['user'].get('environment')!='TEST':raise RuntimeError('NORMAL_AUTH_SCOPE_FAILED')
 token=login['accessToken'];login=None
 request('ACTUAL_EVENT_TRACE',BASE+'/operations/traces/b17_admin_ui_20261026_trace_01?environment=TEST')
 request('NEGATIVE_TENANT_PATH','/api/admin/tenants/b9_tenant_B_20261016/management/roles?environment=TEST',expected=(400,401,403,404))
 request('NEGATIVE_TENANT_QUERY',BASE+'/management/roles?environment=TEST&tenantId=b9_tenant_B_20261016',expected=(400,401,403,404))
 request('NEGATIVE_ENVIRONMENT',BASE+'/management/roles?environment=PRODUCTION',expected=(400,401,403,404))
 status='TARGETED_API_DELTA_PASS'
except Exception as e:status=str(e)if isinstance(e,RuntimeError)else type(e).__name__
finally:
 if token:
  try:request('OWN_LOGOUT','/api/admin/auth/logout','POST',expected=(200,201))
  except Exception:checks.append({'name':'OWN_LOGOUT','status':'NOT_VERIFIED'})
 token=None;account=None;proof=None
 result={'status':status,'checks':checks,'newBackendDeployment':'6dc47325-44c9-58b2-b56f-a4e770762c60','newFrontendPublished':False,'syntheticTestOnly':True,'fundsAndProviderRequests':0,'fullIsolationAccepted':False,'nativeClientTlsLibraryFixed':False,'finishedUTC':datetime.datetime.now(datetime.timezone.utc).isoformat()}
 p=D/'ACTUAL-API-DELTA-FINAL-READS.json'
 with p.open('x')as f:json.dump(result,f,indent=2)
 p.chmod(0o600)
print(json.dumps(result))
