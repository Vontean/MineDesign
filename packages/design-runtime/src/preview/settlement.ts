/** 画板“稳定”检测：在预览 iframe 里等字体、图片和动画就绪，供导出与截图使用。 */

/** 稳定检测的选项；capMs 是总耗时上限，其余为可选的预处理动作。 */
export interface SettlementOptions {
  capMs: number;
  /** 把懒加载图片改成立即加载 */
  eagerImages?: boolean;
  /** 沿页面滚动一遍，触发按滚动位置加载的内容 */
  scrollThrough?: boolean;
  /** 展开所有 details */
  openDetails?: boolean;
  /** 让运行中的有限动画直接结束 */
  finishAnimations?: boolean;
}

/** 检测脚本在 iframe 里执行后的返回值。 */
export interface SettlementResult {
  fontsReady: boolean;
  imagesReady: boolean;
  timedOut: boolean;
}

const settlementRuntimeScript = `(async function(){
  var t0=performance.now(),cap=__CAP__,eager=__EAGER__,scroll=__SCROLL__,openDets=__OPEN__,fin=__FINISH__;
  var left=function(){return Math.max(0,cap-(performance.now()-t0))};
  var race=function(p){return Promise.race([p,new Promise(function(r){setTimeout(r,left())})])};
  var finish=function(){
    var n=0,as=[];
    try{if(fin&&document.getAnimations)as=document.getAnimations()}catch(e){}
    for(var q=0;q<as.length;q++){
      try{
        var a=as[q],tm=a.effect&&a.effect.getComputedTiming();
        if(a.playState==='running'&&tm&&isFinite(tm.endTime)){a.finish();n++}
      }catch(e){}
    }
    return n;
  };
  var fontsReady=false,imagesReady=false;
  await race(document.fonts.ready.then(function(){fontsReady=true}));
  finish();
  if(openDets){
    try{
      var dets=document.querySelectorAll('details');
      for(var i=0;i<dets.length;i++)dets[i].open=true;
    }catch(e){}
  }
  if(eager){
    try{
      var lz=document.querySelectorAll('img[loading="lazy"]');
      for(var j=0;j<lz.length;j++)lz[j].loading='eager';
    }catch(e){}
  }
  if(scroll){
    var sx=window.scrollX,sy=window.scrollY;
    try{
      var sc=document.scrollingElement||document.documentElement;
      var full=Math.max(sc.scrollHeight,document.body.scrollHeight);
      var step=window.innerHeight||800;
      for(var y=0;y<=full&&left()>0;y+=step){
        window.scrollTo(0,y);
        await race(new Promise(function(r){requestAnimationFrame(r)}));
      }
    }catch(e){}finally{try{window.scrollTo(sx,sy)}catch(e){}}
  }
  try{
    var imgs=document.images,p=[];
    for(var k=0;k<imgs.length;k++){
      var im=imgs[k];
      if(im.complete&&im.naturalWidth>0)continue;
      if(!eager&&im.loading==='lazy')continue;
      if(typeof im.decode==='function')p.push(im.decode().catch(function(){}));
    }
    if(p.length)await race(Promise.all(p).then(function(){imagesReady=true}));
    else imagesReady=true;
  }catch(e){}
  try{
    var vs=document.querySelectorAll('video'),vp=[];
    for(var m=0;m<vs.length;m++)(function(v){
      /* only a video that is loading, or will: not one with no source, preload off, or already failed */
      if(v.readyState>=2||v.error||v.networkState===3||!(v.currentSrc||v.src||v.querySelector('source[src]')))return;
      if(v.preload==='none'&&!v.autoplay)return;
      /* capture: a failing <source> fires error on itself, and that does not bubble */
      vp.push(new Promise(function(r){v.addEventListener('loadeddata',r,{once:true});v.addEventListener('error',r,{once:true,capture:true})}));
    })(vs[m]);
    if(vp.length)await Promise.race([Promise.all(vp),new Promise(function(r){setTimeout(r,Math.min(left(),600))})]);
  }catch(e){}
  await race(new Promise(function(r){requestAnimationFrame(function(){requestAnimationFrame(r)})}));
  if(finish())await race(new Promise(function(r){requestAnimationFrame(r)}));
  return{fontsReady:fontsReady,imagesReady:imagesReady,timedOut:left()<=0};
})()`;

/** 生成要在预览 iframe 里执行的稳定检测脚本；脚本返回 SettlementResult。 */
export function buildSettlementScript(settlementOptions: SettlementOptions): string {
  return settlementRuntimeScript
    .replace("__CAP__", String(settlementOptions.capMs))
    .replace("__EAGER__", settlementOptions.eagerImages ? "1" : "0")
    .replace("__SCROLL__", settlementOptions.scrollThrough ? "1" : "0")
    .replace("__OPEN__", settlementOptions.openDetails ? "1" : "0")
    .replace("__FINISH__", settlementOptions.finishAnimations ? "1" : "0");
}
