/** 惰性初始化：首次调用执行 factory，之后直接返回；失败时缓存并重抛同一个错误。 */
export function initializeOnce(factory: () => void): () => void {
  let pending: (() => void) | null = factory;
  let failure: [unknown] | null = null;
  return () => {
    if (failure) throw failure[0];
    if (!pending) return;
    // 与 runtime 原实现一致：执行前先标记为已用，执行过程中的重入调用直接返回
    const run = pending;
    pending = null;
    try {
      run();
    } catch (error) {
      failure = [error];
      throw error;
    }
  };
}
