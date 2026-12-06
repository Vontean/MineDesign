/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../../runtime-types";

const ComponentsPropCacheCache = new Map();

function getComponentPropsCache(projectPath?: Dynamic, filePath?: Dynamic) {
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
function cacheUnsavedComponentProp(
  projectPath?: Dynamic,
  filePath?: string,
  propName?: Dynamic,
  value?: Dynamic,
) {
  if (!(!projectPath || !filePath || !propName)) {
    if (value === undefined) {
      ComponentsPropCacheCache.get(projectPath)
        ?.get(filePath)
        ?.unsaved.delete(propName);
      return;
    }
    getComponentPropsCache(projectPath, filePath).unsaved.set(propName, value);
  }
}
function clearUnsavedComponentProps(
  projectPath?: Dynamic,
  filePath?: Dynamic,
) {
  ComponentsPropCacheCache.get(projectPath)?.get(filePath)?.unsaved.clear();
}
function adoptComponentPropDefaults(
  projectPath?: Dynamic,
  filePath?: string,
  defaults?: Dynamic,
) {
  if (!projectPath || !filePath) return;
  let propNames = Object.keys(defaults);
  if (propNames.length === 0) return;
  let cache = getComponentPropsCache(projectPath, filePath);
  for (let propName of propNames as Dynamic) {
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
