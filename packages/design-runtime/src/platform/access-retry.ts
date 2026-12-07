/** Restored application module; prepare first, initialize in original order. */
import type { HotFileError } from "../contracts/hot-reload";
import { isNarrowedFileContext } from "./file-content";

/** 文件列表行的最小形状；具体端口会带更多字段。 */
interface WritableFileRow {
  path: string;
  sha256: string;
}
type FileListing<Row> = Row[] & { narrowed?: boolean };
interface WritableFileAccess<Row> {
  mayWrite?: boolean;
  narrowed?: boolean;
  listUnlessNarrowed?: () => Promise<FileListing<Row>>;
  list(): Promise<FileListing<Row>>;
}
interface RetryTimers {
  setTimeout(callback: (value?: unknown) => void, delayMs?: number): unknown;
}
interface AccessFailure {
  status?: unknown;
}
/**
 * 重试结果的返回形状：调用方把结果标成 unknown 的，都是读文件列表的场景；
 * 其余类型原样保留，因此这个交叉不会改变具体调用方看到的结果类型。
 */
type RetryResult<T> = T &
  (unknown extends T ? FileListing<WritableFileRow> : unknown);

const PlatformAccessRetryItems = [50, 100, 200, 400, 800];
function isRetryableAccessFailure(error?: unknown): boolean {
  // 上抛错误可能不是对象；可选链与类型读取都不产生新的运行时分支。
  let value = (error as AccessFailure | null | undefined)?.status;
  return value === 401 || value === 403 || value === 404;
}
async function listWritableFiles<Row>(
  access: WritableFileAccess<Row>,
): Promise<FileListing<Row>> {
  if (
    access.mayWrite === true &&
    typeof access.listUnlessNarrowed == "function"
  )
    return await access.listUnlessNarrowed();
  let value = await access.list();
  if (
    access.mayWrite === true &&
    isNarrowedFileContext(value, access)
  )
    throw {
      code: "http",
      status: 403,
      narrowed: true,
      message: "_files.json: marked as narrowed",
    };
  return value;
}
async function retryAccessFailure<T>(
  operation: () => Promise<T>,
  retryOptions?: RetryTimers | null,
  onRetry?: (attempt: number, error: HotFileError) => void,
  items: readonly number[] = PlatformAccessRetryItems,
): Promise<RetryResult<T>> {
  let value: RetryTimers = retryOptions ?? {
    setTimeout: (resolve: (value?: unknown) => void, delay?: number | undefined) =>
      setTimeout(resolve, delay),
  };
  for (let index = 0; ; index++)
    try {
      // 成功时返回值就是 operation 的结果，与 RetryResult 描述一致。
      return (await operation()) as RetryResult<T>;
    } catch (error) {
      if (index >= items.length || !isRetryableAccessFailure(error))
        throw error;
      // 重试只处理文件端口抛出的错误，形状与 HotFileError 一致。
      onRetry?.(index + 1, error as HotFileError);
      await new Promise((resolveAttempt: (value?: unknown) => void) => {
        value.setTimeout(resolveAttempt, items[index]);
      });
    }
}
export {
  isRetryableAccessFailure,
  listWritableFiles,
  PlatformAccessRetryItems,
  retryAccessFailure,
};
