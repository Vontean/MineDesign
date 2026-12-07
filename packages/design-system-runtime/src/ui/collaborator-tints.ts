/** Restored application module; prepare first, initialize in original order. */
import type * as React from "react";
import type * as C from "../contracts/controls";
import { loadJsxNamespace } from "../dependencies";
import { toModuleNamespace } from "../module-helpers";

const COLLABORATOR_TINTS: C.CollaboratorTint[] = [
  "categorical-1",
  "categorical-2",
  "categorical-3",
  "categorical-4",
  "categorical-5",
  "categorical-6",
  "categorical-7",
  "categorical-8",
];
const COLLABORATOR_TINTS_WITH_MUTED: (C.CollaboratorTint | "muted")[] = [...COLLABORATOR_TINTS, "muted"];
const jsxCollaboratorTints: typeof import("react/jsx-runtime") = toModuleNamespace(
  loadJsxNamespace(),
  1,
);
export {
  COLLABORATOR_TINTS,
  COLLABORATOR_TINTS_WITH_MUTED,
  jsxCollaboratorTints,
};
