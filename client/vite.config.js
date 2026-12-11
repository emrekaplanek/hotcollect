import { defineConfig } from 'vite';
export default defineConfig({build:{outDir:'../src/HotCollect.Api/wwwroot',emptyOutDir:true},server:{proxy:{'/api':'http://localhost:3000','/auth':'http://localhost:3000','/signin-google':'http://localhost:3000'}}});
