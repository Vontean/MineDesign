// 本文件的函数体会经 `toString()` 注入预览页，必须自包含，不能引用模块作用域。

/** 暂存的动画状态：`a` 动画，`ct` 原来的时间点，`paused` 是否由我们暂停。 */
interface AnimationState {
  a: Animation;
  ct: CSSNumberish | null;
  paused?: boolean;
}

/** 需要探测"首帧是否不可见"的循环动画元素。 */
interface AnimatedElementProbe {
  a: Animation;
  ct: CSSNumberish | null;
  start: number;
  dur: number;
  el: Element;
  pseudo: string | null;
}

/**
 * 把页面里"尚未开始"或"页面隐藏时仍在跑"的有限动画跳到结束帧（截图看到的是动画结束状态）。
 * 返回恢复函数：把动画放回原来的时间点并按需继续播放。
 */
function captureAnimationStates(documentRoot?: Document | null): () => void {
  let items: AnimationState[] = [];
  if (documentRoot)
    try {
      let value = documentRoot.getAnimations ? documentRoot.getAnimations() : [];
      for (let animation of value)
        try {
          let timing = animation.effect?.getComputedTiming
            ? animation.effect.getComputedTiming()
            : null;
          if (
            !timing ||
            !isFinite(timing.endTime as number) ||
            (animation.timeline &&
              !(animation.timeline instanceof DocumentTimeline))
          )
            continue;
          let isPending = animation.pending && animation.startTime === null,
            isHiddenRunning = documentRoot.hidden && animation.playState === "running";
          if (!isPending && !isHiddenRunning) continue;
          let state: AnimationState = {
            a: animation,
            ct: animation.currentTime,
            paused: false,
          };
          items.push(state);
          isPending || (animation.pause(), (state.paused = true));
          animation.currentTime = timing.endTime as number;
        } catch {}
    } catch {}
  return function (): void {
    for (let value = items.length - 1; value >= 0; value--) {
      let animationState = items[value];
      try {
        animationState.a.currentTime = animationState.ct;
      } catch {}
      try {
        animationState.paused && animationState.a.play();
      } catch {}
    }
  };
}
/**
 * 把无限循环的动画对齐到一个稳定帧（延迟之后的起点；起点完全透明或不可见时改取半周期）。
 * 返回恢复函数：把动画放回原来的时间点。
 */
function captureAnimationStyles(documentRoot?: Document | null): () => void {
  let items: AnimationState[] = [];
  if (documentRoot)
    try {
      let value = documentRoot.defaultView && documentRoot.defaultView.getComputedStyle,
        animatedElements: AnimatedElementProbe[] = [],
        animations = documentRoot.getAnimations ? documentRoot.getAnimations() : [];
      for (let animation of animations)
        try {
          let timing = animation.effect?.getComputedTiming
            ? animation.effect.getComputedTiming()
            : null;
          if (
            !timing ||
            isFinite(timing.endTime as number) ||
            (animation.timeline &&
              !(animation.timeline instanceof DocumentTimeline)) ||
            animation.playState !== "running"
          )
            continue;
          let state: AnimationState = {
            a: animation,
            ct: animation.currentTime,
          };
          items.push(state);
          let delay = (timing.delay as number) || 0,
            duration = (timing.duration as number) || 0,
            startTime =
              delay >= 0 || !duration
                ? delay
                : delay + Math.ceil(-delay / duration) * duration;
          animation.currentTime = startTime;
          let effect = animation.effect as KeyframeEffect | null,
            targetElement = effect && effect.target;
          value &&
            targetElement &&
            targetElement.nodeType === 1 &&
            duration &&
            animatedElements.push({
              a: animation,
              ct: state.ct,
              start: startTime,
              dur: duration,
              el: targetElement,
              pseudo: (effect && effect.pseudoElement) || null,
            });
        } catch {}
      for (let index = 0; index < animatedElements.length; index++)
        try {
          let animatedElement = animatedElements[index],
            callback = (): boolean => {
              let computedStyle = (value as Window["getComputedStyle"])(animatedElement.el, animatedElement.pseudo);
              if (
                computedStyle.opacity === "0" ||
                computedStyle.visibility === "hidden" ||
                computedStyle.display === "none"
              )
                return true;
              let transform = computedStyle.transform || "";
              if (transform.indexOf("matrix(") === 0) {
                let matrixValues = transform.slice(7, -1).split(",");
                return (
                  Math.abs(
                    Number(matrixValues[0]) * Number(matrixValues[3]) -
                      Number(matrixValues[1]) * Number(matrixValues[2]),
                  ) < 1e-6
                );
              }
              if (transform.indexOf("matrix3d(") === 0) {
                let matrixValues = transform.slice(9, -1).split(",");
                return Number(matrixValues[0]) === 0 || Number(matrixValues[5]) === 0;
              }
              return false;
            };
          callback() &&
            ((animatedElement.a.currentTime = animatedElement.start + animatedElement.dur / 2),
            callback() && (animatedElement.a.currentTime = animatedElement.ct));
        } catch {}
    } catch {}
  return function (): void {
    for (let value = items.length - 1; value >= 0; value--)
      try {
        items[value].a.currentTime = items[value].ct;
      } catch {}
  };
}
export {
  captureAnimationStates,
  captureAnimationStyles,
};
