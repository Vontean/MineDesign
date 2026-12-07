/** Restored application module; prepare first, initialize in original order. */
import {
  type Dynamic,
} from "../runtime-types";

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
const externalLinkLimiter = new TokenBucket(1, 1);
function errorMessage(error?: Dynamic) {
  return error instanceof Error ? error.message : String(error);
}
export {
  errorMessage,
  externalLinkLimiter,
  PlatformRateLimiterResolvedValue,
  TokenBucket,
};
