/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../runtime-types";

const projectMetadataPaths = {
  design: "project/canvas.json",
  slides: "project/deck.json",
  designSystem: "project/design-system.json",
};
const legacyMetadataPaths = {
  designSystem: "design-system.json",
};
const projectPathPrefix = "project/";
const migrationMetadataPath = "project/migration.json";
const projectReservedPaths: Dynamic = {
  design: ["canvas.json", "migration.json"],
  slides: ["deck.json", "migration.json", "store-meta.json"],
  design_system: [
    "design-system.json",
    "migration.json",
    "design-system.before-files.json",
    "publish-progress.json",
    "migration-map.json",
  ],
  migrated_design: ["compat.json", "publish-progress.json"],
};
const isReservedProjectPath: Dynamic = (projectType?: Dynamic, path?: Dynamic): Dynamic =>
  path.startsWith(projectPathPrefix) &&
  projectReservedPaths[projectType].includes(
    path.slice(projectPathPrefix.length),
  );
const toProjectContentPath: Dynamic = (relativePath?: Dynamic, projectType?: Dynamic) => {
  let absolutePath = projectPathPrefix + relativePath;
  if (projectType !== undefined && isReservedProjectPath(projectType, absolutePath))
    throw new Error(
      "not a content path: " +
        JSON.stringify(absolutePath) +
        " is the page's own file",
    );
  return absolutePath;
};
const isApplicationCodeFile: Dynamic = (path?: Dynamic): Dynamic =>
  path === "index.html" ||
  path === "SKILL.md" ||
  path.startsWith("artifact-type/");
const fromProjectContentPath: Dynamic = (absolutePath?: Dynamic, projectType?: string): Dynamic =>
  !absolutePath.startsWith(projectPathPrefix) ||
  (projectType !== undefined && isReservedProjectPath(projectType, absolutePath))
    ? undefined
    : absolutePath.slice(projectPathPrefix.length);
const isProjectMetadataFile: Dynamic = (path?: Dynamic) =>
  path === projectMetadataPaths.design ||
  path === projectMetadataPaths.slides ||
  path === projectMetadataPaths.designSystem ||
  path === legacyMetadataPaths.designSystem;
export {
  fromProjectContentPath,
  isApplicationCodeFile,
  isProjectMetadataFile,
  isReservedProjectPath,
  legacyMetadataPaths,
  migrationMetadataPath,
  projectMetadataPaths,
  projectPathPrefix,
  projectReservedPaths,
  toProjectContentPath,
};
