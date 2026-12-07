/** Restored injected script; compiled as an isolated IIFE before insertion into a preview. */
/** 存储后端只用到这几项能力；原生 Storage 与内存兜底都满足。 */
interface StorageBackend {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
/** 命名空间内的存储视图：与 Storage 的读取接口一致，另带 clear。 */
interface ScopedStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
  clear(): void;
  [name: string]: unknown;
}
(function (this: unknown, ..._scriptArgs: unknown[]): void {
  var STORAGE_KEY_PREFIX = "page:";
  var createMemoryStorage = function (
    this: unknown,
    ..._createMemoryArgs: unknown[]
  ): StorageBackend {
    var entries: Record<string, string> = Object.create(null);
    return {
      getItem: function (
        this: unknown,
        key: string,
        ..._getItemArgs: unknown[]
      ): string | null {
        return key in entries ? entries[key] : null;
      },
      setItem: function (
        this: unknown,
        key: string,
        itemValue: string,
        ..._setItemArgs: unknown[]
      ): void {
        entries[key] = String(itemValue);
      },
      removeItem: function (
        this: unknown,
        key: string,
        ..._removeItemArgs: unknown[]
      ): void {
        delete entries[key];
      },
      key: function (
        this: unknown,
        index: number,
        ..._keyArgs: unknown[]
      ): string | null {
        var keys = Object.keys(entries);
        index = Math.floor(Number(index)) || 0;
        return index >= 0 && index < keys.length ? keys[index] : null;
      },
      get length(): number {
        return Object.keys(entries).length;
      },
    };
  };
  var scopeStorage = function (
    this: unknown,
    storage: StorageBackend,
    ..._scopeArgs: unknown[]
  ): ScopedStorage {
    var listScopedKeys = function (
      this: unknown,
      ..._listArgs: unknown[]
    ): string[] {
      var scopedKeys: string[] = [];
      // MineDesign: restorer fix — read the scoped storage `n` (`real` in the original script); the restored code read
      // `length.length` / `length.key` off the loop bound, which is undefined, so listing an artboard's keys threw.
      for (
        var index = 0, length = storage.length;
        index < length;
        index++
      ) {
        var key = storage.key(index);
        if (key !== null && key.indexOf(STORAGE_KEY_PREFIX) === 0)
          scopedKeys.push(key.slice(STORAGE_KEY_PREFIX.length));
      }
      return scopedKeys;
    };
    var scopedStorage: ScopedStorage = {
      getItem: function (
        this: unknown,
        key: string,
        ..._getItemArgs: unknown[]
      ): string | null {
        return storage.getItem(STORAGE_KEY_PREFIX + String(key));
      },
      setItem: function (
        this: unknown,
        key: string,
        itemValue: string,
        ..._setItemArgs: unknown[]
      ): void {
        storage.setItem(STORAGE_KEY_PREFIX + String(key), String(itemValue));
      },
      removeItem: function (
        this: unknown,
        key: string,
        ..._removeItemArgs: unknown[]
      ): void {
        storage.removeItem(STORAGE_KEY_PREFIX + String(key));
      },
      clear: function (
        this: unknown,
        ..._clearArgs: unknown[]
      ): void {
        listScopedKeys().forEach(function (
          this: unknown,
          key: string,
          ..._eachKeyArgs: unknown[]
        ): void {
          storage.removeItem(STORAGE_KEY_PREFIX + key);
        });
      },
      key: function (
        this: unknown,
        index: number,
        ..._keyArgs: unknown[]
      ): string | null {
        var keys = listScopedKeys();
        index = Math.floor(Number(index)) || 0;
        return index >= 0 && index < keys.length ? keys[index] : null;
      },
      get length(): number {
        return listScopedKeys().length;
      },
    };
    if (typeof Proxy !== "function") return scopedStorage;
    var isStoredKey = function (
      this: unknown,
      property: string,
      ..._predicateArgs: unknown[]
    ): boolean {
      return (
        typeof property === "string" && !(property in scopedStorage) && property !== "length"
      );
    };
    return new Proxy<ScopedStorage>(scopedStorage, {
      get: function (
        this: unknown,
        _target: ScopedStorage,
        property: string,
        ..._getArgs: unknown[]
      ): unknown {
        if (property === "length") return listScopedKeys().length;
        if (property in scopedStorage) return scopedStorage[property];
        if (!isStoredKey(property)) return undefined;
        var storedValue = storage.getItem(STORAGE_KEY_PREFIX + property);
        return storedValue === null ? undefined : storedValue;
      },
      set: function (
        this: unknown,
        _target: ScopedStorage,
        property: string,
        itemValue: string,
        ..._setArgs: unknown[]
      ): boolean {
        if (isStoredKey(property)) storage.setItem(STORAGE_KEY_PREFIX + property, String(itemValue));
        return true;
      },
      deleteProperty: function (
        this: unknown,
        _target: ScopedStorage,
        property: string,
        ..._deleteArgs: unknown[]
      ): boolean {
        if (isStoredKey(property)) storage.removeItem(STORAGE_KEY_PREFIX + property);
        return true;
      },
      has: function (
        this: unknown,
        _target: ScopedStorage,
        property: string,
        ..._hasArgs: unknown[]
      ): boolean {
        return (
          property in scopedStorage ||
          property === "length" ||
          (isStoredKey(property) && storage.getItem(STORAGE_KEY_PREFIX + property) !== null)
        );
      },
      ownKeys: function (
        this: unknown,
        ..._ownKeysArgs: unknown[]
      ): string[] {
        return listScopedKeys();
      },
      getOwnPropertyDescriptor: function (
        this: unknown,
        _target: ScopedStorage,
        property: string,
        ..._descriptorArgs: unknown[]
      ): PropertyDescriptor | undefined {
        if (!isStoredKey(property)) return undefined;
        var storedValue = storage.getItem(STORAGE_KEY_PREFIX + property);
        return storedValue === null
          ? undefined
          : {
              value: storedValue,
              writable: true,
              enumerable: true,
              configurable: true,
            };
      },
    });
  };
  var nativeStorageByKind: Record<string, StorageBackend> = {};
  var scopedStorageByKind: Record<string, ScopedStorage> = {};
  ["localStorage", "sessionStorage"].forEach(function (
    this: unknown,
    storageKind: string,
    ..._storageKindArgs: unknown[]
  ): void {
    var storage: StorageBackend | null = null;
    try {
      storage = window[storageKind];
    } catch (value_e: unknown) {
      storage = null;
    }
    if (!storage || typeof storage.getItem !== "function") storage = createMemoryStorage();
    nativeStorageByKind[storageKind] = storage;
    scopedStorageByKind[storageKind] = scopeStorage(storage);
    try {
      Object.defineProperty(window, storageKind, {
        value: scopedStorageByKind[storageKind],
        configurable: true,
      });
    } catch (value_e: unknown) {}
  });
  /* 'storage' events, the same view: a write to the namespace (another artboard, another tab) reaches the page's listeners
   * with its own key and the scoped store as storageArea; anything else on this origin (the editor's stash and prefs, a key
   * outside the namespace) is not the page's and does not reach them. Registered first and capturing, so it runs before any
   * listener the page adds, onstorage included. */
  try {
    // 运行时保证：storage 事件由浏览器派发，回调收到的就是 StorageEvent。
    window.addEventListener(
      "storage",
      function (
        this: unknown,
        event: StorageEvent,
        ..._eventArgs: unknown[]
      ): void {
        if (!event.isTrusted)
          return; /* one the page dispatched itself (a same-window sync idiom): its own traffic, already in its own terms */
        var key = event.key;
        var scopedStorage: ScopedStorage | null =
          event.storageArea === nativeStorageByKind.localStorage
            ? scopedStorageByKind.localStorage
            : event.storageArea === nativeStorageByKind.sessionStorage
              ? scopedStorageByKind.sessionStorage
              : null;
        if (
          key === null ||
          (typeof key === "string" && key.indexOf(STORAGE_KEY_PREFIX) === 0)
        ) {
          /* a namespace key, or a whole-store clear (null): the page's, in its terms */
          try {
            Object.defineProperties(event, {
              key: {
                value: key === null ? null : key.slice(STORAGE_KEY_PREFIX.length),
                configurable: true,
              },
              storageArea: {
                value: scopedStorage,
                configurable: true,
              },
            });
          } catch (value_x: unknown) {
            event.stopImmediatePropagation();
          }
          return;
        }
        event.stopImmediatePropagation();
        // 监听函数按 StorageEvent 声明，注册 storage 事件时作为 EventListener 传入。
      } as EventListener,
      true,
    );
  } catch (value_e: unknown) {}
})();
