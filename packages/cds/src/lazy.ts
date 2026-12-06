/** 惰性初始化：首次调用执行 factory，之后直接返回；失败时缓存并重抛同一个错误。 */
export function initializeOnce(factory: () => void): () => void {
  let state: { done: true } | { error: unknown } | null = null;
  return () => {
    if (state) {
      if ("error" in state) throw state.error;
      return;
    }
    try {
      factory();
      state = { done: true };
    } catch (error) {
      state = { error };
      throw error;
    }
  };
}
