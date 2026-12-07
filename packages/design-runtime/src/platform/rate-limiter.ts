/** Restored application module; prepare first, initialize in original order. */
const PlatformRateLimiterResolvedValue = 2 * 1024 * 1024;
const TokenBucket = class {
  constructor(capacity: number, tokensPerSecond: number) {
    this.cap = capacity;
    this.refillPerSec = tokensPerSecond;
    this.tokens = capacity;
  }
  cap: number;
  refillPerSec: number;
  tokens: number;
  last: number = performance.now();
  take() {
    let value = performance.now();
    this.tokens = Math.min(
      this.cap,
      this.tokens + ((value - this.last) / 1e3) * this.refillPerSec,
    );
    this.last = value;
    return this.tokens < 1 ? false : ((this.tokens -= 1), true);
  }
};
var externalLinkLimiter: InstanceType<typeof TokenBucket>;
function errorMessage(error?: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
export {
  errorMessage,
  externalLinkLimiter,
  PlatformRateLimiterResolvedValue,
  TokenBucket,
};

// 创建时读取宿主的 performance，并为本次运行初始化限流额度。
export function installPlatformRateLimiter(): () => void {
  return () => {
    externalLinkLimiter = new TokenBucket(1, 1);
  };
}
