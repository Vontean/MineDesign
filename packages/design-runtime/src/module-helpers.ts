/** Restored application module; prepare first, initialize in original order. */

/** 复制模块自身导出得到的命名空间：成员与源模块同名同类型，另带打包器的 default 标记。
 * 本包调用方都传 hasDefaultExport，因此 default 一定存在。 */
export type ModuleNamespace<Value extends object> = {
  [Key in keyof Value]: Value[Key];
} & { readonly default: Value; readonly __esModule?: boolean };

var createObject: (prototype: object | null) => object;
var defineProperty: (target: object, key: PropertyKey, descriptor: PropertyDescriptor) => object;
var getOwnPropertyDescriptor: (target: object, key: PropertyKey) => PropertyDescriptor | undefined;
var getOwnPropertyNames: (target: object) => string[];
var getPrototypeOf: (target: object) => object | null;
var hasOwnProperty: (this: object, key: PropertyKey) => boolean;
var initializeOnce: <Value>(
  factory?: ((signal: 0) => Value) | 0,
  moduleExports?: Value,
  errorState?: [unknown],
) => () => Value | undefined;
var initializeCommonJS: (
  factory: (exports: Record<string, unknown>, record: { exports: unknown }) => void,
  moduleRecord?: { exports: unknown } | 0,
) => () => unknown;
var defineLiveExports: (target: object, exports: Record<string, () => unknown>) => void;
var copyModuleProperties: (
  target: object,
  source?: object,
  defaultKey?: unknown,
  propertyDescriptor?: PropertyDescriptor,
) => object;
var toModuleNamespace: <Value extends object>(
  moduleValue?: Value,
  hasDefaultExport?: unknown,
  target?: object,
) => ModuleNamespace<Value>;
export {
  copyModuleProperties,
  createObject,
  defineLiveExports,
  defineProperty,
  getOwnPropertyDescriptor,
  getOwnPropertyNames,
  getPrototypeOf,
  initializeCommonJS,
  initializeOnce,
  toModuleNamespace,
};
export function installModuleHelpers(): () => void {
  return () => {
    createObject = Object.create;
    defineProperty = Object.defineProperty;
    getOwnPropertyDescriptor = Object.getOwnPropertyDescriptor;
    getOwnPropertyNames = Object.getOwnPropertyNames;
    getPrototypeOf = Object.getPrototypeOf;
    hasOwnProperty = Object.prototype.hasOwnProperty;
    initializeOnce =
      <Value>(factory?: ((signal: 0) => Value) | 0, moduleExports?: Value, errorState?: [unknown]): (() => Value | undefined) =>
      (): Value | undefined => {
        if (errorState) throw errorState[0];
        try {
          factory && (moduleExports = factory((factory = 0)));
          return moduleExports;
        } catch (value: unknown) {
          throw ((errorState = [value]), value);
        }
      };
    initializeCommonJS =
      (moduleValue: (exports: Record<string, unknown>, record: { exports: unknown }) => void, moduleExports?: { exports: unknown } | 0): (() => unknown) =>
      (): unknown => {
        try {
          moduleExports ||
            moduleValue(
              (moduleExports = {
                exports: {},
              }).exports,
              moduleExports,
            );
          // 上面的 || 保证 moduleExports 此时已有值，与原来一样缺调用方时抛错。
          return moduleExports!.exports;
        } catch (value: unknown) {
          throw ((moduleExports = 0), value);
        }
      };
    defineLiveExports = (target: object, exports: Record<string, () => unknown>): void => {
      for (var value in exports)
        defineProperty(target, value, {
          get: exports[value],
          enumerable: true,
        });
    };
    copyModuleProperties = (
      target: object,
      source?: object,
      defaultKey?: unknown,
      propertyDescriptor?: PropertyDescriptor,
    ): object => {
      if (
        (source && typeof source == "object") ||
        typeof source == "function"
      )
        for (let propertyName of getOwnPropertyNames(source))
          !hasOwnProperty.call(target, propertyName) &&
            propertyName !== defaultKey &&
            defineProperty(target, propertyName, {
              // 进入该分支时 source 已是对象或函数，按属性名读取它的自有导出。
              get: (): unknown => (source as Record<string, unknown>)[propertyName],
              enumerable:
                !(propertyDescriptor = getOwnPropertyDescriptor(source, propertyName)) ||
                propertyDescriptor.enumerable,
            });
      return target;
    };
    // 运行时把同一模块的全部导出复制到新对象，成员与源模块一致；泛型签名只是描述这件事。
    toModuleNamespace = ((moduleValue?: { __esModule?: unknown }, hasDefaultExport?: unknown, target?: object): object => (
      (target = moduleValue != null ? createObject(getPrototypeOf(moduleValue)) : {}),
      copyModuleProperties(
        hasDefaultExport || !moduleValue || !moduleValue.__esModule
          ? defineProperty(target, "default", {
              value: moduleValue,
              enumerable: true,
            })
          : target,
        moduleValue,
      )
      // 运行时把同一模块的全部导出复制到新对象，成员与源模块一致；泛型签名只是描述这件事。
    )) as typeof toModuleNamespace;
  };
}
