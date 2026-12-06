/** npm 包目录（含嵌套 node_modules 的最里层）。 */
export function bundledPackageDirs(moduleIds: Iterable<string>): string[];

/** 包目录 → 许可文本：按 name@version 去重后拼接。 */
export function thirdPartyLicenses(packageDirs: Iterable<string>): string;
