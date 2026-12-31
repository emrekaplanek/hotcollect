// Apply reviewed terminology without translating catalogue or user content.
const fs=require('node:fs'),path=require('node:path');const root=path.resolve(__dirname,'../..');const glossary=JSON.parse(fs.readFileSync(path.join(root,'localization/glossary.json')));
for(const dir of ['tr-TR','backend'])for(const file of fs.readdirSync(path.join(root,'localization',dir)).filter(f=>f.endsWith('.json')&&(dir!=='backend'||f==='tr-TR.json'))){const sourceFile=path.join(root,'localization',dir,file),targetFile=dir==='backend'?path.join(root,'localization/backend/en-US.json'):sourceFile.replace('/tr-TR/','/en-US/');const source=JSON.parse(fs.readFileSync(sourceFile)),target=JSON.parse(fs.readFileSync(targetFile));for(const[k,s]of Object.entries(source)){
 if(glossary[s])target[k]=glossary[s];
 else if(/^[a-z0-9_.:/-]+$/.test(s)||['English','Formula','Right','Left','App Store','Google Play','GBP','JPY','American Muscle','Le Mans','Hot Rod'].includes(s))target[k]=s;
 else target[k]=target[k].replace(/\bCartoned\b/g,'Carded').replace(/\bcartoned\b/g,'carded').replace(/\bcardboardless\b/gi,'loose').replace(/\bcartonless\b/gi,'loose').replace(/\bcardboard vehicles\b/gi,'carded vehicles').replace(/\bcondiment\b/gi,'condition');
 const tokens=v=>[...v.matchAll(/\{\{\w+\}\}/g)].map(x=>x[0]).sort().join('|');
 if(tokens(s)!==tokens(target[k]))throw new Error('Interpolation mismatch: '+k);
}fs.writeFileSync(targetFile,JSON.stringify(target,null,2)+'\n');}
