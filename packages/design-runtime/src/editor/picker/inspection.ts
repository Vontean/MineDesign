/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";
import type { PreviewHandle } from "../../contracts/geometry";

/** 预览帧返回的字体条目（由注入脚本构造）。 */
export interface PickerFontFace {
  family: string;
  weight: string;
  style: string;
}
/** 组件渲染值采样结果：类型白名单内的值与其余被扣留的属性名。 */
export interface PickerComponentScriptInfo {
  hasLogic: boolean;
  vals: Record<string, unknown>;
  held: string[];
}
async function inspectPickerCssVariables(
  webContents: PreviewHandle,
  items: string[],
): Promise<{ vars: Set<string>; settled: boolean } | null> {
  if (items.length === 0)
    return {
      vars: new Set(),
      settled: true,
    };
  try {
    // 注入脚本固定返回 { vars: string[], settled: boolean } 或 null。
    let value: { vars: string[]; settled: boolean } | null = (await webContents.executeJavaScript(
      `(function(ns){var done=document.readyState==='complete',settled=done;var ls=document.querySelectorAll('link[rel~="stylesheet"][href]:not([disabled]):not([rel~="alternate"])');for(var j=0;j<ls.length;j++){if(!ls[j].sheet){if(!done)return null;settled=false}}var cs=getComputedStyle(document.documentElement);var out=[];for(var i=0;i<ns.length;i++){if(cs.getPropertyValue(ns[i]).trim())out.push(ns[i])}return {vars:out,settled:settled}})(${JSON.stringify(items)})`,
      4e3,
    )) as { vars: string[]; settled: boolean } | null;
    return value
      ? {
          vars: new Set(value.vars),
          settled: value.settled === true,
        }
      : null;
  } catch {
    return null;
  }
}
function observePickerCssVariables(
  webContents: PreviewHandle,
  cssVariableNames: string[],
  // 调用方把回调参数标成 string[]，而这里一直传 Set（见汇报）；两者无法同时成立，暂保留动态类型。
  onChange: Dynamic,
): () => void {
  let flag = false,
    value: ReturnType<typeof setTimeout>[] = [0, 300, 1e3, 2e3, 5e3, 12e3, 3e4].map(
      (delayMs: number): ReturnType<typeof setTimeout> =>
        setTimeout((): void => {
          inspectPickerCssVariables(webContents, cssVariableNames).then(
            (inspection): void => {
              flag ||
                !inspection ||
                (inspection.vars.size === 0 && !inspection.settled && delayMs < 5e3) ||
                onChange(inspection.vars);
            },
          );
        }, delayMs),
    );
  return (): void => {
    flag = true;
    value.forEach(clearTimeout);
  };
}
function sameStringSet(
  // 调用方以 string[] 标注同一组值，运行时实际是 Set（见汇报）；两者无法同时成立，暂保留动态类型。
  current: Dynamic,
  next: Dynamic,
): boolean {
  return (
    current !== undefined &&
    current.size === next.size &&
    [...next].every((item: string): boolean => current.has(item))
  );
}
async function getPickerFontFaces(
  // 调用方 session.tsx 把该句柄标成 HTMLIFrameElement（见汇报）；无法与 PreviewHandle 同时成立，暂保留动态类型。
  webContents: Dynamic,
): Promise<PickerFontFace[] | null> {
  try {
    // 注入脚本固定返回 { family, weight, style } 数组。
    let value = (await webContents.executeJavaScript(
      "(function(){var o=[],seen={};document.fonts.forEach(function(f){var k=f.family+'|'+f.weight+'|'+f.style;if(f.status!=='error'&&!seen[k]){seen[k]=1;o.push({family:f.family,weight:f.weight,style:f.style})}});return o})()",
      4e3,
    )) as unknown;
    return Array.isArray(value) ? (value as PickerFontFace[]) : null;
  } catch {
    return null;
  }
}
async function inspectPickerProps(
  webContents: PreviewHandle,
  props: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  let value: Record<string, unknown> = Object.create(null);
  try {
    let propsJson = await webContents.executeJavaScript(
      `(function(){try{var n=window.__dcRootName&&window.__dcRootName();var r=n&&window.__dcRegistry&&window.__dcRegistry[n];if(!r||!r.Logic)return null;var v=new r.Logic(${JSON.stringify(props)}).renderVals();if(!v||typeof v!=='object')return null;var o={},c=0;for(var k in v){if(c>=200)break;var x=v[k],t=typeof x;if(x===null||t==='boolean'||(t==='number'&&isFinite(x))||(t==='string'&&x.length<=4000)){o[k]=x;c++;}}return JSON.stringify(o)}catch(e){return null}})()`,
      1500,
    );
    if (typeof propsJson != "string" || propsJson.length > 4e5) return value;
    // JSON.parse 的结果随后按对象校验，只按字符串键读取，值仍逐项校验类型。
    let parsedProps = JSON.parse(propsJson) as Record<string, unknown>;
    if (!parsedProps || typeof parsedProps != "object" || Array.isArray(parsedProps))
      return value;
    let index = 0;
    for (let [propName, propValue] of Object.entries(parsedProps))
      index >= 200 ||
        !/^[A-Za-z_$][\w$]*$/.test(propName) ||
        propName === "__proto__" ||
        propName === "constructor" ||
        ((propValue === null ||
          typeof propValue == "boolean" ||
          (typeof propValue == "number" && Number.isFinite(propValue)) ||
          (typeof propValue == "string" && propValue.length <= 4e3)) &&
          ((value[propName] = propValue), index++));
  } catch {}
  return value;
}
async function getPickerComponentScript(
  webContents: PreviewHandle,
  componentName: string,
  props: Record<string, unknown>,
): Promise<PickerComponentScriptInfo | "missing" | "big" | null> {
  try {
    let value = await webContents.executeJavaScript(
      `(function(){try{if(!window.__dcRegistry)return null;var r=window.__dcRegistry[${JSON.stringify(componentName)}];if(!r)return 'missing';if(!r.Logic)return JSON.stringify({l:false,v:{},h:[]});var v=new r.Logic(${JSON.stringify(props)}).renderVals()||{};if(typeof v!=='object')return null;var o={},h=[],c=0;for(var k in v){if(++c>200)return 'big';var x=v[k],t=typeof x;if(x===null||t==='boolean'||(t==='number'&&isFinite(x))||(t==='string'&&x.length<=4000))o[k]=x;else h.push(k)}return JSON.stringify({l:true,v:o,h:h})}catch(e){return null}})()`,
      1500,
    );
    if (value === "missing" || value === "big") return value;
    if (typeof value != "string") return null;
    if (value.length > 4e5) return "big";
    // 注入脚本构造 { l, v, h }：l 为是否有 Logic，v 为采样值对象，h 为被扣留的属性名。
    let parsedResult = JSON.parse(value) as { l: unknown; v: Record<string, unknown>; h: string[] };
    if (
      !parsedResult ||
      typeof parsedResult.l != "boolean" ||
      !parsedResult.v ||
      typeof parsedResult.v != "object" ||
      Array.isArray(parsedResult.v) ||
      !Array.isArray(parsedResult.h)
    )
      return null;
    let callback = (name: string): boolean =>
        typeof name == "string" &&
        /^[A-Za-z_$][\w$]*$/.test(name) &&
        name !== "__proto__" &&
        name !== "constructor",
      vals: Record<string, unknown> = Object.create(null),
      heldNames: string[] = parsedResult.h.filter(callback);
    for (let [entryName, entryValue] of Object.entries(parsedResult.v))
      callback(entryName) &&
      (entryValue === null ||
        typeof entryValue == "boolean" ||
        (typeof entryValue == "number" && Number.isFinite(entryValue)) ||
        (typeof entryValue == "string" && entryValue.length <= 4e3))
        ? (vals[entryName] = entryValue)
        : heldNames.push(entryName);
    return {
      hasLogic: parsedResult.l,
      vals: vals,
      held: heldNames,
    };
  } catch {
    return null;
  }
}
async function getPickerPropsMetadata(
  webContents: PreviewHandle,
  componentName: string,
): Promise<unknown> {
  try {
    let value = await webContents.executeJavaScript(
      `(function(){try{var r=window.__dcRegistry&&window.__dcRegistry[${JSON.stringify(componentName)}];return r&&r.propsMeta?JSON.stringify(r.propsMeta):null}catch(e){return null}})()`,
      4e3,
    );
    return typeof value != "string" ? null : JSON.parse(value);
  } catch {
    return null;
  }
}
export {
  getPickerComponentScript,
  getPickerFontFaces,
  getPickerPropsMetadata,
  inspectPickerCssVariables,
  inspectPickerProps,
  observePickerCssVariables,
  sameStringSet,
};
