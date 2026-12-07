/** Restored application module; prepare first, initialize in original order. */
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
const projectReservedPaths: Readonly<Record<string, readonly string[]>> = {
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
const isReservedProjectPath = (projectType: string, path: string): boolean =>
  path.startsWith(projectPathPrefix) &&
  projectReservedPaths[projectType].includes(
    path.slice(projectPathPrefix.length),
  );
const toProjectContentPath = (relativePath: string, projectType?: string): string => {
  let absolutePath = projectPathPrefix + relativePath;
  if (projectType !== undefined && isReservedProjectPath(projectType, absolutePath))
    throw new Error(
      "not a content path: " +
        JSON.stringify(absolutePath) +
        " is the page's own file",
    );
  return absolutePath;
};
const isApplicationCodeFile = (path: string): boolean =>
  path === "index.html" ||
  path === "SKILL.md" ||
  path.startsWith("artifact-type/");
const fromProjectContentPath = (absolutePath: string, projectType?: string): string | undefined =>
  !absolutePath.startsWith(projectPathPrefix) ||
  (projectType !== undefined && isReservedProjectPath(projectType, absolutePath))
    ? undefined
    : absolutePath.slice(projectPathPrefix.length);
const isProjectMetadataFile = (path: string): boolean =>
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
