/** Restored application module; prepare first, initialize in original order. */
import type {
  ModuleNamespace,
  ExportGetters,
  RequireFunction,
} from "./contracts/module-helpers";

const createObject: (prototype: object | null) => object = Object.create;
const getPrototypeOf: (value: object) => object | null = Object.getPrototypeOf;
const defineProperty: typeof Object.defineProperty = Object.defineProperty;
const getOwnPropertyNames: (value: object) => string[] = Object.getOwnPropertyNames;
const getOwnPropertyDescriptor: typeof Object.getOwnPropertyDescriptor = Object.getOwnPropertyDescriptor;
const hasOwnProperty: typeof Object.prototype.hasOwnProperty = Object.prototype.hasOwnProperty;
var commonJSNamespaceCache: WeakMap<object, object> | undefined;
var esmNamespaceCache: WeakMap<object, object> | undefined;
function toModuleNamespace<Value extends object>(moduleValue: Value,
  nodeInterop?: boolean | number,
  namespace?: object): ModuleNamespace<Value> {
  var isObject: boolean =
    moduleValue != null && typeof moduleValue === "object";
  if (isObject) {
    var cache: WeakMap<object, object> = nodeInterop
        ? (commonJSNamespaceCache ??= new WeakMap())
        : (esmNamespaceCache ??= new WeakMap()),
      cachedNamespace: object | undefined = cache.get(moduleValue);
    if (cachedNamespace) {
      return cachedNamespace as ModuleNamespace<Value>;
    }
  }
  namespace =
    moduleValue != null ? createObject(getPrototypeOf(moduleValue)) : {};
  let result: object =
    nodeInterop ||
    !moduleValue ||
    !(moduleValue as { __esModule?: unknown }).__esModule
      ? defineProperty(namespace, "default", {
          value: moduleValue,
          enumerable: true,
        })
      : namespace;
  for (let value of getOwnPropertyNames(moduleValue)) {
    if (!hasOwnProperty.call(result, value)) {
      defineProperty(result, value, {
        get: readBoundProperty.bind(moduleValue, value),
        enumerable: true,
      });
    }
  }
  if (isObject) {
    cache!.set(moduleValue, result);
  }
  return result as ModuleNamespace<Value>;
}
function toCommonJSNamespace(moduleValue: object): object {
  var namespace: object | undefined = (commonJSExportCache ??=
      new WeakMap()).get(moduleValue),
    descriptor: PropertyDescriptor | undefined;
  if (namespace) {
    return namespace;
  }
  namespace = defineProperty({}, "__esModule", {
    value: true,
  });
  if (
    (moduleValue && typeof moduleValue === "object") ||
    typeof moduleValue === "function"
  ) {
    for (var property of getOwnPropertyNames(moduleValue)) {
      if (!hasOwnProperty.call(namespace, property)) {
        defineProperty(namespace, property, {
          get: readBoundProperty.bind(moduleValue, property),
          enumerable:
            !(descriptor = getOwnPropertyDescriptor(
              moduleValue,
              property,
            )) || descriptor.enumerable,
        });
      }
    }
  }
  commonJSExportCache.set(moduleValue, namespace);
  return namespace;
}
var commonJSExportCache: WeakMap<object, object> | undefined;
function initializeCommonJS(factory: (
      exports: Record<string, unknown>,
      record: { exports: unknown },
    ) => void,
    moduleRecord?: { exports: unknown }): (() => unknown) {
  return (): unknown => {
    moduleRecord ||
      factory(
        (moduleRecord = {
          exports: {},
        }).exports,
        moduleRecord,
      );
    return moduleRecord!.exports;
  };
}
function identity<Value>(item?: Value): Value | undefined {
  return item;
}
function defineLiveExports(target: object, exports: ExportGetters): void {
  for (var property in exports) {
    defineProperty(target, property, {
      get: exports[property],
      enumerable: true,
      configurable: true,
      set: replaceExportGetter.bind(exports, property),
    });
  }
}
function initializeOnce<Value>(initializer: ((signal: 0) => Value) | 0 | undefined,
    result?: Value): (() => Value | undefined) {
  return (): Value | undefined => {
    initializer && (result = initializer((initializer = 0)));
    return result;
  };
}
const dynamicRequire: RequireFunction = ((requireFunction: RequireFunction): RequireFunction =>
  typeof require !== "undefined"
    ? require
    : typeof Proxy !== "undefined"
      ? new Proxy(requireFunction, {
          get: (target: RequireFunction, property: PropertyKey): unknown =>
            (
              (typeof require !== "undefined"
                ? require
                : target) as unknown as Record<PropertyKey, unknown>
            )[property],
        })
      : requireFunction)(function (this: unknown, moduleName: string): unknown {
  if (typeof require !== "undefined") {
    return (require as unknown as RequireFunction).apply(this, arguments);
  }
  throw Error('Dynamic require of "' + moduleName + '" is not supported');
});
var accentColorNames: string[];
function readBoundProperty(this: object, property: PropertyKey): unknown {
  return (this as Record<PropertyKey, unknown>)[property];
}
function replaceExportGetter(
  this: ExportGetters,
  property: string,
  exportedValue: unknown,
): void {
  this[property] = identity.bind(null, exportedValue);
}
export {
  accentColorNames,
  commonJSExportCache,
  commonJSNamespaceCache,
  createObject,
  defineLiveExports,
  defineProperty,
  dynamicRequire,
  esmNamespaceCache,
  getOwnPropertyDescriptor,
  getOwnPropertyNames,
  getPrototypeOf,
  identity,
  initializeCommonJS,
  initializeOnce,
  readBoundProperty,
  replaceExportGetter,
  toCommonJSNamespace,
  toModuleNamespace,
};
export function set_accentColorNames(names: any): any {
  accentColorNames = names;
  return names;
}
