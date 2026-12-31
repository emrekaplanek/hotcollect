import { defineConfig, devices } from '@playwright/test';
const baseURL=process.env.HOTCOLLECT_URL||'http://localhost:3000';
// Everything allowed but Google: the cookie banner has its own tests and must not cover the other screens.
const answered={cookies:[{name:'hotcollect.consent',value:'1.0.0.1',domain:new URL(baseURL).hostname,path:'/',expires:-1,httpOnly:false,secure:false,sameSite:'Lax'}],origins:[]};
export default defineConfig({
 testDir:'./tests', fullyParallel:false, workers:1, timeout:30000,
 outputDir:'../artifacts/frontend',
 reporter:[['list'],['json',{outputFile:'../artifacts/frontend-results.json'}]],
 use:{locale:"tr-TR",baseURL,storageState:answered,headless:true,trace:'retain-on-failure'},
 projects:[{name:'desktop-chrome',use:{...devices['Desktop Chrome'],channel:'chrome'}},{name:'mobile-chrome',use:{...devices['Pixel 7'],channel:'chrome'}}]
});
