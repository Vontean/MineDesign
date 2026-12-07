/** Restored injected script; compiled as an isolated IIFE before insertion into a preview. */
/** manifest 里每条资源：base64 数据、MIME，可选 gzip。 */
interface BundleManifestEntry {
  data: string;
  mime: string;
  compressed?: boolean;
}
/** 外链资源表的一条记录。 */
interface BundleExternalResource {
  uuid: string;
  id: string;
}
/** 父子窗口 relay 的消息字段；只在字符串校验通过后读取。 */
interface BundleRelayMessage {
  __bundler_need?: unknown;
  __bundler_page?: unknown;
  __bundler_text?: unknown;
}
/** 资源加载失败事件的目标：元素身上带有 src/href。 */
interface ResourceTarget extends Element {
  src?: string;
  href?: string;
}
document.addEventListener(
  "DOMContentLoaded",
  async function (
    this: unknown,
    ..._extraArguments: unknown[]
  ): Promise<void> {
    const value_loading = document.getElementById(
      "__bundler_loading",
    );
    function helper_setStatus(
      this: unknown,
      textContent: string,
      ..._statusArgs: unknown[]
    ): void {
      if (value_loading) value_loading.textContent = textContent;
    }
    const value_FONT_MIME =
      /^(font[/]|application[/](x-)?font-|application[/]vnd\.ms-fontobject)/i;
    const value_MIME_TOKEN = /^[\w.+-]+[/][\w.+-]+$/;
    function helper_toBase64(
      this: unknown,
      bytes: Uint8Array,
      ..._encodingArgs: unknown[]
    ): string {
      let text = "";
      for (let index = 0; index < bytes.length; index += 0x8000) {
        // 运行时保证：String.fromCharCode 是 Function，apply 接受字节切片的类数组参数。
        text += (String.fromCharCode as Function).apply(
          null,
          bytes.subarray(index, index + 0x8000),
        );
      }
      return btoa(text);
    }

    // Error sink persists across replaceWith since it's on window, not the DOM.
    window.addEventListener(
      "error",
      function (
        this: unknown,
        event: ErrorEvent,
        ..._fontArgs: unknown[]
      ): void {
        // Failed resource loads (CSP-blocked links, scripts, images) fire plain
        // events at the element — warn only; real JS errors carry message/error.
        if (
          !event.message &&
          !event.error &&
          event.target &&
          event.target !== window
        ) {
          console.warn(
            "[bundle] resource failed to load:",
            // 运行时保证：资源加载失败事件的目标是元素；非元素时字段读取得到 undefined，与原来一致。
            (event.target as ResourceTarget).tagName,
            String((event.target as ResourceTarget).src || (event.target as ResourceTarget).href || ""),
          );
          return;
        }
        var value_p = document.body || document.documentElement;
        var value_d: HTMLElement =
          document.getElementById("__bundler_err") ||
          value_p.appendChild(document.createElement("div"));
        value_d.id = "__bundler_err";
        value_d.style.cssText =
          "position:fixed;bottom:12px;left:12px;right:12px;font:12px/1.4 ui-monospace,monospace;background:#2a1215;color:#ff8a80;padding:10px 14px;border-radius:8px;border:1px solid #5c2b2e;z-index:99999;white-space:pre-wrap;max-height:40vh;overflow:auto";
        value_d.textContent =
          (value_d.textContent
            ? value_d.textContent + String.fromCharCode(10)
            : "") +
          "[bundle] " +
          (event.message || event.type) +
          (event.filename
            ? " (" + event.filename.slice(0, 60) + ":" + event.lineno + ")"
            : "");
      },
      true,
    );
    try {
      const element = document.querySelector(
        'script[type="__bundler/manifest"]',
      );
      const templateScript = document.querySelector(
        'script[type="__bundler/template"]',
      );
      if (!element || !templateScript) {
        helper_setStatus("Error: missing bundle data");
        console.error(
          "[bundler] Missing script tags — manifestEl:",
          !!element,
          "templateEl:",
          !!templateScript,
        );
        return;
      }
      // 运行时保证：写页面时 manifest 脚本的内容就是 JSON 文本。
      const value_manifest: Record<string, BundleManifestEntry> = JSON.parse(element.textContent!);
      // 运行时保证：同上，template 脚本的内容是 JSON 文本。
      let value_template: string = JSON.parse(templateScript.textContent!);

      // Nested page bundles (iframe targets). Each ships ONCE, in the ROOT
      // document's manifest; frame srcs carry an about:blank#<uuid> marker
      // instead of a substitutable uuid. Every document mints the blobs for
      // its OWN frames — from local text at the root, or text obtained from
      // its DIRECT parent over the relay protocol below — so each frame
      // navigation stays same-origin with its initiator and a deduped page
      // loads at any depth on any host, including a file:// download's
      // opaque origins (where a blob minted by one document cannot be
      // navigated to by another).
      const pageOrderScript = document.querySelector(
        'script[type="__bundler/page_order"]',
      );
      const value_pageOrder: string[] = pageOrderScript
        ? // 运行时保证：page_order 脚本的内容是 JSON 数组文本。
          JSON.parse(pageOrderScript.textContent!)
        : [];
      const value_pageSet: Set<string> = new Set(value_pageOrder);
      const state: Record<string, string> = {};

      // ── Nested-page text protocol (parent-chain relay) ──
      // Page bundles ship once, in the ROOT document's manifest. Every
      // document mints the blobs for its OWN frames, obtaining page text
      // through a strict parent-chain relay: a document only ever SENDS to
      // its direct parent (which, for every document the publisher's own
      // runtime minted, is another publisher document) and only ACCEPTS
      // text from that direct parent; requests from below are honored only
      // for the document's own child frames, and the ROOT never sends
      // upward at all. That last rule is load-bearing: the artifact host's
      // frame-ancestors allows claude.ai (and friends) to frame an
      // artifact, so window.top can be a FOREIGN document — a top-addressed
      // protocol would hand page uuids to that ancestor and accept forged
      // "page text" from it, minting attacker HTML as an artifact-origin
      // blob document. The chain never touches the ancestor: requests stop
      // at the root, replies are origin-addressed per hop (never '*' when
      // an origin exists), and both directions are origin-gated (on https
      // a foreign sender's origin can never equal this document's; in
      // opaque contexts — file:// — everything serializes as 'null', where
      // an embedded EXTERNAL frame still fails the gate by carrying its
      // own real origin, and a sandboxed child of such a frame is excluded
      // by the own-child-frames check plus uuid unguessability). Shape is
      // deny-by-default: one request form, one reply form, no error
      // replies.
      // window.origin is the SERIALIZED SECURITY origin ('null' in opaque
      // contexts such as a sandboxed preview iframe) — location.origin is
      // computed from the URL and stays 'https://…' even when the document
      // is sandboxed, which would misgate every opaque chain.
      const value_OWN_TARGET: string = /^https?:[/][/]/.test(
        window.origin || "",
      )
        ? window.origin
        : "*";
      function helper_trustedOrigin(
        this: unknown,
        event: MessageEvent,
        ..._originCheckArgs: unknown[]
      ): boolean {
        if (event.origin === window.origin) return true; // https chains; opaque==opaque
        // file:// trees: Chrome serializes the file document's origin as
        // 'file://' while the blob: documents it mints serialize as 'null',
        // so the two legitimate shapes can never string-match — accept the
        // pair in both directions. https origins never serialize as either,
        // and sender identity (own child frame / direct parent) is checked
        // separately.
        return (
          (event.origin === "null" &&
            (window.origin === "file://" ||
              window.location.protocol === "file:")) ||
          (/^file:/.test(event.origin) && window.origin === "null")
        );
      }
      // Non-empty only in the root document (nested bundles ship an empty
      // island), so it doubles as the root marker: the root answers from
      // local text and treats a miss as authoritative — never relaying to
      // its (possibly foreign) parent.
      const value_isPageRoot: boolean = value_pageOrder.length > 0;
      const resourceUrlsById: Record<string, string> = {};
      const __resourceBlobs: Record<string, Blob> = {};
      const value_UUID_SHAPE =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
      const waitingFramesByPageId: Record<string, { el: HTMLIFrameElement; frag: string }[]> = {}; // uuid -> [{el, frag}] awaiting text for own frames
      const waitingChildrenByPageId: Record<string, MessageEventSource[]> = {}; // uuid -> [childWindow] awaiting text to pass down
      function helper_mountPage(
        this: unknown,
        frame: HTMLIFrameElement,
        fragment: string,
        __bundler_text: string,
        ..._mountArgs: unknown[]
      ): void {
        const u2 = new Blob([__bundler_text], {
          type: "text/html",
        });
        const value_u = URL.createObjectURL(u2);
        __resourceBlobs[value_u] = u2;
        frame.src = value_u + fragment;
      }
      function helper_deliverPage(
        this: unknown,
        __bundler_page: string,
        __bundler_text: string,
        ..._deliveryArgs: unknown[]
      ): void {
        const value_frames = waitingFramesByPageId[__bundler_page];
        delete waitingFramesByPageId[__bundler_page];
        if (value_frames)
          for (const value_f of value_frames)
            helper_mountPage(value_f.el, value_f.frag, __bundler_text);
        const value_relays = waitingChildrenByPageId[__bundler_page];
        delete waitingChildrenByPageId[__bundler_page];
        if (value_relays) {
          for (const value_cw of value_relays) {
            try {
              // 运行时保证：relay 只登记 ownFrameWindows 里的子窗口，来源是 Window。
              (value_cw as Window).postMessage(
                {
                  __bundler_page: __bundler_page,
                  __bundler_text: __bundler_text,
                },
                value_OWN_TARGET,
              );
            } catch (value_err: unknown) {
              /* gone */
            }
          }
        }
      }
      function helper_ownFrameWindows(
        this: unknown,
        ..._requestArgs: unknown[]
      ): MessageEventSource[] {
        const items: MessageEventSource[] = [];
        for (const value_f of Array.from(
          document.querySelectorAll("iframe"),
        )) {
          try {
            if (value_f.contentWindow) items.push(value_f.contentWindow);
          } catch (value_err: unknown) {
            /* detached */
          }
        }
        return items;
      }
      window.addEventListener(
        "message",
        function (
          this: unknown,
          event: MessageEvent,
          ..._messageArgs: unknown[]
        ): void {
          const data: BundleRelayMessage = event.data;
          if (!data || typeof data !== "object" || !event.source) return;
          // Origin gate first; the structural checks below (own-child-frames
          // for requests, direct-parent + solicited-uuid for replies, the
          // root's never-relay rule) are what hold in fully opaque chains
          // where origin strings can't discriminate — a sandboxed root's
          // FOREIGN wrapper still fails all three even though both serialize
          // as real-vs-'null' rather than matching.
          if (!helper_trustedOrigin(event)) return;
          if (
            typeof data.__bundler_need === "string" &&
            value_UUID_SHAPE.test(data.__bundler_need)
          ) {
            // Requests are honored only for this document's own child frames.
            if (helper_ownFrameWindows().indexOf(event.source) < 0) return;
            const __bundler_page = data.__bundler_need;
            const __bundler_text = state[__bundler_page];
            if (typeof __bundler_text === "string") {
              try {
                // 运行时保证：上一行已确认来源在本文档的 ownFrameWindows 里，是窗口。
                (event.source as Window).postMessage(
                  {
                    __bundler_page: __bundler_page,
                    __bundler_text: __bundler_text,
                  },
                  value_OWN_TARGET,
                );
              } catch (value_err: unknown) {
                /* gone */
              }
              return;
            }
            if (value_isPageRoot || window.parent === window)
              return; // authoritative miss
            const value_waiting = waitingChildrenByPageId[__bundler_page];
            if (value_waiting) {
              if (value_waiting.indexOf(event.source) < 0)
                value_waiting.push(event.source);
              return;
            }
            // Never-answered uuids would otherwise accumulate forever under a
            // request spray; past the cap (far above any real page count) new
            // relays are dropped rather than remembered.
            if (Object.keys(waitingChildrenByPageId).length >= 128) return;
            waitingChildrenByPageId[__bundler_page] = [event.source];
            window.parent.postMessage(
              {
                __bundler_need: __bundler_page,
              },
              value_OWN_TARGET,
            );
          } else if (
            typeof data.__bundler_page === "string" &&
            value_UUID_SHAPE.test(data.__bundler_page) &&
            typeof data.__bundler_text === "string"
          ) {
            // The shape test is load-bearing beyond tidiness: the solicited
            // check below uses the in operator, which matches prototype keys
            // ('__proto__', 'constructor') — an unshaped key would reach
            // deliverPage and throw, painting the error banner.
            // Text is accepted only from the direct parent — the document
            // that minted this one.
            if (
              event.source !== window.parent ||
              window.parent === window
            )
              return;
            if (
              !(data.__bundler_page in waitingFramesByPageId) &&
              !(data.__bundler_page in waitingChildrenByPageId)
            )
              return;
            helper_deliverPage(data.__bundler_page, data.__bundler_text);
          }
        },
      );
      const value_uuids: string[] = Object.keys(value_manifest);
      helper_setStatus("Unpacking " + value_uuids.length + " assets...");
      await Promise.all(
        value_uuids.map(
          async (
            __bundler_page: string,
            ..._resourceArgs: unknown[]
          ): Promise<void> => {
            const value_entry = value_manifest[__bundler_page];
            try {
              const value_binaryStr = atob(value_entry.data);
              const value_bytes = new Uint8Array(
                value_binaryStr.length,
              );
              for (
                let index = 0;
                index < value_binaryStr.length;
                index++
              )
                value_bytes[index] = value_binaryStr.charCodeAt(index);
              let value_finalBytes = value_bytes;
              if (value_entry.compressed) {
                if (typeof DecompressionStream !== "undefined") {
                  const value_ds = new DecompressionStream("gzip");
                  const value_writer = value_ds.writable.getWriter();
                  const value_reader = value_ds.readable.getReader();
                  value_writer.write(value_bytes);
                  value_writer.close();
                  const items: Uint8Array[] = [];
                  let index = 0;
                  while (true) {
                    const { done: value_done, value: value_value } =
                      await value_reader.read();
                    if (value_done) break;
                    items.push(value_value);
                    index += value_value.length;
                  }
                  value_finalBytes = new Uint8Array(index);
                  let writeOffset = 0;
                  for (const value_chunk of items) {
                    value_finalBytes.set(value_chunk, writeOffset);
                    writeOffset += value_chunk.length;
                  }
                } else {
                  console.warn(
                    "DecompressionStream not available, asset " +
                      __bundler_page +
                      " may not render",
                  );
                }
              }
              if (value_pageSet.has(__bundler_page)) {
                state[__bundler_page] = new TextDecoder().decode(
                  value_finalBytes,
                );
                return;
              }
              if (
                value_FONT_MIME.test(value_entry.mime) &&
                value_MIME_TOKEN.test(value_entry.mime)
              ) {
                // Strict artifact hosts allow font-src data: but not blob:.
                resourceUrlsById[__bundler_page] =
                  "data:" +
                  value_entry.mime +
                  ";base64," +
                  (value_entry.compressed
                    ? helper_toBase64(value_finalBytes)
                    : value_entry.data);
              } else {
                const value_blob = new Blob([value_finalBytes], {
                  type: value_entry.mime,
                });
                resourceUrlsById[__bundler_page] = URL.createObjectURL(value_blob);
                __resourceBlobs[resourceUrlsById[__bundler_page]] = value_blob;
              }
            } catch (value_err: unknown) {
              console.error(
                "Failed to decode asset " + __bundler_page + ":",
                value_err,
              );
              const value_blob = new Blob([], {
                type: value_entry.mime,
              });
              resourceUrlsById[__bundler_page] = URL.createObjectURL(value_blob);
              __resourceBlobs[resourceUrlsById[__bundler_page]] = value_blob;
            }
          },
        ),
      );
      const externalResourcesScript = document.querySelector(
        'script[type="__bundler/ext_resources"]',
      );
      const value_extResources: BundleExternalResource[] = externalResourcesScript
        ? // 运行时保证：ext_resources 脚本的内容是 JSON 数组文本。
          JSON.parse(externalResourcesScript.textContent!)
        : [];
      const externalResourceUrls: Record<string, string> = {};
      for (const value_entry of value_extResources) {
        if (resourceUrlsById[value_entry.uuid])
          externalResourceUrls[value_entry.id] = resourceUrlsById[value_entry.uuid];
      }

      // Artifact-host CSP (connect-src 'self') refuses fetch() of blob: URLs —
      // consumers read these Blobs directly. Survives the swap like the error sink.
      window.__resourceBlobs = __resourceBlobs;
      helper_setStatus("Rendering...");
      // Page uuids have no blob here — they ride inside about:blank#<uuid>
      // frame markers the pass below resolves after the swap.
      for (const __bundler_page of value_uuids) {
        if (value_pageSet.has(__bundler_page)) continue;
        value_template = value_template
          .split(__bundler_page)
          .join(resourceUrlsById[__bundler_page]);
      }

      // Strip integrity + crossorigin — blob URLs from a file:// document inherit
      // a null origin, so crossorigin forces a CORS fetch that SRI then rejects.
      // The manifest bytes are ours; SRI protects against CDN compromise, not this.
      // appifacts: only on tags now pointing at OUR blob: URLs. A reference the
      // bundler left live-fetched (an absolute x-import, a runtime dependency it
      // could not embed, an authored external script) keeps the pin it was
      // written with: that fetch is exactly what SRI protects. (A crossorigin
      // on a parent whose child carries the blob — <video crossorigin><source>
      // — is left alone too; the attribute is then the author's to drop.)
      value_template = value_template.replace(
        /<[a-z][^>]*>/gi,
        (tag: string, ..._replacementArgs: unknown[]): string =>
          /\s(?:src|href|srcset|poster|data|xlink:href)="blob:/i.test(tag)
            ? tag
                .replace(/\s+integrity="[^"]*"/gi, "")
                .replace(/\s+crossorigin="[^"]*"/gi, "")
            : tag,
      );
      const value_resourceScript: string =
        "<script>window.__resources = " +
        JSON.stringify(externalResourceUrls).replace(/<\//g, "<\\/") +
        ";</" +
        "script>";
      // Inject after <head> so the DOCTYPE stays first; prepending the script
      // would push the parser into quirks mode. DOMParser always emits a <head>
      // (synthesizing one if the source HTML omitted it) but may carry
      // attributes through, so match the full opening tag. slice() rather than
      // replace() keeps us clear of $-pattern substitution in resourceScript.
      const value_headOpen = value_template.match(/<head[^>]*>/i);
      if (value_headOpen) {
        // 运行时保证：能匹配到 <head> 时 index 一定存在。
        const value_i: number =
          value_headOpen.index! + value_headOpen[0].length;
        value_template =
          value_template.slice(0, value_i) +
          value_resourceScript +
          value_template.slice(value_i);
      }

      // Parse the template and swap the root element. Scripts inserted via
      // DOMParser/replaceWith are inert per spec — re-create each with
      // createElement so they execute, awaiting onload for src scripts to
      // preserve ordering (React before ReactDOM before Babel before text/babel).
      const value_doc = new DOMParser().parseFromString(
        value_template,
        "text/html",
      );
      document.documentElement.replaceWith(
        value_doc.documentElement,
      );

      // Resolve page-frame markers: mint this document's own blob for each
      // framed page — from local text when this is the root, otherwise by
      // asking the direct parent over the relay protocol above. An
      // unanswered request leaves the frame on about:blank, the same
      // degraded state as a refused embed.
      {
        const value_MARKER =
          /^about:blank#([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(#.*)?$/;
        const items: string[] = [];
        for (const value_el of Array.from(
          document.querySelectorAll("iframe"),
        )) {
          const value_m = value_MARKER.exec(
            value_el.getAttribute("src") || "",
          );
          if (!value_m) continue;
          const __bundler_text = state[value_m[1]];
          if (typeof __bundler_text === "string") {
            helper_mountPage(value_el, value_m[2] || "", __bundler_text);
          } else if (
            window.parent !== window &&
            !value_isPageRoot
          ) {
            const value_had = waitingFramesByPageId[value_m[1]];
            (waitingFramesByPageId[value_m[1]] = value_had || []).push({
              el: value_el,
              frag: value_m[2] || "",
            });
            if (!value_had) items.push(value_m[1]);
          }
        }
        for (const __bundler_page of items) {
          window.parent.postMessage(
            {
              __bundler_need: __bundler_page,
            },
            value_OWN_TARGET,
          );
        }
      }
      const value_dead = Array.from(
        document.scripts,
      );
      for (const value_old of value_dead) {
        const value_s = document.createElement("script");
        for (const value_a of value_old.attributes)
          value_s.setAttribute(value_a.name, value_a.value);
        value_s.textContent = value_old.textContent;
        // text/babel scripts with a src: read and inline. transformScriptTags
        // does XHR against the src, but blob:null/ from a file:// origin is
        // silently dropped. Inlining makes it a plain inline babel script,
        // which transformScriptTags handles unconditionally.
        if (
          (value_s.type === "text/babel" || value_s.type === "text/jsx") &&
          value_s.src
        ) {
          const value_pre = __resourceBlobs[value_s.src.split("#")[0]];
          value_s.textContent = value_pre
            ? await value_pre.text()
            : await (await fetch(value_s.src)).text();
          value_s.removeAttribute("src");
        }
        const value_p: Promise<unknown> | null = value_s.src
          ? new Promise(function (
              this: unknown,
              onerror: (value?: unknown) => void,
              ..._scriptArgs: unknown[]
            ): void {
              value_s.onload = value_s.onerror = onerror;
            })
          : null;
        value_old.replaceWith(value_s);
        if (value_p) await value_p;
      }
      // Babel standalone auto-transforms type=text/babel on DOMContentLoaded,
      // which fired before we swapped the document. Trigger manually if present.
      if (
        window.Babel &&
        typeof window.Babel.transformScriptTags === "function"
      ) {
        window.Babel.transformScriptTags();
      }
    } catch (value_err: unknown) {
      // 保持原实现：解包失败按 Error 读取 message，与原来一样。
      helper_setStatus("Error unpacking: " + (value_err as Error).message);
      console.error("Bundle unpack error:", value_err);
    }
  },
);
