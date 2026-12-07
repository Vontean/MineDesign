/** Optional Chromium API used by the original color picker. */
interface EyeDropper {
  open(options?: { signal?: AbortSignal }): Promise<{ sRGBHex: string }>;
}
declare var EyeDropper: {
  prototype: EyeDropper;
  new (): EyeDropper;
};

declare module "lottie-web/build/player/lottie_light" {
  export interface LottieAnimationItem {
    totalFrames: number;
    currentFrame: number;
    frameRate: number;
    isPaused: boolean;
    play(): void;
    pause(): void;
    stop(): void;
    goToAndStop(value: number, isFrame?: boolean): void;
    goToAndPlay(value: number, isFrame?: boolean): void;
    destroy(): void;
    addEventListener(name: string, callback: () => void): void;
    removeEventListener(name: string, callback: () => void): void;
  }
  export interface LottieLoadConfig {
    container: Element;
    renderer?: "svg" | "canvas" | "html";
    loop?: boolean | number;
    autoplay?: boolean;
    animationData?: unknown;
    rendererSettings?: {
      preserveAspectRatio?: string;
      progressiveLoad?: boolean;
    };
  }
  const lottie: {
    loadAnimation(params: LottieLoadConfig): LottieAnimationItem;
  };
  export default lottie;
}
