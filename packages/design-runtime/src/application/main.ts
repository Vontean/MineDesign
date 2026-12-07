/** Restored application module; prepare first, initialize in original order. */
import { bootstrapArtifactApplication } from "./bootstrap";
import { loadDesignDocumentTree } from "./design-bootstrap";
import { claimCustomAnchors } from "../comments/host-controller";
import { initializeFastEdit } from "../fast-edit/bootstrap";
import { interceptSamplingCapability } from "../fast-edit/sampling-capability";

// 保留 install（spec 例外 ③ 跨模块调用：调用其他模块的 interceptSamplingCapability、initializeFastEdit、claimCustomAnchors 等；并读取 loadDesignDocumentTree）
export function installApplicationMain(): () => void {
  return () => {
    interceptSamplingCapability();
    initializeFastEdit();
    claimCustomAnchors();
    bootstrapArtifactApplication({
      tree: loadDesignDocumentTree,
    });
  };
}
