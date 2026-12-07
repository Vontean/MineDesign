/** Restored application module; prepare first, initialize in original order. */
import { awaitHostCapability, hasCapabilityMethod, resolveHostCapability } from "./host-capabilities";

/** 当前用户的公开资料。 */
interface UserProfile {
  name: string;
  avatarUrl: string;
  color: string;
}
type UserCapabilityMethod = (...args: unknown[]) => unknown;

const PlatformUserCapabilitiesHandler = (items?: unknown): items is string =>
  typeof items == "string" && items.length > 0;
async function getUserCapabilityMethod(
  methodName: string,
): Promise<UserCapabilityMethod | undefined> {
  let value = await resolveHostCapability(
    "user",
    hasCapabilityMethod(methodName),
  );
  return value === null ? undefined : value[methodName].bind(value);
}
async function readUserCapability<T>(
  methodName: string,
  isValid: (value: unknown) => value is T,
): Promise<T | null> {
  let value = await getUserCapabilityMethod(methodName);
  if (!value) return null;
  try {
    let result = await value();
    return isValid(result) ? result : null;
  } catch {
    return null;
  }
}
function getCurrentUserId(): Promise<string | null> {
  return readUserCapability("id", PlatformUserCapabilitiesHandler);
}
async function getCurrentUserCanEdit(): Promise<boolean | null> {
  let value = await getUserCapabilityMethod("canEdit");
  if (!value) return null;
  try {
    let canEdit = await value();
    return canEdit === true ? true : canEdit === false ? false : null;
  } catch {
    return null;
  }
}
async function getCurrentUserPermission(
  permission: string,
): Promise<boolean | null> {
  let value = await getUserCapabilityMethod("can");
  if (!value) return null;
  try {
    let allowed = await value(permission);
    return typeof allowed == "boolean" ? allowed : null;
  } catch {
    return null;
  }
}
async function getUserProfiles(
  items: string[],
): Promise<Map<string, UserProfile>> {
  let entries: Map<string, UserProfile> = new Map(),
    value =
      items.length > 0
        ? await getUserCapabilityMethod("profiles")
        : undefined;
  if (!value) return entries;
  let callback = (candidate?: unknown): string =>
    typeof candidate == "string" ? candidate : "";
  try {
    let profiles = await value(items);
    if (typeof profiles != "object" || profiles === null) return entries;
    for (let userId of items) {
      // 上面已确认 profiles 是非空对象，可按用户 id 读取成员。
      let profile = Object.hasOwn(profiles, userId)
        ? (profiles as Record<string, unknown>)[userId]
        : undefined;
      if (typeof profile != "object" || profile === null) continue;
      // 上面已确认 profile 是非空对象，按资料字段读取。
      let {
        name: name,
        avatarUrl: avatarUrl,
        color: color,
      }: { name?: unknown; avatarUrl?: unknown; color?: unknown } =
        profile as { name?: unknown; avatarUrl?: unknown; color?: unknown };
      entries.set(userId, {
        name: callback(name),
        avatarUrl: callback(avatarUrl),
        color: callback(color),
      });
    }
  } catch {}
  return entries;
}
async function getUserNames(
  userIds: string[],
): Promise<Map<string, string>> {
  let entries: Map<string, string> = new Map();
  for (let [value, profile] of await getUserProfiles(userIds))
    profile.name !== "" && entries.set(value, profile.name);
  return entries;
}
async function awaitCurrentUserCanEdit(): Promise<boolean | null> {
  let value = await awaitHostCapability(
    "user",
    hasCapabilityMethod("canEdit"),
  );
  if (value === null) return null;
  try {
    let canEdit = await value.canEdit.call(value);
    return canEdit === true ? true : canEdit === false ? false : null;
  } catch {
    return null;
  }
}
async function getCurrentUserProfile(): Promise<{
  name: string;
  color: string;
} | null> {
  let value = await resolveHostCapability(
    "user",
    hasCapabilityMethod("me"),
  );
  if (value === null) return null;
  try {
    // 宿主 me 方法返回用户资料对象；下面逐字段校验。
    let profile = (await value.me.call(value)) as {
      name?: unknown;
      color?: unknown;
    } | null;
    return typeof profile != "object" || profile === null
      ? null
      : {
          name: typeof profile.name == "string" ? profile.name : "",
          color: typeof profile.color == "string" ? profile.color : "",
        };
  } catch {
    return null;
  }
}
export {
  awaitCurrentUserCanEdit,
  getCurrentUserCanEdit,
  getCurrentUserId,
  getCurrentUserPermission,
  getCurrentUserProfile,
  getUserCapabilityMethod,
  getUserNames,
  getUserProfiles,
  PlatformUserCapabilitiesHandler,
  readUserCapability,
};
