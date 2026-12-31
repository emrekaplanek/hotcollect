// Read-only checks. Never edits application code, catalogue data or translation resources.
const fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'../..');process.chdir(root);
const req=createRequire(path.join(root,'client/package.json')),parser=req('@babel/parser'),traverse=req('@babel/traverse').default;
const manifest=JSON.parse(fs.readFileSync('localization/manifest.json')),errors=[],hardcoded=[],used=new Set(),raw=new Set();
const key=v=>{let h=2166136261;for(let i=0;i<v.length;i++){h^=v.charCodeAt(i);h=Math.imul(h,16777619)}return 'm_'+(h>>>0).toString(16).padStart(8,'0')};
const attrs=new Set(['title','subtitle','label','description','placeholder','alt','aria-label','aria-description','hint','text','empty','submit','action','message','accessibilityLabel','accessibilityHint','emptyText','submitText','backLabel']);
for(const dir of ['client/src','mobile/src','localization'])for(const name of fs.readdirSync(dir,{recursive:true}).filter(x=>/\.(jsx?|tsx?)$/.test(x)&&!x.endsWith('.d.ts'))){const file=dir+'/'+name,s=fs.readFileSync(file,'utf8');let ast;try{ast=parser.parse(s,{sourceType:'module',plugins:file.endsWith('.ts')?['typescript']:file.endsWith('.tsx')?['jsx','typescript']:['jsx']});}catch(e){errors.push(file+': '+e.message);continue;}
 const localeImplementation=/(?:i18n|locale|public|site|analytics)/.test(file);
 traverse(ast,{CallExpression(p){if(!['_t','t','_ui','ui'].includes(p.node.callee?.name))return;
 const uiCall=['_ui','ui'].includes(p.node.callee.name); const badAttribute=p.findParent(x=>x.isJSXAttribute()); if(uiCall){if(badAttribute&&['key','value','id','name','className','href','src','style','testID'].includes(badAttribute.node.name.name))errors.push(file+': translated functional attribute '+badAttribute.node.name.name);return;}const k=p.node.arguments[0];if(k?.type!=='StringLiteral')return;used.add(k.value);if(!manifest.keys[k.value])errors.push(file+': unknown translation key '+k.value);
 const attr=p.findParent(x=>x.isJSXAttribute());if(attr&&['className','style','src','sizes','href','value','testID'].includes(attr.node.name.name))errors.push(file+': translated functional attribute '+attr.node.name.name);
 },StringLiteral(p){const qualified=p.node.value.match(/^([a-z]+):(m_[0-9a-f]{8})$/);if(qualified&&manifest.keys[qualified[2]])used.add(qualified[2]); if(manifest.keys[p.node.value])used.add(p.node.value);else if(/^m_[0-9a-f]{8}$/.test(p.node.value)&&p.findParent(q=>q.isCallExpression()&&["t","_t"].includes(q.node.callee?.name)))errors.push(file+": unknown translation key "+p.node.value); raw.add(key(p.node.value));if(localeImplementation)return;
 const visible=p.findParent(q=>q.isJSXExpressionContainer());const attr=p.findParent(q=>q.isJSXAttribute());
 if(visible&&(!attr||attrs.has(attr.node.name.name))&&/[çğıöşüÇĞİÖŞÜ]/.test(p.node.value)&&p.node.value!=="Türkçe"&&!p.findParent(q=>q.isCallExpression()&&["t","_t","ui","_ui"].includes(q.node.callee?.name)))hardcoded.push({file,line:p.node.loc.start.line,kind:"visible expression"});
 const parent=p.parent;if(parent.type==='JSXAttribute'&&attrs.has(parent.name.name)&&/[çğıöşüÇĞİÖŞÜ]/.test(p.node.value))hardcoded.push({file,line:p.node.loc.start.line,kind:parent.name.name});},JSXText(p){if(!localeImplementation&&/[çğıöşüÇĞİÖŞÜ]/.test(p.node.value))hardcoded.push({file,line:p.node.loc.start.line,kind:'visible text'});}});
}
const english={};
for(const ns of manifest.namespaces){const dictionaries={};for(const language of ['tr-TR','en-US']){const filename=`localization/${language}/${ns}.json`;if(!fs.existsSync(filename)){errors.push('Missing namespace '+filename);continue}const data=JSON.parse(fs.readFileSync(filename));dictionaries[language]=data;for(const[k,v]of Object.entries(data)){if(typeof v!=='string'||!v.trim())errors.push(filename+': empty translation '+k);if(language==='en-US'){english[k]=v;if(/[çğıöşüÇĞİÖŞÜ]/.test(v)&&v!=='Türkçe')errors.push(filename+': untranslated Turkish text '+k);}}}
 const tr=dictionaries['tr-TR']||{},en=dictionaries['en-US']||{};const tokens=v=>[...String(v).matchAll(/\{\{\w+\}\}/g)].map(x=>x[0]).sort().join('|');for(const k of new Set([...Object.keys(tr),...Object.keys(en)])){if(!(k in tr)||!(k in en))errors.push(ns+': missing key '+k);else if(tokens(tr[k])!==tokens(en[k]))errors.push(ns+': interpolation mismatch '+k);}}
for(const[k,ns]of Object.entries(manifest.keys))if(!(k in english))errors.push('Manifest key has no English fallback: '+k);
const backendTR=JSON.parse(fs.readFileSync('localization/backend/tr-TR.json')),backendEN=JSON.parse(fs.readFileSync('localization/backend/en-US.json'));
for(const k of new Set([...Object.keys(backendTR),...Object.keys(backendEN)]))if(!(k in backendTR)||!(k in backendEN))errors.push('Backend missing translation: '+k);
for(const name of fs.readdirSync('src/HotCollect.Api',{recursive:true}).filter(n=>n.endsWith('.cs')&&!/(?:^|\/)(?:bin|obj)\//.test(n))){
 const file='src/HotCollect.Api/'+name,source=fs.readFileSync(file,'utf8');
 for(const match of source.matchAll(/new AppError\(\s*\d+\s*,\s*"((?:\\.|[^"\\])*)"/g)){
  const message=match[1].replace(/\\"/g,'"');
  if(!(message in backendEN))errors.push(file+': missing backend error translation');
 }
}
const unused=Object.keys(manifest.keys).filter(k=>!used.has(k)&&!raw.has(k));
const report={keys:Object.keys(manifest.keys).length,namespaces:manifest.namespaces.length,languages:['tr-TR','en-US'],errors,hardcoded,unused};
if(process.argv.includes('--json'))console.log(JSON.stringify(report,null,2));else{console.log(`Localization: ${report.keys} keys, ${report.namespaces} namespaces, ${errors.length} errors, ${hardcoded.length} hardcoded UI literals, ${unused.length} potentially unused keys.`);for(const e of errors)console.error(e);for(const h of hardcoded)console.error(`${h.file}:${h.line}: hardcoded ${h.kind}`);}
process.exitCode=errors.length||hardcoded.length?1:0;
