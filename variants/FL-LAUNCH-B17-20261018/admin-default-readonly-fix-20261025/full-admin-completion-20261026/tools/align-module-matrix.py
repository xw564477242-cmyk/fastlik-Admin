from pathlib import Path
import csv,json,collections
R=Path(__file__).resolve().parent.parent
entries={e['clientMethod']:e for e in json.loads((R/'CANDIDATE-READ-DEPENDENCIES.json').read_text())['entries']}
api={e['methodName']:e for e in json.loads((R/'API-ROUTE-MAP.json').read_text())['items']}
columns=list(csv.DictReader((R/'MINIMAL-COLUMN-DIFFERENCE.csv').open()))
cat={t['name']:t for t in json.loads((R/'READ-CATALOG.json').read_text())['catalog']['tables']}
with (R/'ADMIN-MODULE-MATRIX.csv').open() as f:rows=list(csv.DictReader(f))
for r in rows:
 key={'reconciliation':'treasuryReconciliation'}.get(r['client_method'],r['client_method'])
 if key=='merchants' and r['interaction']=='详情':key='merchantDetail'
 if key=='merchantPayments' and r['interaction'] in ['详情','关联']:key='merchantPaymentDetail'
 if key in api:r['client_method']=key
 e=entries.get(key);a=api.get(key)
 r['identity_scope']='Existing Admin M / ma OID20357 / tenant A / TEST; platform/cross-tenant scope not enlarged; finite lease unchanged'
 if key=='login':
  r.update(status='FAIL',actual_response='Latest normal login HTTP0 Failed to fetch; trace5548a1f3-053a-4452-872a-3973b48ddea4; earlier session success retained separately',login_ui_result='Current attempt failed; original POST network cause NOT_CAPTURED; separate Access redirect is not causation',grant_rls='Existing four protected functions; raw AdminSession/TenantUser/RBAC table rights not requested',model_and_columns='B10AdminAuth runtime override; protected identity/session functions, no raw secret columns',repair_delta='No blind login retry; capture sanitized request/status/failure metadata at approved final UI acceptance',permission_schema_sample_difference='No credential, Access, lease or identity schema change requested',evidence='LATEST-BROWSER-FAILURE.json; FUNCTION-EXECUTE-CATALOG.json')
  continue
 if key=='logout':
  r.update(grant_rls='Existing protected session-event function; no new identity table rights',model_and_columns='Actual B10AdminAuth override; no raw AdminSession access',permission_schema_sample_difference='No auth/secret/lease changes',repair_delta='Retain ordinary logout; no new invocation this preparation',evidence='FUNCTION-EXECUTE-CATALOG.json; actual launch module useClass=B10AdminAuth')
  continue
 if e:
  r['request']=e['request']['method']+' '+e['request']['url']+' [static example; not row existence evidence]'
  r['backend_handler_mount']='; '.join(h['name']+' '+('mounted in inherited runtime' if h['mounted'] else 'minimal module mount candidate; not deployed') for h in e['handlers'])
  dependencies=set(d['model'] for d in e['databaseCalls'])
  for d in e['databaseCalls']:dependencies.update(x['target'] for x in d['relations'])
  for d in e['rawSql']:dependencies.update(d['tables'])
  if key=='tenant':dependencies.add('Tenant')
  selected=[c for c in columns if c['table'] in dependencies and (key in c['read_clients'].split(',') or not c['read_clients'] or c['table'] in ['AuditLog','TreasuryPosition','Tenant'])]
  notes=[]
  for name in sorted(dependencies):
   cols=[c['column'] for c in selected if c['table']==name]
   notes.append(name+':'+(','.join(cols) or 'bounded count/filter or exact per-call projection in dependency index'))
  r['model_and_columns']='; '.join(notes) or ('Existing four protected auth functions' if key=='me' else 'No database closure; process/config-source read only')
  current=[]
  for name in sorted(dependencies):
   t=cat.get(name)
   if not t or not t['exists']:current.append(name+': NOT_CREATED (actual metadata)');continue
   pol=','.join(p['name'] for p in t['policies'] if p['applies_to_subject'] and p['command'] in ['r','*']) or 'none'
   current.append(name+': owner='+t['owner']+'; RLS='+str(t['rls'])+'/FORCE='+str(t['force_rls'])+'; applicableSELECT='+pol)
  r['grant_rls']='; '.join(current) or ('Inherited protected functions only' if key=='me' else 'No new database privileges')
  new=[c['table']+'.'+c['column'] for c in selected if c['state']!='EXISTING_SELECT']
  missing=sorted(n for n in dependencies if n in cat and not cat[n]['exists'])
  r['permission_schema_sample_difference']='UNAPPLIED exact delta: '+(','.join(new) if new else 'none identified')+'; missing tables='+','.join(missing)+'; no new positive fixture assumed; live HTTP/UI still NOT_VERIFIED'
  if key in ['readiness','health','systemReadiness']:
   r['permission_schema_sample_difference']='No schema/ACL delta. Service config presence/frozen flags only; not tenant Provider wiring or real Provider acceptance.'
  if 'AuditLog' in dependencies:r['permission_schema_sample_difference']+='; whole metadata JSON column is sensitive: explicit owner decision and residual risk required'
  if key in ['cardTransactions','cardTransaction']:r['permission_schema_sample_difference']+='; independent exact CardEvent audit INSERT + RETURNING id, no broad write permission'
  if key=='feePolicy':r['permission_schema_sample_difference']+='; historical SANDBOX defaults proposed for two TEST rows only if separately approved in same batch; missing result != zero'
  r['repair_delta']='Local candidate: scoped read route / exact DTO projection / required minimal module mount; no deployment or database application'
  r['evidence']='CANDIDATE-READ-DEPENDENCIES.json:'+key+'; READ-CATALOG.json; MINIMAL-COLUMN-DIFFERENCE.csv; API-ROUTE-MAP.json; offline test results only'
  if key=='tenants':
   r.update(status='BLOCKED',repair_delta='Keep platform tenant list denied; no platform authority granted',permission_schema_sample_difference='Platform cross-tenant semantics not approved; no schema/ACL expansion')
  elif r['status']=='FAIL':r['login_ui_result']='Historical FAIL retained; candidate-only unit fix not runtime acceptance'
  elif r['actual_response']!='NOT_VERIFIED_FOR_THIS_INTERACTION':
   r['status']='LIMITED';r['login_ui_result']='Inherited result at its original scope only; not new candidate acceptance'
  else:r['status']='NOT_VERIFIED';r['login_ui_result']='Offline candidate checks only; actual page/filter/paging/detail NOT_VERIFIED'
 else:
  r['grant_rls']='No new grant requested for an unresolved UI/contract; missing metadata is not an absent-model finding'
  if key.startswith('UNMAPPED_'):
   r['status']='BLOCKED';r['permission_schema_sample_difference']='Known contract/source/sample gap retained; no inferred new model, credentials, Provider or financial data'
  if key=='UNMAPPED_SESSION_EXPIRE':
   r.update(status='NOT_VERIFIED',model_and_columns='Local finite session effect and stale response invalidation; no DB grant',permission_schema_sample_difference='Offline lifecycle coverage inherited at its tested scope; real timed expiry not repeated')
  if key=='UNMAPPED_BRANDING':r['model_and_columns']='Tenant.brandName/legalName/slug actual read contract retained; OEM asset/domain/task contract not verified'
  if key=='UNMAPPED_ROLE_DIRECTORY':r['model_and_columns']='Role/Permission/TenantUserRole/RolePermission exist in historical schema; full directory contract/runtime unverified. Session != directory.'
  if key=='STATIC_CAPABILITY_MAP':r.update(status='LIMITED',permission_schema_sample_difference='Source capability map only, not live subsystem health')
 if r['interaction']=='写入禁用':
  r['status']='BLOCKED';r['repair_delta']='Historical controls retained; preview native fieldset + submit guard disable writes. No business write execution.'
  r['permission_schema_sample_difference']='Write remains prohibited. Five preserved forms unit-checked; browser acceptance not yet performed.'
  r['evidence']='WRITE-UI-PRESERVATION-TEST.json; FullAdminReadWorkspace.tsx; AdminWritePanels.tsx; not runtime proof'
assert len(rows)==158
with (R/'ADMIN-MODULE-MATRIX.csv').open('w',newline='') as f:w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
summary={'interactionRows':len(rows),'menus':len(set(r['menu'] for r in rows)),'states':dict(collections.Counter(r['status'] for r in rows)),'getClientContracts':len(entries),'actualCandidateHttpExecuted':False,'fullAdminAccepted':False,'knownGapsRetained':sorted(set(r['client_method'] for r in rows if r['client_method'].startswith('UNMAPPED_'))),'noEmptyEvidence':all(r['evidence'] for r in rows),'separatePerCallIndex':'CANDIDATE-READ-DEPENDENCIES.json: all45 GET including methods not separately rendered in matrix'}
(R/'MATRIX-COVERAGE.json').write_text(json.dumps(summary,indent=2,ensure_ascii=False)+'\n');print(json.dumps(summary,ensure_ascii=False))
