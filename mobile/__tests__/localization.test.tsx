import React,{Suspense} from 'react';
import {act,fireEvent,waitFor} from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {changeLanguage,i18n} from '@/lib/i18n';
import {getCulture,t,ui} from '@/lib/locale-core';
import {InstanceForm} from '@/ui/forms';
import {base,fakeBackend,show} from './helpers';
afterEach(async()=>{await act(async()=>changeLanguage('tr-TR',false,false));});
test('switching language preserves unsaved copy details and currency',async()=>{
 const backend=fakeBackend({...base,'PUT /preferences/locale':{locale:'en-US',localeVersion:1}});
 const submit=jest.fn();
 const view=await show(<Suspense fallback={null}><InstanceForm initial={{currency:'USD'}} busy={false} submit={submit}/></Suspense>);
 const notes=await view.findByLabelText('Kişisel not');
 fireEvent.changeText(notes,'Koleksiyonum');
 fireEvent.changeText(view.getByLabelText('Alış fiyatı'),'1,234');
 await act(async()=>changeLanguage('en-US'));
 expect(getCulture()).toBe('en-US');
 expect(view.getByLabelText('Personal note').props.value).toBe('Koleksiyonum');
 fireEvent.press(view.getByText('Save'));
 expect(submit).toHaveBeenCalledWith(expect.objectContaining({currency:'USD',notes:'Koleksiyonum',purchasePrice:1.234}));
 expect(AsyncStorage.setItem).toHaveBeenCalledWith('hotcollect-locale','en-US');
 expect(backend.sent('PUT','/preferences/locale')).toHaveLength(1);
},15000);
test('missing Turkish strings fall back to English without translating official names',async()=>{
 fakeBackend(base);await act(async()=>changeLanguage('tr-TR',false,false));
 const old=i18n.getResource('tr-TR','common','m_6ec6d0bb');
 delete i18n.getResourceBundle('tr-TR','common').m_6ec6d0bb;
 expect(t('m_6ec6d0bb')).toBe('My collection');
 expect(ui('Nissan Skyline GT-R (R34)')).toBe('Nissan Skyline GT-R (R34)');
 expect(ui('HW J-Imports')).toBe('HW J-Imports');
 i18n.addResource('tr-TR','common','m_6ec6d0bb',old);
});

test('price entry respects regional separators without changing currencies',()=>{
 const {parsePrice}=require('@/lib/tools');
 expect(parsePrice('1,234.50','en-US')).toBe(1234.5);expect(parsePrice('1.234,50','tr-TR')).toBe(1234.5);
 expect(parsePrice('1,234','en-US')).toBe(1234);expect(parsePrice('1,234','tr-TR')).toBe(1.234);
 expect(parsePrice('1.234','en-US')).toBe(1.234);expect(parsePrice('1.234','tr-TR')).toBe(1234);
});

test('catalogue and member option labels are displayed verbatim even when they match a UI phrase',async()=>{
 const {Select}=require('@/ui/kit');fakeBackend(base);
 const view=await show(<Select label="Selection" options={[{value:'original',label:'My collection'}]} value="original" onChange={()=>{}}/>);
 expect(view.getByText('My collection')).toBeTruthy();
 await act(async()=>changeLanguage('en-US',false));
 expect(view.getByText('My collection')).toBeTruthy();
});

test('an administrator edits a content translation using stable kind and culture values',async()=>{
 const Screen=require('@/app/admin/localization').default;
 const api=fakeBackend({...base,'GET /session':{...base['GET /session'],admin:true,permissions:['SettingsManage']},'GET /admin/localization':{items:[],hasMore:false},'PUT /admin/localization':null});
 const view=await show(<Screen/>);
 fireEvent.press(view.getByText('Yeni içerik'));
 fireEvent.changeText(view.getByLabelText('Kaynak anahtarı'),'Custom Red');
 fireEvent.changeText(view.getByLabelText('Çeviri metni'),'Custom red');
 fireEvent.press(view.getByText('Kaydet'));
 await waitFor(()=>expect(api.sent('PUT','/admin/localization')).toHaveLength(1));
 expect(api.sent('PUT','/admin/localization')[0].body).toMatchObject({kind:'color',culture:'en-US',key:'Custom Red',title:'Custom red',version:0});
});


test('compact native language picker displays TR and changes to EN from its language menu',async()=>{
 const {Alert}=require('react-native');const {LanguagePicker}=require('@/lib/i18n');
 fakeBackend({...base,'PUT /preferences/locale':{locale:'en-US',localeVersion:1}});
 const alert=jest.spyOn(Alert,'alert');
 try {
  const view=await show(<LanguagePicker color="#1c1f24"/>);
  expect(view.getByText('TR')).toBeTruthy();fireEvent.press(view.getByLabelText('Dil'));
  const actions=alert.mock.calls.at(-1)![2] as {text:string;onPress?:()=>void}[];
  await act(async()=>actions.find(a=>a.text==='English')!.onPress!());
  await waitFor(()=>expect(view.getByText('EN')).toBeTruthy());
 } finally {alert.mockRestore();}
});

test('loose guide replaces the extra side example with underside guidance and uses it for the base angle',async()=>{
 const {Guide}=require('@/screens/scan-guide');fakeBackend(base);
 const first=await show(<Guide type="Loose" angle="Front" close={()=>{}} complete={()=>{}}/>);
 expect(first.getByText('Alt görünüm örneği · Model adı ve taban kodları net görünsün.')).toBeTruthy();
 expect(first.queryByText('Yan detay örneği · İlk çekimde ön çapraz açıyı kullan.')).toBeNull();
 first.unmount();
 const baseView=await show(<Guide type="Loose" angle="Base" close={()=>{}} complete={()=>{}}/>);
 expect(baseView.getByText('Alt yüzeyin tamamı ve taban yazıları net görünüyor.')).toBeTruthy();
 expect(baseView.getByText(/Aracı ters çevir; kamerayı alt yüzeye paralel tut\./)).toBeTruthy();
});
