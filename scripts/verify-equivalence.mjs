import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// baseline 是重构前单独打包的 service；两次运行复用同一路径、重置夹具，比较外部响应。
// 两次运行共用一个临时数据目录（批注等），每次结束后清空，不写入开发或生产数据。
const baseline=process.argv[2];
if(!baseline)throw new Error('Usage: node scripts/verify-equivalence.mjs <baseline-service.mjs>');
const data=await fs.mkdtemp(path.join(os.tmpdir(),'mdn-equivalence-data-'));
process.env.MINEDESIGN_HOME=data;
const { startService, ROOT }=await import('../src/backend/service.mjs');
const previous=await import(pathToFileURL(path.resolve(baseline)));
const workspace=await fs.mkdtemp(path.join(os.tmpdir(),'mdn-equivalence-'));
async function observe(start){
  await fs.cp(path.join(ROOT,'tests/fixtures/studio'),path.join(workspace,'studio'),{recursive:true});
  await fs.cp(path.join(ROOT,'examples/design-system'),path.join(workspace,'system'),{recursive:true});
  const service=await start({workspace});
  const results={};
  const request=async(url,options)=>{const response=await fetch(url,options);return {status:response.status,type:response.headers.get('content-type'),body:await response.text()};};
  try{
    const doc=await service.open('studio');
    results.design={...doc,editorPath:'<grant>',editorUrl:'<origin>/<grant>'};
    results.check=await service.check('studio');
    const system=await service.open('system','design-system');
    results.system={...system,editorPath:'<grant>',editorUrl:'<origin>/<grant>'};
    results.systemCheck=await service.check('system','design-system');
    const listing=await fetch(new URL('_files.json',doc.editorUrl)).then(r=>r.json());
    results.listing=listing;
    const file='project/Main.dc.html';
    results.file=await request(new URL(file,doc.editorUrl));
    results.session=await request(new URL('__deck/session',doc.editorUrl));
    results.missing=await request(new URL('missing.txt',doc.editorUrl));
    const publish=(origin,files)=>request(new URL('__deck/publish',doc.editorUrl),{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({files})});
    const source=results.file.body;
    const files={[file]:{base64:Buffer.from(source+'\n<!-- equivalence -->').toString('base64'),contentType:'text/html',ifMatch:listing.files[file].sha256}};
    results.badOrigin=await publish('https://example.com',files);
    // 批注经 HTTP 线上协议观察：读取、保存与恢复共用 annotations action
    const api=(action,body)=>request(service.api+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    results.notes=await api('annotations',{id:doc.id,annotations:[{id:'equivalence-note',anchor:'Main.dc.html',text:'Check',label:'工作台'}]});
    results.notesRead=await request(service.api+'annotations?id='+doc.id);
    results.notesUnknown=await request(service.api+'annotations?id=unknown');
    results.notesInvalid=await api('annotations',{id:doc.id,annotations:'not-a-list'});
    results.restoreWithNotes=await api('annotations',{id:doc.id,annotations:[],restore:{id:'equivalence-note',version:'v'}});
    results.restoreMalformed=await api('annotations',{id:doc.id,restore:{id:'',version:'v'}});
    results.restoreUnresolved=await api('annotations',{id:doc.id,restore:{id:'equivalence-note',version:'v'}});
    results.resolve=await service.resolveFeedback('studio','design',['equivalence-note']);
    const resolvedAt=JSON.parse((await request(service.api+'annotations?id='+doc.id)).body)[0].resolvedAt;
    results.restoreStale=await api('annotations',{id:doc.id,restore:{id:'equivalence-note',version:'old',resolvedAt}});
    results.restore=await api('annotations',{id:doc.id,restore:{id:'equivalence-note',version:listing.ver,resolvedAt}});
    results.feedback=await service.prepareFeedback(doc.id);
    results.publish=await publish(service.origin,files);
    results.conflict=await publish(service.origin,files);
    results.stale=await service.prepareFeedback(doc.id);
    results.relay=await service.proxy({path:doc.editorPath+file});
    results.invalidProxy=await service.proxy({path:'/../../escape'}).catch(e=>e.message);
    results.escape=await service.open('..').catch(e=>e.message);
    results.httpError=await request(service.api+'unknown');
    results.invalidKind=await service.open('studio','other').catch(e=>e.message);
    await fs.writeFile(path.join(workspace,'asset.svg'),'<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>');
    results.asset=await service.importAsset('studio','asset.svg');
    results.systemAsset=await service.importAsset('system','asset.svg','design-system','Icons');
    results.invalidGroup=await service.importAsset('system','asset.svg','design-system','../escape').catch(e=>e.message);
    await fs.writeFile(path.join(workspace,'标.svg'),'<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"></svg>');
    await fs.writeFile(path.join(workspace,'face.woff2'),'wOF2');
    await fs.writeFile(path.join(workspace,'photo.avif'),'avif');
    results.systemAssetUnicode=await service.importAsset('system','标.svg','design-system','我的 图标');
    results.systemFont=await service.importAsset('system','face.woff2','design-system');
    results.designAvif=await service.importAsset('studio','photo.avif');
    results.systemAvif=await service.importAsset('system','photo.avif','design-system').catch(e=>e.message);
    results.missingAsset=await service.importAsset('studio','missing.png').catch(e=>e.code);
    results.events=await service.events({path:doc.editorPath+'__deck/events',after:-1,waitMs:0});
    results.invalidHost=await request(service.origin+'/',{headers:{Host:'example.com'}});
    results.systemFiles=await request(new URL('_files.json',system.editorUrl));
    return results;
  }finally{
    await service.close();
    await fs.rm(path.join(data,'annotations'),{recursive:true,force:true});
    await fs.rm(path.join(workspace,'studio'),{recursive:true,force:true});
    await fs.rm(path.join(workspace,'system'),{recursive:true,force:true});
  }
}
try{
  const before=await observe(previous.startService),after=await observe(startService);
  for(const key of Object.keys(before))assert.deepEqual(after[key],before[key],key+' changed');
  console.log(`Equivalent: ${Object.keys(before).length} observable responses (only process grant and origin normalized).`);
}finally{await fs.rm(workspace,{recursive:true,force:true});await fs.rm(data,{recursive:true,force:true});}
