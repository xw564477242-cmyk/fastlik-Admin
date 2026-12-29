const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');const Q=path.resolve(__dirname,'..');
test('only metadata deparse context changes; catalog-only execution and all strict guards/management SQL remain intact',()=>{
 const before=fs.readFileSync(Q+'/sql/TWO-TABLE-READONLY-CANDIDATE-R2.sql','utf8'),after=fs.readFileSync(Q+'/sql/TWO-TABLE-READONLY-CANDIDATE-DEPARSE-FIX.sql','utf8');
 const start=before.indexOf('WITH\nctx AS'),end=before.indexOf(') INTO actual FROM ctx;',start)+') INTO actual FROM ctx;'.length;
 const begin="PERFORM pg_catalog.set_config('search_path', 'pg_catalog, public', true);\n",restore="\n PERFORM pg_catalog.set_config('search_path', 'pg_catalog', true);";
 assert.equal(after.slice(0,start),before.slice(0,start));assert.equal(after.slice(start,start+begin.length),begin);
 const queryEnd=after.indexOf(') INTO actual FROM ctx;',start)+') INTO actual FROM ctx;'.length;
 assert.equal(after.slice(queryEnd,queryEnd+restore.length),restore);assert.equal(after.slice(queryEnd+restore.length),before.slice(end));
 const metadata=after.slice(start+begin.length,queryEnd);
 for(const name of ['array_agg','count','current_database','current_setting','jsonb_agg','jsonb_build_object','statement_timestamp','unnest'])assert.doesNotMatch(metadata,new RegExp('(?<![A-Za-z0-9_.])'+name+'\\s*\\('),name+' must be pg_catalog-qualified');
 assert.match(metadata,/pg_catalog\.format_type/);assert.match(metadata,/pg_catalog\.pg_get_expr/);assert.doesNotMatch(metadata,/SELECT public\.b17ma_bind_admin\(/);
 assert.ok(after.indexOf(restore)<after.indexOf('SEALED_METADATA_DRIFT'));assert.ok(after.indexOf(restore)<after.indexOf('GRANT "b6_business_owner"'));
 assert.equal((after.match(/owner_approved_apply boolean := false/g)||[]).length,1);assert.match(after,/IF \(actual - 'observed_at' - 'transaction_read_only'\) IS DISTINCT FROM/);
 // This verifies the static safety boundaries only; no SQL parser/server or object function runs.
});
