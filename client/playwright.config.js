import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
 testDir:'./tests', fullyParallel:false, workers:1, timeout:30000,
 outputDir:'../artifacts/frontend',
 reporter:[['list'],['json',{outputFile:'../artifacts/frontend-results.json'}]],
 use:{baseURL:process.env.HOTCOLLECT_URL||'http://localhost:3000',headless:true,trace:'retain-on-failure'},
 projects:[{name:'desktop-chrome',use:{...devices['Desktop Chrome'],channel:'chrome'}},{name:'mobile-chrome',use:{...devices['Pixel 7'],channel:'chrome'}}]
});
