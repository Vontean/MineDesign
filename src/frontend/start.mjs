import { uiMessage } from '@minedesign/contracts/ui-messages';
import { uiRelativeTime } from '@minedesign/contracts/ui-format';
import { createElement, Folder, FolderOpen, LoaderCircle, Send, Check, LayoutTemplate, Smartphone, ChartColumn, Code, Palette, ScanSearch } from 'lucide';

// 开始页：未打开作品时显示。有最近记录时以「继续最近的项目」为主，没有时以「想设计什么？」为主；
// 两种场景都能浏览本机作品，也能把描述发送给 Agent。
const RECENT_LIMIT=3;
const SHORTCUT_HOLD_MS=1500;
const STARTERS={
  design:[['landing',LayoutTemplate],['app',Smartphone],['dashboard',ChartColumn],['fromCode',Code]],
  system:[['systemNew',Palette],['systemExtract',ScanSearch]],
};
const icon=(node,extra={})=>createElement(node,{class:'icon','aria-hidden':'true',...extra});
const el=(tag,props={},...children)=>{const node=Object.assign(document.createElement(tag),props);node.append(...children.filter(c=>c!=null));return node;};

// 最近记录是逐个作品的；按项目归组后取最近 3 个项目，每个项目记住最近打开的那个作品
function recentProjects(records){
  const groups=new Map();
  for(const r of records){
    const project=r.project??{id:`${r.kind}:${r.path}`,name:r.title,files:[{kind:r.kind,path:r.path,title:r.title}]};
    if(!groups.has(project.id))groups.set(project.id,{project,latest:r});
  }
  return [...groups.values()].slice(0,RECENT_LIMIT);
}

export function createStart({root,mac,canSend,unavailableTip,onOpen,onPick,onSend,onError}){
  let records=[],canPick=false,group='design',starter=null,doneTimer,picking=false;
  const field=el('textarea',{className:'start-field',rows:2});
  const seg=el('div',{className:'segmented start-seg'});seg.setAttribute('role','radiogroup');
  const send=el('button',{type:'button',className:'btn btn-solid start-send'});
  const composer=el('div',{className:'start-composer'},field,el('div',{className:'start-foot'},seg,send));
  const starters=el('div',{className:'start-starters'});
  const browse=el('button',{type:'button',className:'btn btn-ghost start-browse'});
  const title=el('h2',{id:'start-title',className:'start-title'});
  const head=el('div',{className:'start-head'},title);
  const recentTitle=el('h3',{id:'start-recent-title',className:'start-recent-title'});
  const recentHead=el('div',{className:'start-recent-head'},recentTitle);
  const list=el('ul',{className:'start-list'});
  list.setAttribute('aria-labelledby','start-recent-title');
  const recentSection=el('section',{className:'start-recent'},recentHead,list);
  root.replaceChildren(el('div',{className:'start-inner'},head,composer,starters,recentSection));
  // 点 composer 空白处也聚焦输入框
  composer.addEventListener('mousedown',e=>{if(e.target===composer||e.target.classList.contains('start-foot')){e.preventDefault();field.focus();}});

  const currentStarter=()=>starter&&field.value===uiMessage(`start.starters.${starter}.prompt`)?starter:null;
  const fit=()=>{field.style.height='auto';field.style.height=`${Math.min(field.scrollHeight,192)}px`;};
  // 只在连接了 Agent 宿主时可发送；不可用时用 aria-disabled，悬停提示照常出现
  const sync=()=>{if(send.dataset.done!=='true')send.setAttribute('aria-disabled',String(!canSend()||!field.value.trim()));};
  function renderSend(done){
    const host=canSend();
    send.dataset.done=String(!!done);
    send.replaceChildren(icon(done?Check:Send),el('span',{textContent:uiMessage(done?'start.sent':'start.send')}));
    // 快捷键只在悬停提示里出现，不常驻输入框
    send.dataset.tip=host?uiMessage('start.send'):unavailableTip();send.dataset.tipKey=host?(mac?'⌘ Enter':'Ctrl Enter'):'';
    send.setAttribute('aria-keyshortcuts',mac?'Meta+Enter':'Control+Enter');
    sync();
  }
  function renderStarters(){
    seg.setAttribute('aria-label',uiMessage('start.typeLabel'));
    seg.replaceChildren(...[['design','start.typeDesign'],['system','start.typeSystem']].map(([value,key])=>{
      const b=el('button',{type:'button',textContent:uiMessage(key)});b.setAttribute('role','radio');b.setAttribute('aria-checked',String(group===value));
      b.onclick=()=>{group=value;renderStarters();seg.querySelector('[aria-checked="true"]').focus();};
      return b;
    }));
    const current=currentStarter();
    starters.replaceChildren(...STARTERS[group].map(([id,node])=>{
      const chip=el('button',{type:'button',className:'start-chip',title:uiMessage(`start.starters.${id}.hint`)},icon(node),el('span',{textContent:uiMessage(`start.starters.${id}.title`)}));
      chip.setAttribute('aria-pressed',String(current===id));
      // 起点只填入输入框，用户改完再发送
      chip.onclick=()=>{starter=id;field.value=uiMessage(`start.starters.${id}.prompt`);sync();fit();renderStarters();field.focus();field.setSelectionRange(field.value.length,field.value.length);field.scrollTop=field.scrollHeight;};
      return chip;
    }));
  }
  function renderBrowse(){
    browse.replaceChildren(icon(picking?LoaderCircle:FolderOpen),el('span',{textContent:uiMessage(picking?'start.waiting':'start.browse')}));
    browse.setAttribute('aria-busy',String(picking));
    const tip=uiMessage(canPick?'start.browseTip':'start.browseUnavailable');
    browse.dataset.tip=tip;browse.setAttribute('aria-disabled',String(!canPick));
  }
  function row({project,latest}){
    const main=el('button',{type:'button',className:'start-main',textContent:project.name,title:project.name});
    main.onclick=()=>onOpen({kind:latest.kind,path:latest.path,title:latest.title,project});
    return el('li',{className:'start-row'},icon(Folder),main,el('span',{className:'start-time',textContent:uiRelativeTime(latest.openedAt)}));
  }
  function render(){
    const projects=recentProjects(records),recent=projects.length>0;
    root.dataset.scene=recent?'recent':'ask';
    title.textContent=uiMessage('start.askTitle');
    recentTitle.textContent=uiMessage('start.recentTitle');
    recentSection.hidden=!recent;
    // 有最近项目时「浏览」归入下方最近项目标题行；无最近项目时留在主标题行右侧
    (recent?recentHead:head).append(browse);
    list.replaceChildren(...projects.map(row));
    field.rows=2;
    field.placeholder=uiMessage(recent?'start.placeholderRecent':'start.placeholderEmpty');
    field.setAttribute('aria-label',uiMessage('start.fieldLabel'));
    // 切换语言时，若输入框里就是某个起点的原文，换成新语言的版本
    if(starter&&field.dataset.starterText===field.value)field.value=uiMessage(`start.starters.${starter}.prompt`);
    field.dataset.starterText=currentStarter()?field.value:'';
    renderSend(send.dataset.done==='true');renderStarters();renderBrowse();fit();
  }
  async function submit(){
    const text=field.value.trim();
    if(!text||!canSend()||send.dataset.done==='true')return;
    try{
      await onSend(text);
      field.value='';starter=null;fit();renderStarters();
      renderSend(true);send.setAttribute('aria-disabled','false');
      clearTimeout(doneTimer);doneTimer=setTimeout(()=>renderSend(false),SHORTCUT_HOLD_MS);
    }catch(error){onError(error);}
  }
  async function pick(){
    if(picking)return;
    if(!canPick){onError(uiMessage('start.browseUnavailable'));return;}
    picking=true;renderBrowse();
    try{await onPick({message:uiMessage('start.pickerMessage'),prompt:uiMessage('start.pickerPrompt')});}
    catch(error){onError(error);}
    finally{picking=false;renderBrowse();}
  }
  field.addEventListener('input',()=>{if(!currentStarter())starter=null;field.dataset.starterText=currentStarter()?field.value:'';sync();fit();renderStarters();});
  field.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)&&!e.isComposing){e.preventDefault();submit();}});
  send.onclick=submit;
  browse.onclick=pick;
  return {
    update(next){records=next.recent??records;canPick=next.canPick??canPick;render();},
    render,
    focus:()=>field.focus({preventScroll:true}),
  };
}
