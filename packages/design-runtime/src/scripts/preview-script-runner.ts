/** Restored injected script; compiled as an isolated IIFE before insertion into a preview. */
window.__dcRun = (function (
  this: void,
  ..._extraArguments: unknown[]
): (scriptPath: string, attributes?: Record<string, string>, ..._loadArgs: unknown[]) => void {
  var hasOwnProperty: typeof Object.prototype.hasOwnProperty = Object.prototype.hasOwnProperty;
  var value_fail = function (
    this: unknown,
    scriptPath: string,
    ..._reportArgs: unknown[]
  ): void {
    try {
      window.parent.postMessage(
        {
          __dc_boot_failed: 1,
          e: "a script of this design did not load: " + scriptPath,
        },
        "*",
      );
    } catch (value_e: unknown) {}
  };
  /* a blob: URL that did not load: a file whose text the frame has still runs (inline, at that point); only a URL-only part fails the boot */
  var value_recover = function (
    this: unknown,
    scriptPath: string,
    attributes: Record<string, string>,
    ..._inlineArgs: unknown[]
  ): void {
    var value_files: Record<string, string> = window.__dcFiles || {};
    if (!hasOwnProperty.call(value_files, scriptPath)) return value_fail(scriptPath);
    var value_s: HTMLScriptElement = document.createElement("script");
    for (var value_a in attributes) {
      if (
        hasOwnProperty.call(attributes, value_a) &&
        !/^(async|defer|integrity|crossorigin)$/i.test(value_a)
      ) {
        try {
          value_s.setAttribute(value_a, String(attributes[value_a]));
        } catch (value_e: unknown) {}
      }
    }
    value_s.text =
      String(value_files[scriptPath]) +
      "\n//# sourceURL=/appifact/" +
      encodeURI(scriptPath);
    (
      document.head || document.documentElement
    ).appendChild(value_s);
  };
  /* the parser's tip: a script the parser itself is executing right now (no node follows it anywhere up the tree) -
   * the only place a document.write lands in place rather than re-opening the document */
  var value_atTip = function (
    this: unknown,
    script: Node | null | undefined,
    ..._anchorArgs: unknown[]
  ): boolean {
    for (var value_n: Node | null | undefined = script; value_n; value_n = value_n.parentNode) {
      if (value_n.nextSibling) return false;
    }
    return true;
  };
  return function (
    this: void,
    scriptPath: string,
    attributes?: Record<string, string>,
    ..._loadArgs: unknown[]
  ): void {
    var value_files: Record<string, string> = window.__dcFiles || {},
      value_urls: Record<string, string> = window.__dcPartUrls || {};
    var src: string | null = hasOwnProperty.call(value_urls, scriptPath)
      ? value_urls[scriptPath]
      : null;
    if (src === null && !hasOwnProperty.call(value_files, scriptPath)) return;
    attributes = attributes || {};
    /* defer/async: after the parse, in document order (as every deferred script here has always run) */
    var value_later: boolean =
      hasOwnProperty.call(attributes, "defer") ||
      hasOwnProperty.call(attributes, "async");
    var currentScript: HTMLOrSVGScriptElement | null = document.currentScript;
    if (
      document.readyState === "loading" &&
      currentScript &&
      value_atTip(currentScript)
    ) {
      /* written where the tag stood, this IS the tag the page wrote: parser-blocking (or natively deferred), same
       * attributes; a part loads by the page URL every artboard shares (one compile), any other file by a URL of its own */
      if (src === null && value_later) {
        try {
          src = URL.createObjectURL(
            new Blob(
              [
                String(value_files[scriptPath]),
                "\n//# sourceURL=/appifact/" + encodeURI(scriptPath),
              ],
              {
                type: "text/javascript",
              },
            ),
          );
        } catch (value_e: unknown) {
          src = null;
        }
      }
      if (src !== null) {
        var value_h: string =
          "<" + 'script src="' + src + '"' + (value_later ? " defer" : "");
        for (var value_n in attributes) {
          if (
            hasOwnProperty.call(attributes, value_n) &&
            /^[\w:.-]+$/.test(value_n) &&
            !/^(async|defer|integrity|crossorigin)$/i.test(value_n)
          )
            value_h +=
              " " +
              value_n +
              '="' +
              String(attributes[value_n])
                .replace(/&/g, "&amp;")
                .replace(/"/g, "&quot;") +
              '"';
        }
        try {
          document.write(value_h + "></" + "script>");
          var value_w: HTMLScriptElement = document.scripts[
            document.scripts.length - 1
          ]; /* the tag just written (the parser inserts it before write returns) */
          if (
            value_w &&
            value_w !== currentScript &&
            value_w.getAttribute("src") === src
          ) {
            value_w.addEventListener(
              "error",
              function (
                this: unknown,
                ..._moduleArgs: unknown[]
              ): void {
                value_recover(scriptPath, attributes);
              },
            );
            return;
          }
          /* the write did not land (a Trusted Types default policy rewrote it, say): load it the other way rather than not at all */
        } catch (value_e: unknown) {}
      }
    }
    var value_run = function (
      this: unknown,
      ..._runnerArgs: unknown[]
    ): void {
      var value_s: HTMLScriptElement = document.createElement("script");
      for (var value_a in attributes) {
        if (
          hasOwnProperty.call(attributes, value_a) &&
          (src === null ||
            !/^(async|defer|integrity|crossorigin)$/i.test(value_a))
        ) {
          try {
            value_s.setAttribute(value_a, String(attributes[value_a]));
          } catch (value_e: unknown) {}
        }
      }
      if (hasOwnProperty.call(value_files, scriptPath))
        value_s.text =
          String(value_files[scriptPath]) +
          "\n//# sourceURL=/appifact/" +
          encodeURI(scriptPath);
      else {
        value_s.async = false;
        // 原实现把可能为 null 的 src 直接赋给 script.src；保持原样
        value_s.src = src!;
        value_s.addEventListener(
          "error",
          function (this: unknown, ..._readyArgs: unknown[]): void {
            value_recover(scriptPath, attributes);
          },
        );
      } /* no text on hand (not expected: the bootloader hands every part's text): by URL, in insertion order */
      /* where the tag stood (document.currentScript keeps its position and data- attributes), else the head */
      var loaderScript: HTMLOrSVGScriptElement | null = document.currentScript;
      if (loaderScript && loaderScript.parentNode)
        loaderScript.parentNode.insertBefore(value_s, loaderScript);
      else
        (
          document.head || document.documentElement
        ).appendChild(value_s);
      /* an external script fires 'load' once it has run; the inline stand-in has run by now, so fire it for onload= handlers */
      if (hasOwnProperty.call(value_files, scriptPath)) {
        try {
          value_s.dispatchEvent(new Event("load"));
        } catch (value_e: unknown) {}
      }
    };
    if (value_later && document.readyState === "loading")
      document.addEventListener(
        "readystatechange",
        function value_g(
          this: unknown,
          ..._frameArgs: unknown[]
        ): void {
          document.removeEventListener(
            "readystatechange",
            value_g,
          );
          value_run();
        },
      );
    else value_run();
  };
})();
