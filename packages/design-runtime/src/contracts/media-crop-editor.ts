/** 裁剪编辑器的手势与组件契约；实现在 editor/media/crop-editor.tsx。 */
import type * as React from "react";
import type { AnnotationCrop } from "./canvas";
import type { Rectangle, Size } from "./geometry";

/** 裁剪手势的拖动来源：边框、整张图片或缩放角。 */
export type CropDrag =
  | { of: "side"; side: string }
  | { of: "media" }
  | { of: "corner"; corner: string };

/** 裁剪组件的 props：当前外框与图片尺寸、裁剪状态与各类回调。 */
export interface MediaCropEditorProps {
  frame: Size;
  natural: Size;
  crop: AnnotationCrop;
  scale: number;
  rotation?: number;
  src: string | null;
  video?: boolean;
  zoomDisabledReason?: string;
  onLive(crop: AnnotationCrop | undefined): void;
  onDone(commit: boolean): void;
  onGesture?(active: boolean): void;
  onFrame?(update: { crop: AnnotationCrop | undefined; frame: Rectangle }): void;
  frameHandleOff?: Record<string, string | undefined>;
  minFrame?: number;
  snapFrame?(frame: Rectangle): Rectangle;
  onSideStart?(side: string, event: React.PointerEvent<Element>): boolean;
}

/** 进行中的指针手势：指针、起点、初始裁剪与拖动来源。 */
export interface CropGesture {
  pid: number;
  el: Element;
  sx: number;
  sy: number;
  start: AnnotationCrop;
  frame: { w: number; h: number };
  base: { x: number; y: number };
  drag: CropDrag;
}

/** 拖拽处理器集合，展开到可拖动的元素上。 */
export interface CropDragHandlers {
  onPointerDown(event: React.PointerEvent<Element>): void;
  onPointerMove(event: React.PointerEvent<Element>): void;
  onPointerUp(event: React.PointerEvent<Element>): void;
  onPointerCancel(event: React.PointerEvent<Element>): void;
  onLostPointerCapture(event: React.PointerEvent<Element>): void;
}

/** WebKit 手势事件：scale 与触点坐标未必存在。 */
export interface WebKitGestureEvent extends Event {
  scale?: number;
  clientX?: number;
  clientY?: number;
}
