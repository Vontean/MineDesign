import { formatMineDesignRef } from '@minedesign/contracts/minedesign-ref';
import { readCanvasJson } from '@minedesign/design-files';
import { readDesignSystemInfo, readDesignSystemReferences } from '@minedesign/design-system-files';

const MAX_ARTBOARDS=500;

// 设计稿的画板：名称取画板标题，没有标题时用文件名；描述给出文件与尺寸
async function artboards(dir){
  const canvas=await readCanvasJson(dir);
  const boards=canvas&&typeof canvas.boards==='object'&&!Array.isArray(canvas.boards)?Object.entries(canvas.boards):[];
  return boards.slice(0,MAX_ARTBOARDS).flatMap(([file,board])=>{
    const uri=formatMineDesignRef({kind:'artboard',documentPath:dir,artboardFile:file});
    if(!uri)return [];
    const title=typeof board?.title==='string'&&board.title.trim()?board.title.trim().slice(0,200):file;
    const size=Number.isFinite(board?.w)&&Number.isFinite(board?.h)?` · ${Math.round(board.w)}×${Math.round(board.h)}`:'';
    return [{kind:'artboard',name:title,uri,...(typeof board?.page==='string'&&board.page?{group:board.page.slice(0,100)}:{}),detail:`${file}${size}`}];
  });
}

// 评论 @ 面板的目录：设计稿列出自己的画板与所属项目里的设计系统；设计系统列出自己。
// 没有关联设计系统时只有画板，designSystem 为 null。
export async function referenceCatalog(doc){
  const systems=doc.kind==='design-system'?[doc.path]:(doc.project?.files??[]).filter(file=>file.kind==='design-system').map(file=>file.path);
  const infos=(await Promise.all(systems.map(async dir=>({dir,info:await readDesignSystemInfo(dir)})))).filter(entry=>entry.info);
  const items=[
    ...(await Promise.all(infos.map(entry=>readDesignSystemReferences(entry.dir)))).flat(),
    ...(doc.kind==='design'?await artboards(doc.path):[]),
  ];
  return {designSystem:infos.length?infos.map(entry=>entry.info.title).join(' · ').slice(0,200):null,items:items.slice(0,2000)};
}
