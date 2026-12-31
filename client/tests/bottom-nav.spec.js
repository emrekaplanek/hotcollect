import { test, expect } from '@playwright/test';
test('mobile navigation has five equal centered targets without overflow in both themes', async ({page}) => {
 await page.route('**/api/v1/**',r=>{
  const p=new URL(r.request().url()).pathname;
  return r.fulfill({json:p.endsWith('/session')?{authenticated:true,name:'Test',accountStatus:'Active'}:p.endsWith('/mine')?{generated:false,username:'test'}:p.endsWith('/lists')?[]:{items:[],total:0,totals:{}}});
 });
 for(const width of [320,390,768]) {
  await page.setViewportSize({width,height:850});
  await page.goto('/#catalog');
  const nav=page.getByRole('navigation',{name:'Mobil navigasyon'});
  await expect(nav).toBeVisible();
  await expect(nav.getByRole('link')).toHaveCount(5);
  for(const theme of ['light','dark']) {
   await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
   const bounds=await nav.boundingBox();
   const links=nav.getByRole('link');
   const rects=await links.evaluateAll(nodes=>nodes.map(n=>{
    const r=n.getBoundingClientRect(),i=n.querySelector('span').getBoundingClientRect(),t=n.querySelector('small').getBoundingClientRect();
    return {x:r.x,width:r.width,height:r.height,icon:i.x+i.width/2,text:t.x+t.width/2};
   }));
   for(const r of rects){
    expect(r.height).toBeGreaterThanOrEqual(44);
    expect(Math.abs(r.icon-(r.x+r.width/2))).toBeLessThan(1);
    expect(Math.abs(r.text-(r.x+r.width/2))).toBeLessThan(1);
    expect(Math.abs(r.width-rects[0].width)).toBeLessThan(1);
    expect(r.x).toBeGreaterThanOrEqual(bounds.x);
    expect(r.x+r.width).toBeLessThanOrEqual(bounds.x+bounds.width+1);
   }
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
 }
});
