import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { startService } from '../src/backend/service.mjs';

// 开始页的两个后端能力：最近打开的作品，以及用户在系统选择器里选定位置后解析成作品并打开
async function setup(choose){
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'minedesign-start-'));
  const workspace=path.join(tmp,'workspace');
  await fs.mkdir(path.join(workspace,'notes'),{recursive:true});
  await fs.cp(path.join(import.meta.dirname,'fixtures/studio'),path.join(workspace,'board/studio'),{recursive:true});
  await fs.writeFile(path.join(workspace,'board/project.json'),JSON.stringify({name:'Board',files:[{kind:'design',path:'studio'}]}));
  await fs.writeFile(path.join(workspace,'notes/readme.txt'),'not a design');
  const recentFile=path.join(tmp,'data/recent.json');
  const service=await startService({workspace,recentFile,choose});
  return {tmp,workspace,service,recentFile,async done(){await service.close();await fs.rm(tmp,{recursive:true,force:true});}};
}

test('recent list keeps the latest open per work and hides works that no longer exist',async()=>{
  const ctx=await setup(null);
  try{
    assert.deepEqual(await ctx.service.recent(),[]);
    await ctx.service.open('board/studio');
    await ctx.service.open('board/studio');
    const [entry,...rest]=await ctx.service.recent();
    assert.equal(rest.length,0);
    assert.equal(entry.kind,'design');
    assert.equal(entry.project.name,'Board');
    assert.ok(Date.parse(entry.openedAt));
    // 作品被删除后不再列出，记录文件里旧条目可以保留
    await fs.rm(path.join(ctx.workspace,'board/studio/canvas.json'));
    assert.deepEqual(await ctx.service.recent(),[]);
    // 没有本机选择器时如实报告，不弹任何窗口
    assert.equal(ctx.service.canPick,false);
    await assert.rejects(ctx.service.pick({}),e=>e.code==='pick_unsupported');
  }finally{await ctx.done();}
});

test('picking a file, folder or project.json opens the enclosing work; other places are rejected',async()=>{
  let answer;
  const ctx=await setup(async({directory})=>{assert.equal(directory,await fs.realpath(ctx.workspace));return answer;});
  const pickNow=async()=>{let r=await ctx.service.pick({waitMs:5000});while(r.status==='pending')r=await ctx.service.pick({id:r.id,waitMs:5000});return r;};
  try{
    const root=await fs.realpath(ctx.workspace);
    for(const picked of ['board/studio/Main.dc.html','board/studio','board/project.json']){
      answer=path.join(ctx.workspace,picked);
      const result=await pickNow();
      assert.equal(result.status,'opened',picked);
      assert.equal(result.document.path,path.join(root,'board/studio'));
    }
    // 经选择器打开的作品记入最近列表
    assert.equal((await ctx.service.recent()).length,1);
    answer=null;
    assert.deepEqual(await pickNow(),{status:'cancelled'});
    answer=path.join(ctx.workspace,'notes/readme.txt');
    await assert.rejects(pickNow(),e=>e.code==='pick_not_document');
    answer=os.tmpdir();
    await assert.rejects(pickNow(),e=>e.code==='outside_workspace');
    await assert.rejects(ctx.service.pick({id:'missing'}),e=>e.code==='pick_expired');
  }finally{await ctx.done();}
});
