import {test,expect} from '@playwright/test';
async function backend(page, saved=null){
 let preference={locale:saved,localeVersion:0};const writes=[],calls=[];
 await page.route('**/api/v1/**',r=>{
  const req=r.request(),u=new URL(req.url()),p=u.pathname;calls.push({path:p,headers:req.headers()});
  if(p.endsWith('/preferences/locale')){
   if(req.method()==='PUT'){const b=req.postDataJSON();writes.push(b);preference={locale:b.culture,localeVersion:preference.localeVersion+1};}
   return r.fulfill({json:preference});
  }
  let data={items:[],total:0,totals:{},hasMore:false};
  if(p.endsWith('/session'))data={authenticated:true,name:'Test',accountStatus:'Active',...preference};
  else if(p.endsWith('/community/mine'))data={generated:false,username:'tester'};
  else if(p.endsWith('/lists'))data=[];
  else if(p.endsWith('/catalog/facets'))data={oem:[],release_year:[],series_name:[],body_color:[],segment:[],rarity:[]};
  else if(p.endsWith('/notifications'))data=[];
  return r.fulfill({json:data});
 });return {writes,calls,setPreference:value=>{preference=value;}};
}
test('switches language in place, preserving a catalog search and persists the preference',async({page})=>{
 const api=await backend(page);
 await page.goto('/#catalog');
 const search=page.locator('main .search-field input').first();
 await expect(page.getByRole('heading',{name:'Katalog',exact:true})).toBeVisible();
 await search.fill('Nissan');
 const inputsBefore=await search.evaluate(el=>{window.__localeSearch=el;return true;});
 await page.getByRole('combobox',{name:'Dil',exact:true}).first().selectOption('en-US');
 await expect(page.getByRole('heading',{name:'Catalog',exact:true})).toBeVisible();
 await expect(search).toHaveValue('Nissan');
 expect(await search.evaluate(el=>el===window.__localeSearch)).toBe(true);
 await expect.poll(()=>api.writes.length).toBe(1);
 expect(api.writes[0]).toEqual({culture:'en-US',version:0});
 await expect(page).toHaveURL(/\/en\/app#catalog/);
 expect(await page.evaluate(()=>localStorage.getItem('hotcollect-locale'))).toBe('en-US');
 expect(await page.locator('html').getAttribute('lang')).toBe('en-US');
 await page.reload();
 await expect(page.getByRole('heading',{name:'Catalog',exact:true})).toBeVisible();
 expect(api.calls.some(c=>c.path.endsWith('/catalog')&&c.headers['accept-language']==='en-US')).toBe(true);
});
test('direct language URL overrides a saved preference; changing language keeps the current route',async({page})=>{
 await backend(page,'tr-TR');
 await page.goto('/en/app#catalog');
 await expect(page.getByRole('heading',{name:'Catalog',exact:true})).toBeVisible();
 await page.getByRole('combobox',{name:'Language',exact:true}).first().selectOption('tr-TR');
 await expect(page.getByRole('heading',{name:'Katalog',exact:true})).toBeVisible();
 await expect(page).toHaveURL(/\/tr\/app#catalog/);
});
test('mobile layouts remain within the viewport in both languages and themes',async({page})=>{
 await backend(page);await page.setViewportSize({width:320,height:850});await page.goto('/#catalog');
 for(const language of ['en-US','tr-TR']){
  await page.locator('.language-picker select').first().selectOption(language);
  for(const theme of ['light','dark']){
   await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
   await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
 }
});

test('a newer account preference is applied on focus without writing it back',async({page})=>{
 const api=await backend(page);await page.goto('/#catalog');
 await expect(page.getByRole('heading',{name:'Katalog',exact:true})).toBeVisible();
 api.setPreference({locale:'en-US',localeVersion:2});
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect(page.getByRole('heading',{name:'Catalog',exact:true})).toBeVisible();
 expect(api.writes).toHaveLength(0);
});
test('a visitor preference is kept locally without an account write',async({page})=>{
 const writes=[];
 await page.route('**/api/v1/**',r=>{
  const p=new URL(r.request().url()).pathname;
  if(r.request().method()==='PUT')writes.push(p);
  return r.fulfill({json:p.endsWith('/session')?{authenticated:false,google:true}:{items:[]}});
 });
 await page.goto('/');
 await page.locator('.language-picker select').first().selectOption('en-US');
 await expect(page.locator('html')).toHaveAttribute('lang','en-US');
 await page.reload();
 await expect(page.locator('html')).toHaveAttribute('lang','en-US');
 expect(writes).toHaveLength(0);
});

test('English landing localizes feature cards and keeps the selected language after Google login',async({page})=>{
 await page.route('**/api/v1/**',r=>r.fulfill({json:new URL(r.request().url()).pathname.endsWith('/session')?{authenticated:false,google:true}:{items:[]}}));
 await page.goto('/en/app');
 await expect(page.locator('html')).toHaveAttribute('lang','en-US');
 await expect(page.locator('.landing-feature').first().getByRole('heading')).toHaveText('Catalog search');
 const login=page.locator('a[href^="/auth/google"]').first();
 await expect(login).toHaveAttribute('href','/auth/google?returnUrl=%2Fen%2Fapp');
});


test('compact language picker shows TR or EN with an accessible language control',async({page})=>{
 await backend(page);await page.goto('/#catalog');
 const picker=page.locator('.language-picker').first(),select=picker.locator('select');
 await expect(select).toHaveAccessibleName('Dil');
 expect(await select.evaluate(el=>el.selectedOptions[0].textContent.trim())).toBe('TR');
 const box=await select.boundingBox();expect(box.width).toBeLessThanOrEqual(90);expect(box.height).toBeGreaterThanOrEqual(44);
 await expect(picker.locator('.language-picker-globe')).toBeVisible();
 await select.selectOption('en-US');
 await expect(select).toHaveAccessibleName('Language');
 expect(await select.evaluate(el=>el.selectedOptions[0].textContent.trim())).toBe('EN');
});

test('loose scan guide shows the underside example instead of the side profile without starting analysis',async({page})=>{
 const api=await backend(page);await page.goto('/#scan');
 await page.locator('.scan-type').nth(1).getByRole('button',{name:'Galeriden Yükle',exact:true}).click();
 const guide=page.getByRole('dialog',{name:'Kartonetsiz Çekim Rehberi'});
 await expect(guide).toBeVisible();
 const example=guide.locator('.scan-side-example [data-type="Base"] img');
 await example.scrollIntoViewIfNeeded();
 await expect(example).toHaveAttribute('alt','Aracın alt yüzünü ve taban yazılarını gösteren tarama örneği');
 await expect.poll(()=>example.evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
 await expect(guide.locator('.scan-side-example [data-type="Side"]')).toHaveCount(0);
 await expect(guide).toContainText('Alt görünüm örneği');
 expect(api.calls.filter(c=>c.path.endsWith('/analyses'))).toHaveLength(0);
});
