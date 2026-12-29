// Reuse an explicitly selected existing dependency tree; never install or fetch.
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
const allowed=/^(typescript|react(?:\/.*)?|react-test-renderer|lucide-react)$/
export async function resolve(specifier,context,nextResolve){
 try{return await nextResolve(specifier,context)}catch(error){
  if(error.code!=='ERR_MODULE_NOT_FOUND'||!allowed.test(specifier)||!process.env.FASTLINK_TEST_DEPENDENCIES)throw error
  const require=createRequire(path.join(process.env.FASTLINK_TEST_DEPENDENCIES,'../package.json'))
  return {url:pathToFileURL(require.resolve(specifier)).href,shortCircuit:true}
 }
}
