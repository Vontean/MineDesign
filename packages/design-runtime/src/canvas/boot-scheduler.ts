/** 画板预览的启动排队：同一时刻只让一个画板启动，用户正在操作时推迟，按距离视口的远近排序。 */

/** 调度所需的外部信息，由画布交互层提供。 */
export interface BootEnvironment {
  /** 用户最近一次操作的时间（performance.now 刻度）；没有时为 null */
  busySince(): number | null;
  /** 画板的启动优先级，越小越先；负数表示不用排队，立即启动 */
  rank(file: string): number;
}

interface WaitingBoot {
  file: string;
  grant: () => void;
}

const defaultBootEnvironment: BootEnvironment = {
  busySince: () => null,
  rank: () => 0,
};

/** 用户操作后这么久内不启动新画板（毫秒）。 */
const userBusyWindowMs = 2e3;
/** 用户忙碌时，再次尝试排队的间隔（毫秒）。 */
const busyRetryMs = 120;
/** 授权启动后，画板迟迟不报告完成时自动让位的时限（毫秒）。 */
const bootTimeoutMs = 2500;

/** 当前时钟，毫秒；与 BootEnvironment.busySince 同一刻度。 */
export function artboardBootClock(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

export class ArtboardBootScheduler {
  private env: BootEnvironment = defaultBootEnvironment;
  private waiting: WaitingBoot[] = [];
  private booting = new Map<string, ReturnType<typeof setTimeout>>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private booted = 0;

  /** 换上调度环境；传 null 恢复默认并清零已启动计数（用户忙碌的判断从下一个画板开始）。 */
  configure(environment: BootEnvironment | null): void {
    this.env = environment ?? defaultBootEnvironment;
    environment === null && (this.booted = 0);
  }

  /**
   * 为画板排队，轮到时调用 grant。rank 为负的画板立即启动。
   * 同一画板重复申请会替换之前的；返回取消排队的函数（已授权的启动不受影响）。
   */
  request(file: string, grant: () => void): () => void {
    this.drop(file);
    this.waiting = this.waiting.filter((waitingItem) => waitingItem.file !== file);
    const state: WaitingBoot = { file, grant };
    this.env.rank(file) < 0 ? this.start(state) : (this.waiting.push(state), this.pump());
    return () => {
      const waitingIndex = this.waiting.indexOf(state);
      waitingIndex >= 0 && this.waiting.splice(waitingIndex, 1);
    };
  }

  /** 画板启动完成（或放弃）：让出名额，唤醒下一个。 */
  done(file: string): void {
    const length = this.waiting.length;
    this.waiting = this.waiting.filter((waitingItem) => waitingItem.file !== file);
    (this.drop(file) || this.waiting.length !== length) && this.pump();
  }

  /** 让排队中的画板立即启动，不再等待；file 为空或不在排队中时无事发生。 */
  expedite(file: string | undefined): void {
    const waitingIndex = this.waiting.findIndex((waitingItem) => waitingItem.file === file);
    waitingIndex >= 0 && this.start(this.waiting.splice(waitingIndex, 1)[0]);
  }

  /** 已授权启动、还没完成的画板数。 */
  get inFlight(): number {
    return this.booting.size;
  }

  private drop(file: string): boolean {
    const entry = this.booting.get(file);
    return entry === undefined ? false : (clearTimeout(entry), this.booting.delete(file), (this.booted += 1), true);
  }

  private start(waitingItem: WaitingBoot): void {
    this.booting.set(waitingItem.file, setTimeout(() => this.done(waitingItem.file), bootTimeoutMs));
    waitingItem.grant();
  }

  private pump(): void {
    this.timer != null && (clearTimeout(this.timer), (this.timer = null));
    const busySince = this.env.busySince();
    const isUserBusy = this.booted > 0 && busySince != null && artboardBootClock() - busySince < userBusyWindowMs;
    for (; !isUserBusy && this.waiting.length > 0 && this.booting.size < 1; ) this.start(this.next());
    isUserBusy && this.waiting.length > 0 && (this.timer = setTimeout(() => this.pump(), busyRetryMs));
  }

  private next(): WaitingBoot {
    let index = 0;
    let bestRank = this.env.rank(this.waiting[0].file);
    for (let count = 1; count < this.waiting.length; count++) {
      const rank = this.env.rank(this.waiting[count].file);
      rank < bestRank && ((index = count), (bestRank = rank));
    }
    return this.waiting.splice(index, 1)[0];
  }
}

/** 全局唯一的启动调度器。 */
export const artboardBootScheduler = new ArtboardBootScheduler();
