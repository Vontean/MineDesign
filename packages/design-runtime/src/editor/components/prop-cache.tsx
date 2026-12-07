/** 未保存的组件属性草稿与已知默认值的按作品文件缓存。 */

interface ComponentPropCache {
  unsaved: Map<string, unknown>;
  defaults: Map<string, unknown>;
}

const ComponentsPropCacheCache = new Map<string, Map<string, ComponentPropCache>>();

/** 取得某个作品文件的属性缓存；第一次访问时建立。 */
function getComponentPropsCache(projectPath: string, filePath: string): ComponentPropCache {
  let fileCaches = ComponentsPropCacheCache.get(projectPath);
  fileCaches || ((fileCaches = new Map()), ComponentsPropCacheCache.set(projectPath, fileCaches));
  let cache = fileCaches.get(filePath);
  cache ||
    ((cache = {
      unsaved: new Map(),
      defaults: new Map(),
    }),
    fileCaches.set(filePath, cache));
  return cache;
}
/**
 * 记住或清除一个属性的未保存草稿。
 * value 为 undefined 表示清除该属性的草稿；项目、文件或属性名缺失时什么也不做。
 */
function cacheUnsavedComponentProp(
  projectPath: string,
  filePath: string,
  propName: string,
  value: unknown,
): void {
  if (!(!projectPath || !filePath || !propName)) {
    if (value === undefined) {
      ComponentsPropCacheCache.get(projectPath)?.get(filePath)?.unsaved.delete(propName);
      return;
    }
    getComponentPropsCache(projectPath, filePath).unsaved.set(propName, value);
  }
}
/** 清除某个作品文件里全部未保存的属性草稿。 */
function clearUnsavedComponentProps(projectPath: string, filePath: string): void {
  ComponentsPropCacheCache.get(projectPath)?.get(filePath)?.unsaved.clear();
}
/**
 * 把已保存的属性默认值记入缓存，并清除这些属性的未保存草稿。
 * 项目或文件缺失、或者没有默认值时什么也不做。
 */
function adoptComponentPropDefaults(
  projectPath: string,
  filePath: string,
  defaults: Record<string, unknown>,
): void {
  if (!projectPath || !filePath) return;
  let propNames = Object.keys(defaults);
  if (propNames.length === 0) return;
  let cache = getComponentPropsCache(projectPath, filePath);
  for (let propName of propNames) {
    cache.defaults.set(propName, defaults[propName]);
    cache.unsaved.delete(propName);
  }
}
export {
  adoptComponentPropDefaults,
  cacheUnsavedComponentProp,
  clearUnsavedComponentProps,
  ComponentsPropCacheCache,
  getComponentPropsCache,
};
