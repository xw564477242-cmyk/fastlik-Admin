import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'vite'
import react from '@vitejs/plugin-react'
const root=path.dirname(fileURLToPath(import.meta.url))
await build({root,configFile:false,envDir:false,cacheDir:path.join(root,'.cache-offline'),base:'/',plugins:[react()],define:{
 'import.meta.env.VITE_FASTLINK_API_URL':JSON.stringify('/api'),
 'import.meta.env.VITE_FASTLINK_ENVIRONMENT':JSON.stringify('TEST'),
 'import.meta.env.VITE_FASTLINK_BUILD_SHA':JSON.stringify('e1868a60ce2ecc518624552bcba67b5ed4f2d262'),
 'import.meta.env.VITE_FASTLINK_CANDIDATE_ID':JSON.stringify('FL-LAUNCH-B17-20261025-fulladmin-offline'),
 'import.meta.env.VITE_FASTLINK_PREVIEW_MODE':JSON.stringify('READ_ONLY'),
},build:{outDir:path.join(root,'build-offline'),emptyOutDir:false,sourcemap:false,manifest:true}})
