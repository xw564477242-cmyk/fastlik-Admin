// Offline generation only. Exactly one future SELECT; no database client.
import fs from 'node:fs'
import crypto from 'node:crypto'
const hash=x=>crypto.createHash('sha256').update(x).digest('hex')
const source=n=>fs.readFileSync(new URL('../hook-guard-continuation-20261101/'+n,import.meta.url),'utf8')
const inputBytes=fs.readFileSync(new URL('../dev-merged-candidate-20261101/inputs.json',import.meta.url),'utf8')
const guard=source('guard.sql'),snapshot=JSON.parse(source('HOOK-SNAPSHOT.json')),inputs=JSON.parse(inputBytes)
const m=guard.match(/ IS DISTINCT FROM '([^']+)'::jsonb\n OR EXISTS/)
if(!m)throw Error('EXACT_GUARD_EXPECTATION_REQUIRED')
const rows=JSON.parse(m[1]),canonical=v=>Array.isArray(v)?JSON.stringify(v.map(canonical)):v&&typeof v==='object'?JSON.stringify(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):JSON.stringify(v)
for(const r of rows)if(canonical(r)!==canonical(snapshot.observed.find(x=>x.name===r.name)))throw Error('SNAPSHOT_GUARD_DISAGREE')
const owner=guard.match(/r\.rolname<>'([^']+)'\)\n THEN RAISE EXCEPTION 'EVENT_HOOK_SET_METADATA_OWNER_DRIFT'/)?.[1]
if(owner!=='supabase_admin'||rows.length!==6)throw Error('SEALED_OWNER_OR_SET_MISMATCH')
const expected={kind:'FL_HOOK_GUARD_COMPARE_V1',rows,eventOwner:owner,fields:Object.keys(rows[0]).sort(),maxItems:16,actor:{name:inputs.manager.name,oid:inputs.manager.oid},serverMajor:inputs.target.serverMajor}
const put=(n,s)=>fs.writeFileSync(new URL(n,import.meta.url),s,{flag:'wx',mode:0o600})
put('EXPECTED.json',JSON.stringify(expected,null,2)+'\n')
put('INHERITED-SOURCES.json',JSON.stringify({guardSha256:hash(guard),snapshotSha256:hash(source('HOOK-SNAPSHOT.json')),inputsSha256:hash(inputBytes),errorReceiverSha256:hash(fs.readFileSync(new URL('../error-capture-increment-20261101/receiver.mjs',import.meta.url))),errorContractSha256:hash(fs.readFileSync(new URL('../error-capture-increment-20261101/ERROR-CONTRACT.json',import.meta.url)))},null,2)+'\n')
const lit=s=>"'"+s.replaceAll("'","''")+"'",j=s=>lit(JSON.stringify(s))+'::jsonb'
put('COMPARE.sql',`-- Fixed DEV catalog comparison ONLY. No business rows/function bodies/DDL/role changes.
WITH expected AS (
 SELECT x->>'name' AS name,x AS value FROM pg_catalog.jsonb_array_elements(${j(rows)})x
), actual AS (
 SELECT e.evtname::text AS name,
 pg_catalog.jsonb_build_object('name',e.evtname,'event',e.evtevent,'enabled',e.evtenabled::text,'tags',pg_catalog.to_jsonb(e.evttags),
 'functionOid',p.oid,'functionSchema',ns.nspname,'functionName',p.proname,'functionOwner',r.rolname,
 'language',l.lanname,'securityDefiner',p.prosecdef,'sourceMd5',pg_catalog.md5(p.prosrc)) AS raw,
 p.oid::bigint AS numeric_oid,er.rolname::text AS event_owner
 FROM pg_catalog.pg_event_trigger e JOIN pg_catalog.pg_proc p ON p.oid=e.evtfoid
 JOIN pg_catalog.pg_namespace ns ON ns.oid=p.pronamespace JOIN pg_catalog.pg_roles r ON r.oid=p.proowner
 JOIN pg_catalog.pg_language l ON l.oid=p.prolang JOIN pg_catalog.pg_roles er ON er.oid=e.evtowner
 WHERE e.evtenabled<>'D'
), compared AS (
 SELECT COALESCE(a.name,e.name) AS name,e.value AS expected,a.raw,
 CASE WHEN a.raw IS NOT NULL THEN pg_catalog.jsonb_set(a.raw,'{functionOid}',pg_catalog.to_jsonb(a.numeric_oid)) END AS normalized,
 a.event_owner,CASE WHEN a.name IS NULL THEN 'EXPECTED_ONLY' WHEN e.name IS NULL THEN 'ACTUAL_ONLY' ELSE 'BOTH' END AS presence
 FROM expected e FULL OUTER JOIN actual a ON a.name=e.name
), items AS (
 SELECT c.name,pg_catalog.jsonb_build_object('name',c.name,'presence',c.presence,
 'actualRaw',c.raw,'actualNormalized',c.normalized,'expected',c.expected,
 'rawMatches',c.presence='BOTH' AND c.raw=c.expected,
 'normalizedMatches',c.presence='BOTH' AND c.normalized=c.expected,
 'eventOwner',pg_catalog.jsonb_build_object('actual',c.event_owner,'expected',${lit(owner)},
 'actualType',COALESCE(pg_catalog.jsonb_typeof(pg_catalog.to_jsonb(c.event_owner)),'MISSING'),'expectedType','string','matches',c.event_owner IS NOT DISTINCT FROM ${lit(owner)}),
 'fields',(SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('field',f,'actual',c.raw->f,'normalized',c.normalized->f,'expected',c.expected->f,
 'actualType',COALESCE(pg_catalog.jsonb_typeof(c.raw->f),'MISSING'),'normalizedType',COALESCE(pg_catalog.jsonb_typeof(c.normalized->f),'MISSING'),'expectedType',COALESCE(pg_catalog.jsonb_typeof(c.expected->f),'MISSING'),
 'equalRaw',(c.raw->f) IS NOT DISTINCT FROM (c.expected->f),'equalNormalized',(c.normalized->f) IS NOT DISTINCT FROM (c.expected->f)) ORDER BY f)
 FROM pg_catalog.unnest(ARRAY[${expected.fields.map(lit).join(',')}]::text[])f)) AS value
 FROM compared c ORDER BY c.name LIMIT 16
)
SELECT pg_catalog.jsonb_build_object('kind','FL_HOOK_GUARD_COMPARE_V1','status','OBSERVED_FIXED_ROWS_ONLY','expectedProjectId','vjauheoyeysgezbxhbcc',
 'database',pg_catalog.current_database(),'sessionUser',session_user,'currentUser',current_user,'serverVersion',pg_catalog.current_setting('server_version'),
 'sessionOid',(SELECT oid::bigint FROM pg_catalog.pg_roles WHERE rolname=session_user),'currentOid',(SELECT oid::bigint FROM pg_catalog.pg_roles WHERE rolname=current_user),
 'expectedCount',(SELECT count(*) FROM expected),'actualCount',(SELECT count(*) FROM actual),'totalItems',(SELECT count(*) FROM compared),'truncated',(SELECT count(*) FROM compared)>16,
 'missingHooks',(SELECT COALESCE(pg_catalog.jsonb_agg(name ORDER BY name),'[]'::jsonb) FROM (SELECT name FROM compared WHERE presence='EXPECTED_ONLY' ORDER BY name LIMIT 16)x),
 'extraHooks',(SELECT COALESCE(pg_catalog.jsonb_agg(name ORDER BY name),'[]'::jsonb) FROM (SELECT name FROM compared WHERE presence='ACTUAL_ONLY' ORDER BY name LIMIT 16)x),
 'items',(SELECT COALESCE(pg_catalog.jsonb_agg(value ORDER BY name),'[]'::jsonb) FROM items)) AS fl_hook_compare;
`)
