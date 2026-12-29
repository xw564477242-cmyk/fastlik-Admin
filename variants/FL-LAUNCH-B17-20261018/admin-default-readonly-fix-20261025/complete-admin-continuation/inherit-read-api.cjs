const fs=require('node:fs'),path=require('node:path');const ts=require('./admin/node_modules/typescript');
function transfer(file,object,names){
 const p=path.join(__dirname,'admin/src',file),legacy=fs.readFileSync(path.join(__dirname,'historical-'+file),'utf8');let current=fs.readFileSync(p,'utf8');
 const parse=s=>ts.createSourceFile(file,s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
 function obj(ast){let found;function walk(n){if(ts.isVariableDeclaration(n)&&n.name.getText(ast)===object)found=n.initializer;ts.forEachChild(n,walk)}walk(ast);if(!found||!ts.isObjectLiteralExpression(found))throw Error('OBJECT_MISSING');return found}
 const old=parse(legacy),o=obj(old);
 for(const name of names){const ast=parse(current),n=obj(ast),from=o.properties.find(p=>p.name?.getText(old)===name);if(!from)throw Error('OLD_READ_METHOD_MISSING '+name);const existing=n.properties.find(p=>p.name?.getText(ast)===name);const text=from.getText(old);if(existing)current=current.slice(0,existing.getStart(ast))+text+current.slice(existing.end);else current=current.slice(0,n.end-1)+'  '+text+',\n'+current.slice(n.end-1)}
 fs.writeFileSync(p,current);
}
transfer('adminRoutes.ts','adminRoutes',['walletAccountHistory','walletAssetSummary']);
transfer('productionApi.ts','productionApi',['accounts','journals','trialBalance','walletAccountHistory','walletAssetSummary']);
console.log('ONLY_SELECTED_HISTORICAL_GET_ADAPTERS_TRANSFERRED');
