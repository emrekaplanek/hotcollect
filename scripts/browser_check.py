"""Exercises real browser-local demo; does not bypass or simulate Google authentication."""
import base64,json,os,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.environ.get('HOTCOLLECT_URL','http://127.0.0.1:3000')
shots=Path('/tmp/hotcollect-checks');shots.mkdir(exist_ok=True)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1440,'height':1000});errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(BASE);expect(page.get_by_role('heading',name='Her küçük araç, büyük bir tutku.')).to_be_visible()
 page.screenshot(path=str(shots/'desktop.png'),full_page=True)
 for width in [390,768]:
  page.set_viewport_size({'width':width,'height':844});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),f'Overflow at {width}'
  page.screenshot(path=str(shots/f'mobile-{width}.png'),full_page=True)
 page.set_viewport_size({'width':1440,'height':1000});expect(page.get_by_role('button',name='Google ile giriş')).to_have_count(0)
 expect(page.get_by_text('Yerel mod.',exact=True)).to_be_visible()
 page.get_by_role('button',name='Elle ekle',exact=True).click();page.get_by_label('Model adı',exact=True).fill('Test Porsche');page.get_by_label('Adet',exact=True).fill('2');page.get_by_role('button',name='Onayla ve kaydet').click();expect(page.get_by_role('dialog')).to_have_count(0)
 def stored():return page.evaluate('JSON.parse(localStorage.getItem("hotcollect-demo"))')
 assert len(stored()['cars'])==4 and stored()['cars'][0]['quantity']==2
 page.reload();expect(page.get_by_text('Yerel mod.',exact=True)).to_be_visible();assert len(stored()['cars'])==4
 page.get_by_role('button',name='Yeni liste',exact=True).click();page.get_by_label('Liste adı',exact=True).fill('Porsche rafım');page.get_by_role('button',name='Listeyi oluştur').click();expect(page.get_by_role('dialog')).to_have_count(0)
 page.get_by_role('button',name='Araç ekle',exact=True).click();page.get_by_label('Model adı',exact=True).fill('Test Porsche');page.get_by_role('button',name='Onayla ve kaydet').click();expect(page.get_by_role('heading',name='Bu parça garajında var.')).to_be_visible();page.get_by_role('button',name='Adede ekle').click();expect(page.get_by_role('dialog')).to_have_count(0)
 car=next(c for c in stored()['cars'] if c['name']=='Test Porsche');assert car['quantity']==3 and 'Porsche rafım' in car['lists']
 page.get_by_role('button',name='Düzenle / Listeye ekle').click();page.get_by_label('Kondisyon',exact=True).select_option('worn');page.get_by_label('Araç fotoğrafı',exact=False).set_input_files({'name':'car.png','mimeType':'image/png','buffer':base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=')});page.get_by_role('button',name='Onayla ve kaydet').click();expect(page.get_by_role('dialog')).to_have_count(0)
 car=next(c for c in stored()['cars'] if c['name']=='Test Porsche');assert car['condition']=='worn' and car['photo'].startswith('data:image/png;')
 page.get_by_role('textbox',name='Araç ara').fill('bulunmayan');expect(page.get_by_role('heading',name='Aradığın parça burada yok.')).to_be_visible();page.get_by_role('textbox',name='Araç ara').fill('Test Porsche')
 with page.expect_download() as d:page.get_by_role('button',name='CSV',exact=True).click()
 assert d.value.suggested_filename=='hotcollect.csv'
 page.screenshot(path=str(shots/'collection.png'),full_page=True)
 page.get_by_role('button',name='Liste adını değiştir').click();page.get_by_label('Liste adı',exact=True).fill('Yeni raf');page.get_by_role('button',name='Adı güncelle').click();expect(page.get_by_role('dialog')).to_have_count(0);assert 'Yeni raf' in stored()['lists']
 page.get_by_role('button',name='Listeyi kaldır',exact=True).click();page.get_by_role('dialog').get_by_role('button',name='Listeyi kaldır',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);assert 'Yeni raf' not in stored()['lists'] and len(stored()['cars'])==4
 page.get_by_role('button',name=re.compile('^Koleksiyonum')).click();page.get_by_role('textbox',name='Araç ara').fill('Test Porsche');page.get_by_role('button',name='Aracı sil',exact=True).click();page.get_by_role('button',name='Kaydı sil',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);assert len(stored()['cars'])==3
 backup={'lists':['Koleksiyonum'],'cars':[{'id':'restored','name':'Restored Car','quantity':1,'lists':['Koleksiyonum']}]}
 page.locator('.importLabel input').set_input_files({'name':'backup.json','mimeType':'application/json','buffer':json.dumps(backup).encode()});page.get_by_role('button',name='İçe aktar',exact=True).click();expect(page.get_by_role('dialog')).to_have_count(0);assert any(c['id']=='restored' for c in stored()['cars'])
 assert not errors,errors;browser.close()
 print('PASS: responsive desktop/mobile, real local demo, persistence, create/edit/delete, photo attachment, lists/rename/delete, duplicate merge, search, CSV export and JSON restore.')
