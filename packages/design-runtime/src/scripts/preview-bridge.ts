/** Restored injected script; compiled as an isolated IIFE before insertion into a preview. */
interface PreviewBridgeWindow {
  RTCPeerConnection?: unknown;
  webkitRTCPeerConnection?: unknown;
  __omEditor?: number;
  __omProjectRoot?: string;
}

/** 宿主发来的 eval 消息，形状由 previewGuard 协议约定。 */
interface PreviewEvalMessage {
  __om_eval?: number;
  id?: unknown;
  code: string;
}

const text = "__ARROW_OWNER__";
(function (this: unknown, ..._extraArguments: unknown[]): void {
  /* WebRTC is an egress channel the CSP cannot close, and Frame's runtime
   * removes its constructors in the ARTIFACT realm only; this nested realm
   * gets the same treatment so an artboard starts from the platform's
   * baseline. (A page that goes looking can still find a constructor in a
   * fresh child realm - the residual Frame accepts for every artifact.) */
  // 运行时保证：这些构造器在部分运行环境中可能不存在，访问放在 try 内与原来一致。
  try {
    delete (window as PreviewBridgeWindow).RTCPeerConnection;
  } catch (value_e: unknown) {}
  try {
    delete (window as PreviewBridgeWindow).webkitRTCPeerConnection;
  } catch (value_e: unknown) {}
  // 同上：构造器可能不存在，赋值失败由 try 吞掉。
  try {
    (window as PreviewBridgeWindow).RTCPeerConnection = undefined;
  } catch (value_e: unknown) {}
  try {
    (window as PreviewBridgeWindow).webkitRTCPeerConnection = undefined;
  } catch (value_e: unknown) {}
  var parent: Window = window.parent;
  if (!parent || parent === window) return;
  /* Liveness handshake (previewGuard.ts): mint a channel, keep one end
   * in this closure, hand the other to the host before any authored
   * byte runs. The port is a capability, not text - it cannot be read
   * out of the document or serialized into a data:/blob: replacement,
   * and it dies with this realm - so a pong is proof the document the
   * HOST assembled is the one alive in the frame. The host binds the
   * first hello per generation; nothing authored runs earlier, so this
   * one always wins that race. */
  try {
    /* The pong path is UNCURRIED at t=0: every native it touches is
     * captured as a value before any authored byte runs, and invoked
     * through a captured Reflect.apply - authored prototype poisoning
     * of MessagePort.prototype.postMessage or a trapping
     * MessageEvent.prototype.data getter must never see this port or
     * steal a send path. And every pong ECHOES the ping's nonce: a pong
     * is only proof of life for the ping that asked, so stale pongs
     * queued before a navigation prove nothing about the document that
     * replaced this one. */
    var apply = Reflect.apply;
    // 运行时保证：MessageEvent.prototype 定义了 data 访问器。
    var get: () => unknown = Object.getOwnPropertyDescriptor(
      MessageEvent.prototype,
      "data",
    )!.get!;
    var hasOwnProperty = Object.prototype.hasOwnProperty;
    var value_ch = new MessageChannel();
    var value_portPost = MessagePort.prototype.postMessage.bind(
      value_ch.port1,
    );
    value_ch.port1.onmessage = function (
      this: MessagePort,
      message: MessageEvent,
      ..._pingArgs: unknown[]
    ): void {
      var value_d: unknown = null;
      try {
        value_d = apply(get, message, []);
      } catch (value_e: unknown) {
        return;
      }
      if (value_d == null || typeof value_d !== "object") return;
      if (!apply(hasOwnProperty, value_d, ["__om_ping"])) return;
      try {
        // 运行时保证：ping 消息带 __om_ping 字段（上一步 hasOwnProperty 已确认）。
        value_portPost({
          __om_pong: (value_d as { __om_ping?: unknown }).__om_ping,
        });
      } catch (value_e: unknown) {}
    };
    parent.postMessage(
      {
        __om_hello: 1,
      },
      "*",
      [value_ch.port2],
    );
  } catch (value_e: unknown) {}
  /* Self-navigation tripwire: pagehide fires while THIS document is
   * being torn down. The message is DELIVERED after the document is
   * destroyed, so it arrives with e.source === null - the host accepts
   * exactly that shape (a live-source forgery of it only blanks the
   * forger's own preview). It is one tripwire, not the verdict: the
   * port probe above is what decides, on every load. The listener is
   * an unreachable closure - authored code has no reference to remove
   * it, and P is captured at t=0 before anything authored runs. */
  try {
    window.addEventListener(
      "pagehide",
      function (this: Window, ..._eventArgs: unknown[]): void {
        try {
          parent.postMessage(
            {
              __om_nav_away: 1,
            },
            "*",
          );
        } catch (value_e: unknown) {}
      },
    );
  } catch (value_e: unknown) {}
  /* Escape relay (np): while an artboard plays (full-window or in place)
   * keyboard focus lives in HERE, so the host cannot hear Esc - relay
   * it. Advisory only: the host acts on it solely to LEAVE Play, so a
   * forged relay can do nothing worse than end the sender's own play.
   * Capture phase, so authored handlers that stopPropagation still let
   * it through. */
  try {
    window.addEventListener(
      "keydown",
      function (
        this: Window,
        event: KeyboardEvent,
        ..._escapeArgs: unknown[]
      ): void {
        if (event.key !== "Escape" || event.repeat) return;
        try {
          parent.postMessage(
            {
              __om_escape: 1,
            },
            "*",
          );
        } catch (value_e: unknown) {}
      },
      true,
    );
  } catch (value_e: unknown) {}
  /* Step relay: ArrowLeft / ArrowRight for the host's full-window Previous / Next, which cannot hear keys pressed in here. Not sent: a chord,
   * a repeat, a script's event, a key for a field, arrow-key control or sideways-scrolling page, or one the design cancelled. */
  try {
    var value_ARROW_OWNER = text;
    var value_afterDispatch = window.setTimeout.bind(
      window,
    );
    var value_styleOf = window.getComputedStyle.bind(
      window,
    );
    /* the page itself scrolls sideways (by more than a stray scrollbar's width) and is not clipped there */
    var value_pageScrollsSideways = function (
      ..._scrollCheckArgs: unknown[]
    ): boolean {
      var scrollingElement = document.scrollingElement;
      if (
        !scrollingElement ||
        scrollingElement.scrollWidth - scrollingElement.clientWidth <= 24
      )
        return false;
      var value_clip = /hidden|clip/;
      var overflowX = value_styleOf(
        document.documentElement,
      ).overflowX;
      if (value_clip.test(overflowX)) return false;
      return (
        /auto|scroll/.test(overflowX) ||
        !(
          document.body &&
          value_clip.test(value_styleOf(document.body).overflowX)
        )
      );
    };
    /* a clicked box that scrolls sideways takes the arrows without having focus: remember where the last press landed */
    var value_lastPress: Element | null = null;
    window.addEventListener(
      "pointerdown",
      function (
        this: Window,
        event: PointerEvent,
        ..._styleCheckArgs: unknown[]
      ): void {
        // 运行时保证：pointerdown 的 composedPath/target 是 DOM 元素。
        value_lastPress =
          (event.composedPath && event.composedPath()[0]) as Element || event.target as Element;
      },
      true,
    );
    var value_ownsArrows = function (
      event: KeyboardEvent,
      ..._arrowCheckArgs: unknown[]
    ): boolean {
      // 运行时保证：事件的 composedPath 由 DOM 元素组成。
      var value_path = (event.composedPath
        ? event.composedPath()
        : [event.target]) as Element[];
      if (
        event.target === document.body ||
        event.target === document.documentElement
      ) {
        for (
          var value_p: Element | null = value_lastPress;
          value_p && value_p.nodeType === 1 && value_p.isConnected;
          value_p =
            value_p.parentElement ||
            // 运行时保证：parentNode 为 ShadowRoot 时宿主才是合法的父元素。
            (value_p.parentNode && (value_p.parentNode as ShadowRoot).host) ||
            null
        )
          value_path.push(value_p);
      }
      for (var index = 0; index < value_path.length; index += 1) {
        var value_n = value_path[index];
        if (!value_n || value_n.nodeType !== 1) continue;
        if (
          // 运行时保证：只有 HTMLElement 有 isContentEditable，其他元素读到 undefined。
          (value_n as HTMLElement).isContentEditable ||
          (value_n.matches && value_n.matches(value_ARROW_OWNER))
        )
          return true;
        /* a box in the design that scrolls sideways keeps its arrows too */
        if (
          value_n.scrollWidth - value_n.clientWidth > 24 &&
          /auto|scroll/.test(value_styleOf(value_n).overflowX)
        )
          return true;
      }
      return false;
    };
    window.addEventListener(
      "keydown",
      function (
        this: Window,
        event: KeyboardEvent,
        ..._arrowArgs: unknown[]
      ): void {
        if (
          (event.key !== "ArrowLeft" && event.key !== "ArrowRight") ||
          event.repeat ||
          !event.isTrusted
        )
          return;
        if (
          event.metaKey ||
          event.ctrlKey ||
          event.altKey ||
          event.shiftKey ||
          value_ownsArrows(event)
        )
          return;
        if (value_pageScrollsSideways()) return;
        var __om_step: number = event.key === "ArrowRight" ? 1 : -1;
        value_afterDispatch(function (
          this: Window,
          ..._defaultActionArgs: unknown[]
        ): void {
          if (event.defaultPrevented) return;
          try {
            parent.postMessage(
              {
                __om_step: __om_step,
              },
              "*",
            );
          } catch (value_e: unknown) {}
        }, 0);
      },
      false,
    );
  } catch (value_e: unknown) {}
  /* Link relay (advisory, not hardened). Any navigation here (even "#x", resolved off <base>) trips the
   * host's guard, so every anchor click is cancelled at capture - invisibly: the design (and the edit picker)
   * still read defaultPrevented as false, and their own preventDefault() means hands off. Otherwise, once the
   * click has dispatched: "#id" scrolls the frame to its target, external http(s) is handed to the host, and a
   * project path (href="Deck.dc.html") is offered to the host, which opens it only if it names an artboard. */
  try {
    var value_compatPage: boolean =
      (window as PreviewBridgeWindow).__omEditor ===
      1; /* a migrated page at its own URL (buildCompatDoc): links name pages by their project path, as its shim does */
    /* the project root (/_f/{ver}/project/) the runner stamped ahead of this script: a link is named relative to IT, so deck/a.html's
     * "b.html" reads deck/b.html and its "../index.html" reads index.html; read once, here, before anything authored runs */
    // 运行时保证：__omProjectRoot 由宿主注入，可能不存在。
    var value_projectRoot: string | null =
      value_compatPage &&
      typeof (window as PreviewBridgeWindow).__omProjectRoot === "string"
        ? (window as PreviewBridgeWindow).__omProjectRoot!
        : null;
    var linkSelector: string =
      "a[*|href],area[href]"; /* *| also catches SVG xlink:href */
    try {
      document.createElement("a").matches(linkSelector);
    } catch (value_e: unknown) {
      linkSelector = "a[href],area[href]";
    }
    /* A native control between the click and the link owns the click: in current engines these act without the link navigating... */
    var nativeControlSelector: string =
      "input[type=checkbox],input[type=radio],input[type=file],input[type=color],summary,label,video[controls],audio[controls]";
    /* ...while these (buttons, text/number/date/range inputs, selects) would still navigate it, so the navigation is cancelled but nothing opens. */
    var value_CONTROL_SEL: string = nativeControlSelector + ",button,input,select,textarea";
    /* a label counts only when it labels something, a summary only as its details' first summary: otherwise the link still navigates */
    var value_ownsClick = function (
      element: Element,
      ..._controlCheckArgs: unknown[]
    ): boolean {
      // 运行时保证：localName 为 label 时元素就是 HTMLLabelElement。
      if (element.localName === "label") return !!(element as HTMLLabelElement).control;
      if (element.localName !== "summary") return true;
      var parentNode = element.parentNode;
      return (
        !!parentNode &&
        // 运行时保证：唯一使用到的父节点形态是 details 元素。
        (parentNode as Element).localName === "details" &&
        (parentNode as Element).querySelector(":scope > summary") === element
      );
    };
    var value_hit = function (
      event: MouseEvent,
      ..._hitTestArgs: unknown[]
    ): { a: Element; control: Element | null } | null {
      // 运行时保证：事件的 composedPath 由 DOM 元素组成。
      var value_path = (event.composedPath
        ? event.composedPath()
        : [event.target]) as Element[];
      var clickedControl: Element | null = null;
      for (var index = 0; index < value_path.length; index += 1) {
        var value_n = value_path[index];
        if (!value_n || value_n.nodeType !== 1 || !value_n.matches) continue;
        if (value_n.matches(linkSelector))
          return {
            a: value_n,
            control: clickedControl,
          };
        if (
          clickedControl == null &&
          value_n.matches(value_CONTROL_SEL) &&
          value_ownsClick(value_n)
        )
          clickedControl = value_n;
      }
      return null;
    };
    var value_follow = function (
      element: Element,
      isMiddleClick?: boolean,
      ..._followArgs: unknown[]
    ): void {
      var value_raw: string = String(
        element.getAttribute("href") || "",
      ).trim();
      if (value_raw === "")
        return; /* SVG xlink-only anchors, empty href: cancelled above, inert here */
      if (value_raw.charAt(0) === "#") {
        if (isMiddleClick || value_raw === "#")
          return; /* a middle click never scrolls; a bare "#" is the "script owns it" idiom: inert */
        var value_id: string = value_raw.slice(1);
        try {
          value_id = decodeURIComponent(value_id);
        } catch (value_e: unknown) {}
        var value_t =
          document.getElementById(value_id) ||
          document.getElementsByName(value_id)[0];
        /* in-frame scroll only: a fragment navigation or scrollIntoView can also scroll the host's containers */
        try {
          if (value_t)
            window.scrollBy(
              0,
              value_t.getBoundingClientRect().top,
            );
          else if (value_id.toLowerCase() === "top")
            window.scrollTo(0, 0);
        } catch (value_e: unknown) {}
        return;
      }
      var value_url: URL | null = null;
      try {
        value_url = new URL(value_raw, document.baseURI);
      } catch (value_e: unknown) {
        return;
      }
      if (value_url.protocol !== "http:" && value_url.protocol !== "https:")
        return;
      var value_own = false;
      try {
        value_own =
          value_url.origin === new URL(document.baseURI).origin;
      } catch (value_e: unknown) {}
      if (value_own) {
        if (isMiddleClick || element.hasAttribute("download"))
          return; /* a same-origin download names no artboard (in compat mode the page shim saves it) */
        var __om_step: string | null = value_compatPage
          ? value_projectRoot !== null
            ? value_projectRoot
            : new URL(".", document.baseURI).pathname
          : null;
        if (__om_step !== null && value_url.pathname.indexOf(__om_step) !== 0)
          return; /* out of the project: not a page of it */
        var __om_open: string =
          __om_step !== null
            ? value_url.pathname.slice(__om_step.length)
            : value_url.pathname.indexOf("/appifact/") === 0
              ? value_url.pathname.slice(10)
              : value_url.pathname.slice(1);
        try {
          __om_open = decodeURIComponent(__om_open);
        } catch (value_e: unknown) {}
        try {
          parent.postMessage(
            {
              __om_open: __om_open,
            },
            "*",
          );
        } catch (value_e: unknown) {}
        return;
      }
      try {
        parent.postMessage(
          {
            __om_link: value_url.href,
          },
          "*",
        );
      } catch (value_e: unknown) {}
    };
    var value_onLink = function (
      event: MouseEvent,
      ..._clickArgs: unknown[]
    ): void {
      var value_aux = event.type === "auxclick";
      if (value_aux && event.button !== 1) return;
      var value_h = value_hit(event);
      if (value_h == null) return;
      var a2 = value_h.a;
      /* text being edited around the click (asked of the nearest HTML element: SVG nodes have no isContentEditable) */
      // 运行时保证：click/auxclick 的事件目标是 DOM 节点。
      var target: Node | null = event.target as Node | null;
      // 运行时保证：只有 HTMLElement 有 isContentEditable，其他节点读到 undefined。
      while (target && (target as HTMLElement).isContentEditable === undefined)
        target = target.parentNode;
      var value_editing = !!(target && (target as HTMLElement).isContentEditable);
      /* untouched: a control that keeps its click (any control, for a middle click), and a middle click in text being edited (paste) */
      if (
        (value_h.control != null &&
          (value_aux || value_h.control.matches(nativeControlSelector))) ||
        (value_aux && value_editing)
      )
        return;
      var value_handled = false;
      var preventDefault: (this: MouseEvent) => void = event.preventDefault;
      var value = function (
        ..._preventArgs: unknown[]
      ): void {
        value_handled = true;
        preventDefault.call(event);
      };
      try {
        Object.defineProperty(event, "preventDefault", {
          value: value,
          writable: true,
          configurable: true,
        });
        Object.defineProperty(event, "defaultPrevented", {
          get: function (
            this: Event,
            ..._preventedArgs: unknown[]
          ): boolean {
            return value_handled;
          },
          configurable: true,
        });
        Object.defineProperty(event, "returnValue", {
          get: function (
            this: Event,
            ..._readReturnArgs: unknown[]
          ): boolean {
            return !value_handled;
          },
          set: function (
            this: Event,
            returnValue?: boolean,
            ..._writeReturnArgs: unknown[]
          ): void {
            if (returnValue === false) value();
          },
          configurable: true,
        });
      } catch (value_e: unknown) {}
      preventDefault.call(event);
      /* cancelled, nothing opens: a control the link would navigate past, a link in text being edited,
       * and a middle button arriving as 'click' (auxclick carries the one relay for it) */
      if (
        value_h.control != null ||
        value_editing ||
        (!value_aux && event.button === 1)
      )
        return;
      setTimeout(function (
        this: Window,
        ..._deferArgs: unknown[]
      ): void {
        if (!value_handled) value_follow(a2, value_aux);
      }, 0);
    };
    window.addEventListener("click", value_onLink, true);
    window.addEventListener("auxclick", value_onLink, true);
  } catch (value_e: unknown) {}
  var value_serialise = function (
    result?: unknown,
    ..._serializationArgs: unknown[]
  ): string {
    try {
      // 运行时保证：JSON.stringify 对可序列化值返回字符串；不可序列化时走下面的兜底。
      return JSON.stringify(result) as string;
    } catch (value_e: unknown) {
      return JSON.stringify(String(result));
    }
  };
  window.addEventListener(
    "message",
    function (
      this: Window,
      input: MessageEvent,
      ...messageHandlerArgs: unknown[]
    ): void {
      if (input.source !== parent) return;
      // 运行时保证：消息形状由 previewGuard 协议约定（宿主只会这样发）。
      var data = input.data as PreviewEvalMessage | null;
      if (!data || data.__om_eval !== 1) return;
      var value_reply = function (
        reply: Record<string, unknown>,
        ..._replyArgs: unknown[]
      ): void {
        reply.__om_eval_r = 1;
        // 运行时保证：上方已确认消息对象存在。
        reply.id = data!.id;
        // 运行时保证：消息来自父窗口，source 是 Window。
        (input.source as Window).postMessage(reply, "*");
      };
      try {
        var value_r: unknown = eval(data.code);
        // 运行时保证：then 为函数说明拿到了 thenable。
        if (value_r && typeof (value_r as Promise<unknown>).then === "function") {
          // 运行时保证：then 为函数说明拿到了 thenable。
          (value_r as Promise<unknown>).then(
            function (
              this: unknown,
              result?: unknown,
              ..._resolveArgs: unknown[]
            ): void {
              value_reply({
                ok: 1,
                v: value_serialise(result),
              });
            },
            function (
              this: unknown,
              error?: unknown,
              ..._rejectArgs: unknown[]
            ): void {
              value_reply({
                ok: 0,
                e: String(error),
              });
            },
          );
        } else {
          value_reply({
            ok: 1,
            v: value_serialise(value_r),
          });
        }
      } catch (value_err: unknown) {
        value_reply({
          ok: 0,
          e: String(value_err),
        });
      }
    },
  );
})();
