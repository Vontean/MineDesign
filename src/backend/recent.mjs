import fs from 'node:fs/promises';
import path from 'node:path';

// 最近打开的作品：只记 {kind, path, openedAt}，标题与项目在读取时按当前文件重新解析，改名或删除后不显示过期信息。
// 记录在本机数据目录，多个工作区共用一份，读取时由调用方按当前工作区过滤。
const LIMIT=20;
export function createRecent(file){
  let writing=Promise.resolve();
  async function read(){
    const data=await fs.readFile(file,'utf8').then(JSON.parse,()=>[]);
    return Array.isArray(data)?data.filter(r=>r&&typeof r.path==='string'&&typeof r.kind==='string'&&typeof r.openedAt==='string'):[];
  }
  // 同一作品只留最新一次，文件夹已不存在的记录顺手清掉；串行写入，避免并发打开互相覆盖
  function record({kind,path:dir},now=new Date().toISOString()){
    writing=writing.catch(()=>{}).then(async()=>{
      const others=(await read()).filter(r=>!(r.kind===kind&&r.path===dir));
      const alive=await Promise.all(others.map(r=>fs.access(r.path).then(()=>true,()=>false)));
      const next=[{kind,path:dir,openedAt:now},...others.filter((_,i)=>alive[i])].slice(0,LIMIT);
      await fs.mkdir(path.dirname(file),{recursive:true});
      await fs.writeFile(file,JSON.stringify(next,null,2));
    });
    return writing;
  }
  return {read,record};
}
