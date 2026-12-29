import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
export default defineConfig({base:'/',plugins:[react()],
 cacheDir:path.resolve(import.meta.dirname,'../vite-cache'),
 server:{host:'127.0.0.1',port:5177,strictPort:true,hmr:false,open:false,cors:false,
  headers:{'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'"},
  fs:{strict:true,allow:[path.resolve(import.meta.dirname),'/__FASTLINK_LOCAL_ONLY__/Developer/FastLink/fastlik-Admin/node_modules'],deny:['.env*','**/.git/**','**/private*/**','**/backend/**']},
  proxy:{'/api':{target:'http://127.0.0.1:4317',changeOrigin:false,ws:false}}},
 preview:{host:'127.0.0.1',port:5177,strictPort:true},logLevel:'warn'})
