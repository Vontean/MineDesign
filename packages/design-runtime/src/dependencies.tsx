import * as reactNamespace from "react";
import * as schedulerNamespace from "scheduler";
import * as reactDomNamespace from "react-dom";
import * as reactDomClientNamespace from "react-dom/client";
import * as reactJsxRuntimeNamespace from "react/jsx-runtime";
import * as clsxNamespace from "clsx";
import * as tailwindMergeNamespace from "tailwind-merge";
import * as classVarianceAuthorityNamespace from "class-variance-authority";
import * as baseUiNamespace from "@base-ui/react";
import * as mergePropsNamespace from "@base-ui/react/merge-props";
import * as useRenderNamespace from "@base-ui/react/use-render";
import * as labelableProviderNamespace from "@base-ui/react/internals/labelable-provider";
import * as reactVirtualNamespace from "@tanstack/react-virtual";
import * as virtualCoreNamespace from "@tanstack/virtual-core";
import lodashDebounceModule from "lodash.debounce";
import * as usehooksTsNamespace from "usehooks-ts";
import injected_E7t from "./generated/editor-picker.js?raw";
import injected_$7t from "./generated/preview-fetch.js?raw";
import injected_q7t from "./generated/preview-xhr.js?raw";
import injected_X7t from "./generated/preview-storage.js?raw";
import injected_Y7t from "./generated/preview-viewport.js?raw";
import injected_Z7t from "./generated/preview-script-runner.js?raw";
import injected_wZt from "./generated/preview-channel.js?raw";
import injected_svgCapture from "./generated/svg-capture.js?raw";
import injected_PTt from "./generated/export-page-loader.js?raw";
import injected_K7t from "./generated/preview-bridge.js?raw";
import react18UmdSource from "./generated/react.js?raw";
import reactDom18UmdSource from "./generated/react-dom.js?raw";
import dcSupportSource from "./generated/support.js?raw";
import propertyScrubberSource from "./generated/property-scrubber.js?raw";
import { buildCaptureTemplate } from "./scripts/page-capture";

// 打包器互操作给命名空间对象挂 default；缺失时取整个命名空间。以下装载器同此保证。
const load_react = (): typeof reactNamespace =>
  // 打包器互操作可能给命名空间挂 default；缺失时取命名空间本身。
  (reactNamespace as { default?: typeof reactNamespace }).default ?? reactNamespace;
const load_scheduler = (): typeof schedulerNamespace =>
  // 打包器互操作可能给命名空间挂 default；缺失时取命名空间本身。
  (schedulerNamespace as { default?: typeof schedulerNamespace }).default ?? schedulerNamespace;
const load_react_dom = (): typeof reactDomNamespace =>
  // 打包器互操作可能给命名空间挂 default；缺失时取命名空间本身。
  (reactDomNamespace as { default?: typeof reactDomNamespace }).default ?? reactDomNamespace;
const load_react_dom_client = (): typeof reactDomClientNamespace =>
  // 打包器互操作可能给命名空间挂 default；缺失时取命名空间本身。
  (reactDomClientNamespace as { default?: typeof reactDomClientNamespace }).default ?? reactDomClientNamespace;
const load_react_jsx_runtime = (): typeof reactJsxRuntimeNamespace =>
  // 打包器互操作可能给命名空间挂 default；缺失时取命名空间本身。
  (reactJsxRuntimeNamespace as { default?: typeof reactJsxRuntimeNamespace }).default ?? reactJsxRuntimeNamespace;
const npm_clsx_hfe = clsxNamespace["clsx"];
const npm_clsx_Ea = clsxNamespace["clsx"];
const initializeNpm_clsx_xh = () => {};
const npm_extendTailwindMerge_Wze = tailwindMergeNamespace["extendTailwindMerge"];
const npm_validators_Efe = tailwindMergeNamespace["validators"];
const initializeNpm_tailwind_merge_Kze = () => {};
const npm_cva_Kj = classVarianceAuthorityNamespace["cva"];
const initializeNpm_class_variance_authority_Zhe = () => {};
const npm_Menu_La = baseUiNamespace["Menu"];
const npm_ContextMenu_Ex = baseUiNamespace["ContextMenu"];
const npm_Popover_$f = baseUiNamespace["Popover"];
const npm_Combobox_Yi = baseUiNamespace["Combobox"];
const npm_Tooltip_Ax = baseUiNamespace["Tooltip"];
const npm_Collapsible_a1 = baseUiNamespace["Collapsible"];
const npm_Field_qg = baseUiNamespace["Field"];
const npm_AlertDialog_Dh = baseUiNamespace["AlertDialog"];
const npm_Dialog_Xg = baseUiNamespace["Dialog"];
const npm_Switch_sU = baseUiNamespace["Switch"];
const npm_Radio_iP = baseUiNamespace["Radio"];
const npm_RadioGroup_uF = baseUiNamespace["RadioGroup"];
const npm_NumberField_mU = baseUiNamespace["NumberField"];
const npm_Tabs_C1 = baseUiNamespace["Tabs"];
const npm_Toast_Ty = baseUiNamespace["Toast"];
const npm_Menubar_yye = baseUiNamespace["Menubar"];
const npm_Button_Dye = baseUiNamespace["Button"];
const initializeNpm__base_ui_react_gx = () => {};
const initializeNpm__base_ui_react_jj = () => {};
const initializeNpm__base_ui_react_jhe = () => {};
const initializeNpm__base_ui_react_pge = () => {};
const initializeNpm__base_ui_react_wY = () => {};
const initializeNpm__base_ui_react_SY = () => {};
const initializeNpm__base_ui_react_V8e = () => {};
const initializeNpm__base_ui_react_iqe = () => {};
const initializeNpm__base_ui_react_H5 = () => {};
const initializeNpm__base_ui_react_x7 = () => {};
const initializeNpm__base_ui_react_BXe = () => {};
const initializeNpm__base_ui_react_R9e = () => {};
const initializeNpm__base_ui_react_sYe = () => {};
const initializeNpm__base_ui_react_uYe = () => {};
const initializeNpm__base_ui_react_CZe = () => {};
const initializeNpm__base_ui_react_zve = () => {};
const initializeNpm__base_ui_react_jve = () => {};
const initializeNpm__base_ui_react_VJe = () => {};
const initializeNpm__base_ui_react_oQe = () => {};
const initializeNpm__base_ui_react_oet = () => {};
const npm_mergeProps_Ac = mergePropsNamespace["mergeProps"];
const npm_useRender_LL = useRenderNamespace["useRender"];
const npm_LabelableProvider_NR = labelableProviderNamespace["LabelableProvider"];
const npm_useVirtualizer_m7e = reactVirtualNamespace["useVirtualizer"];
const initializeNpm__tanstack_react_virtual_h7e = () => {};
const npm_measureElement_mve = virtualCoreNamespace["measureElement"];
// 打包器互操作给默认导入挂 default；缺失时取导入本身。
const load_lodash_debounce = (): typeof lodashDebounceModule =>
  // 打包器互操作可能给默认导入挂 default；缺失时取导入本身。
  (lodashDebounceModule as { default?: typeof lodashDebounceModule }).default ?? lodashDebounceModule;
const npm_useEventListener_bc = usehooksTsNamespace["useEventListener"];
const npm_useEventCallback_Gpt = usehooksTsNamespace["useEventCallback"];
const npm_useLocalStorage_QP = usehooksTsNamespace["useLocalStorage"];
const npm_useMediaQuery_Wpt = usehooksTsNamespace["useMediaQuery"];
const initializeNpm_usehooks_ts_p0 = () => {};
export {
  buildCaptureTemplate,
  dcSupportSource,
  initializeNpm__base_ui_react_BXe,
  initializeNpm__base_ui_react_CZe,
  initializeNpm__base_ui_react_gx,
  initializeNpm__base_ui_react_H5,
  initializeNpm__base_ui_react_iqe,
  initializeNpm__base_ui_react_jhe,
  initializeNpm__base_ui_react_jj,
  initializeNpm__base_ui_react_jve,
  initializeNpm__base_ui_react_oet,
  initializeNpm__base_ui_react_oQe,
  initializeNpm__base_ui_react_pge,
  initializeNpm__base_ui_react_R9e,
  initializeNpm__base_ui_react_SY,
  initializeNpm__base_ui_react_sYe,
  initializeNpm__base_ui_react_uYe,
  initializeNpm__base_ui_react_V8e,
  initializeNpm__base_ui_react_VJe,
  initializeNpm__base_ui_react_wY,
  initializeNpm__base_ui_react_x7,
  initializeNpm__base_ui_react_zve,
  initializeNpm__tanstack_react_virtual_h7e,
  initializeNpm_class_variance_authority_Zhe,
  initializeNpm_clsx_xh,
  initializeNpm_tailwind_merge_Kze,
  initializeNpm_usehooks_ts_p0,
  injected_$7t,
  injected_E7t,
  injected_K7t,
  injected_PTt,
  injected_q7t,
  injected_svgCapture,
  injected_wZt,
  injected_X7t,
  injected_Y7t,
  injected_Z7t,
  load_lodash_debounce,
  load_react,
  load_react_dom,
  load_react_dom_client,
  load_react_jsx_runtime,
  load_scheduler,
  npm_AlertDialog_Dh,
  npm_Button_Dye,
  npm_clsx_Ea,
  npm_clsx_hfe,
  npm_Collapsible_a1,
  npm_Combobox_Yi,
  npm_ContextMenu_Ex,
  npm_cva_Kj,
  npm_Dialog_Xg,
  npm_extendTailwindMerge_Wze,
  npm_Field_qg,
  npm_LabelableProvider_NR,
  npm_measureElement_mve,
  npm_Menu_La,
  npm_Menubar_yye,
  npm_mergeProps_Ac,
  npm_NumberField_mU,
  npm_Popover_$f,
  npm_Radio_iP,
  npm_RadioGroup_uF,
  npm_Switch_sU,
  npm_Tabs_C1,
  npm_Toast_Ty,
  npm_Tooltip_Ax,
  npm_useEventCallback_Gpt,
  npm_useEventListener_bc,
  npm_useLocalStorage_QP,
  npm_useMediaQuery_Wpt,
  npm_useRender_LL,
  npm_useVirtualizer_m7e,
  npm_validators_Efe,
  propertyScrubberSource,
  react18UmdSource,
  reactDom18UmdSource,
};
