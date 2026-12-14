import { defineConfig } from 'vite';
const apiProxy = { target:'http://localhost:3000', changeOrigin:true,
 configure(proxy){proxy.on('proxyReq',req=>{if(req.getHeader('origin'))req.setHeader('origin','http://localhost:3000');});} };
export default defineConfig({build:{outDir:'../src/HotCollect.Api/wwwroot',emptyOutDir:true},server:{proxy:{'/api':apiProxy,'/auth':apiProxy,'/signin-google':apiProxy}}});
