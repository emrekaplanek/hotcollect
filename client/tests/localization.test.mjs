import {test} from 'node:test';import assert from 'node:assert/strict';
import {browserLanguage,normalizeLanguage,messageKey} from '../../localization/core.js';
import {metadataLabel,setContentTranslations} from '../../localization/metadata.js';
import {publishLocale,localNumber,localDate,localRelative,getCulture} from '../src/locale.js';
test('language resolution normalizes supported regions and falls back to English',()=>{
 assert.equal(normalizeLanguage('tr'),'tr-TR');assert.equal(normalizeLanguage('en-GB'),'en-US');assert.equal(normalizeLanguage('de'),null);
 assert.equal(browserLanguage(['de-DE','tr-TR']),'tr-TR');assert.equal(browserLanguage(['de-DE']),'en-US');
 assert.equal(messageKey('Araç Tara'),'m_9f0fbc9c');
});
test('formats use the chosen locale independently of currency',()=>{
 publishLocale('tr-TR');assert.equal(localNumber(1234.5),'1.234,5');assert.match(localNumber(2,{style:'currency',currency:'USD'}),/2,00/);
 publishLocale('en-US');assert.equal(localNumber(1234.5),'1,234.5');assert.match(localNumber(2,{style:'currency',currency:'TRY'}),/2\.00/);
 assert.equal(localDate('2026-12-31T12:00:00Z',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'UTC'}),'12/31/2026');assert.equal(localRelative(-1,'day'),'yesterday');
});
test('metadata labels preserve source identity, unknown and empty values',()=>{
 assert.equal(metadataLabel('color','Red','tr-TR'),'Kırmızı');assert.equal(metadataLabel('color',null,'en-US'),null);assert.equal(metadataLabel('color','','tr-TR'),'');
 assert.equal(metadataLabel('color','Metalflake Special','tr-TR'),'Metalflake Special');assert.equal(metadataLabel('series','HW J-Imports','tr-TR'),'HW J-Imports');
 setContentTranslations([{kind:'color',key:'Red',title:'Kırmızı özel'}]);assert.equal(metadataLabel('color','Red','tr-TR'),'Kırmızı özel');setContentTranslations();
});

test('plural forms follow the active language',async()=>{
 const {default:i18next}=await import('i18next');
 const {readFileSync}=await import('node:fs');
 const read=code=>JSON.parse(readFileSync(new URL('../../localization/'+code+'/common.json',import.meta.url)));
 const instance=i18next.createInstance();await instance.init({lng:'en-US',fallbackLng:'en-US',keySeparator:false,resources:{'en-US':{translation:read('en-US')},'tr-TR':{translation:read('tr-TR')}}});
 assert.equal(instance.t('count.vehicles',{count:1}),'1 vehicle');assert.equal(instance.t('count.vehicles',{count:5}),'5 vehicles');
 await instance.changeLanguage('tr-TR');assert.equal(instance.t('count.vehicles',{count:5}),'5 araç');
});

test('static UI aliases never change unknown catalogue or member text',async()=>{
 const {legacyMessageKey}=await import('../../localization/legacy.js');
 const data={common:{label:'My collection'}};
 assert.equal(legacyMessageKey(data,'My collection'),'common:label');
 assert.equal(legacyMessageKey(data,'Nissan Skyline GT-R (R34)'),null);
 assert.equal(legacyMessageKey(data,'My custom garage note'),null);
});

test('dynamic label dictionaries read every page without touching catalogue data',async()=>{
 const {readContentPages}=await import('../../localization/content.js');const calls=[];
 const rows=await readContentPages(async page=>{calls.push(page);return {items:[{kind:'color',key:'color'+page,title:'label'}],hasMore:page<3};});
 assert.deepEqual(calls,[1,2,3]);assert.equal(rows.length,3);
 await assert.rejects(readContentPages(async()=>({items:'invalid'})),/Invalid localization/);
});

test('only unchanged system list names are localized, never member-created names',async()=>{
 const {systemListKey}=await import('../../localization/core.js');
 assert.equal(systemListKey({kind:'wishlist',name:'Almak İstediklerim'}),'m_6a4ea07a');
 assert.equal(systemListKey({kind:'selling',name:'Satmayı Planladıklarım'}),'lists.default.selling');
 assert.equal(systemListKey({kind:null,name:'Almak İstediklerim'}),null);
 assert.equal(systemListKey({kind:'wishlist',name:'Porsche Collection'}),null);
});

test('percent placement and decimal separators follow the locale',async()=>{
 const {percentText}=await import('../../localization/core.js');
 assert.equal(percentText(25.5,'tr-TR'),'%25,5');assert.equal(percentText(25.5,'en-US'),'25.5%');
});
