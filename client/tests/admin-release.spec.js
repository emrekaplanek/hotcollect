import {test, expect} from '@playwright/test';
async function setup(page, release) {
  await page.route('**/api/v1/**', r => {
    const path=new URL(r.request().url()).pathname.replace('/api/v1','');
    let data={items:[],total:0,hasMore:false};
    if(path==='/session')data={authenticated:true,admin:true,owner:false,name:'Test',accountStatus:'Active',permissions:['UsersRead']};
    else if(path==='/community/mine')data={generated:false,username:'tester'};
    else if(path==='/notifications'||path==='/lists')data=[];
    else if(path==='/admin/release')data=release;
    return r.fulfill({json:data});
  });
}
test('admin release banner shows the deployed environment, version and dates in both languages and themes',async({page})=>{
  await setup(page,{version:'1.0.0',revision:'abcdef1234567890',stage:'production',builtAt:'2027-01-01T10:00:00Z',deployedAt:'2027-01-01T11:00:00Z'});
  await page.goto('/tr/app#admin');
  const banner=page.locator('.admin-release');
  await expect(banner).toContainText('Yayın bilgileri');await expect(banner).toContainText('1.0.0');await expect(banner).toContainText('abcdef1');await expect(banner).toContainText('Canlı');
  await expect(banner.locator('time')).toHaveCount(2);
  await expect(banner.locator('time').first()).toHaveAttribute('datetime','2027-01-01T11:00:00Z');
  for(const theme of ['light','dark']) {await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
  await page.goto('/en/app#admin');await expect(banner).toContainText('Release information');await expect(banner).toContainText('Production');
});
test('missing publication metadata is shown honestly and test is distinct from production',async({page})=>{
  await setup(page,{version:'1.0.0',revision:null,stage:'test',builtAt:null,deployedAt:null});await page.goto('/tr/app#admin');
  const banner=page.locator('.admin-release');await expect(banner).toContainText('Test');await expect(banner).toContainText('Bilgi yok');await expect(banner.locator('time')).toHaveCount(0);
});
