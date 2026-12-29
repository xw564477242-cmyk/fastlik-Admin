// No emit, build, installation or network. Match existing compiler options.
const ts=require('typescript')
const path=require('node:path')
const deps=process.env.FASTLINK_TEST_DEPENDENCIES
if(!deps||!path.isAbsolute(deps))throw new Error('Explicit existing dependency directory required')
const config=ts.readConfigFile('tsconfig.app.json',ts.sys.readFile)
if(config.error)throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText,' '))
const parsed=ts.parseJsonConfigFileContent(config.config,ts.sys,process.cwd())
const roots=['src/authBoundary.ts','src/productionApi.ts','src/vite-env.d.ts',path.join(deps,'vite/client.d.ts')].map(file=>path.resolve(file))
const options={...parsed.options,noEmit:true,typeRoots:[path.join(deps,'@types')],types:[]}
const program=ts.createProgram(roots,options)
const errors=[...parsed.errors,...ts.getPreEmitDiagnostics(program)].map(item=>({code:item.code,file:item.file?.fileName,line:item.file&&item.start!=null?item.file.getLineAndCharacterOfPosition(item.start).line+1:null,message:ts.flattenDiagnosticMessageText(item.messageText,' ')}))
console.log(JSON.stringify({kind:'request-layer-noEmit-typecheck',typescript:ts.version,config:'tsconfig.app.json',entryFiles:roots,errors},null,2))
process.exitCode=errors.length?1:0
