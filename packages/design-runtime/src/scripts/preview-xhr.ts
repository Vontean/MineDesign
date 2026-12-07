/** Restored injected script; compiled as an isolated IIFE before insertion into a preview. */

/** 预览内已经取到的本地文件内容（由 __dcLookup 返回）。 */
interface LocalFile {
  key: string;
  text: string;
  mime: string;
  bytes?: Uint8Array<ArrayBuffer>;
}

/** 补丁挂在 XMLHttpRequest 实例上的本地命中记录。 */
interface LocalHit {
  f: LocalFile;
  async: boolean;
  sent?: boolean;
  done?: boolean;
}

type LocalRequest = XMLHttpRequest & Record<string, unknown> & { __dcHit?: LocalHit | null };

(function (this: void, ..._scriptArgs: unknown[]): void {
  var XMLHttpRequest: typeof globalThis.XMLHttpRequest = window.XMLHttpRequest,
    __dcLookup: ((url: string) => LocalFile | null) | undefined = window.__dcLookup;
  if (
    !XMLHttpRequest ||
    !XMLHttpRequest.prototype ||
    typeof __dcLookup !== "function"
  )
    return;
  var prototype = XMLHttpRequest.prototype,
    open = prototype.open,
    send = prototype.send,
    setRequestHeader = prototype.setRequestHeader,
    overrideMimeType = prototype.overrideMimeType,
    abort = prototype.abort;
  var overriddenProperties = [
    "readyState",
    "status",
    "statusText",
    "response",
    "responseText",
    "responseXML",
    "responseURL",
    "getResponseHeader",
    "getAllResponseHeaders",
  ];
  var setLocalResponseProperty = function (
    this: void,
    request: XMLHttpRequest,
    propertyName: string,
    propertyValue: unknown,
    ..._unusedArgs: unknown[]
  ): void {
    try {
      Object.defineProperty(request, propertyName, {
        value: propertyValue,
        configurable: true,
        writable: true,
      });
    } catch (_error) {}
  };
  /* a reused object gets its native accessors back before each open */
  var clearLocalResponse = function (
    this: void,
    request: LocalRequest,
    ..._unusedArgs: unknown[]
  ): void {
    for (var index = 0; index < overriddenProperties.length; index += 1) {
      try {
        delete request[overriddenProperties[index]];
      } catch (_error) {}
    }
  };
  var dispatchRequestEvent = function (
    this: void,
    request: LocalRequest,
    eventName: string,
    ..._unusedArgs: unknown[]
  ): void {
    try {
      request.dispatchEvent(new Event(eventName));
    } catch (_error) {}
  };
  prototype.open = function (
    this: LocalRequest,
    method: string,
    url: string,
    ..._unusedArgs: unknown[]
  ): void {
    clearLocalResponse(this);
    var localFile = /^get$/i.test(String(method))
      // 上方已确认 __dcLookup 是函数，否则整个脚本提前 return。
      ? __dcLookup!(url)
      : null;
    if (!localFile) {
      this.__dcHit = null;
      // arguments 是原生 open 收到的同一组参数。
      return open.apply(this, arguments as IArguments & Parameters<typeof open>);
    }
    /* a reused object: quiesce any native request still in flight, as a native open would */
    if (this.__dcHit === null) {
      try {
        abort.apply(this);
      } catch (_error) {}
    }
    this.__dcHit = {
      f: localFile,
      async: arguments.length < 3 || !!arguments[2],
    };
    setLocalResponseProperty(this, "readyState", 1);
    setLocalResponseProperty(this, "status", 0);
    dispatchRequestEvent(this, "readystatechange");
  };
  prototype.setRequestHeader = function (
    this: LocalRequest,
    ..._unusedArgs: unknown[]
  ): void {
    // arguments 是原生 setRequestHeader 收到的同一组参数。
    if (!this.__dcHit) return setRequestHeader.apply(this, arguments as IArguments & Parameters<typeof setRequestHeader>);
  };
  if (overrideMimeType)
    prototype.overrideMimeType = function (
      this: LocalRequest,
      ..._unusedArgs: unknown[]
    ): void {
      // arguments 是原生 overrideMimeType 收到的同一组参数。
      if (!this.__dcHit) return overrideMimeType.apply(this, arguments as IArguments & Parameters<typeof overrideMimeType>);
    };
  prototype.abort = function (
    this: LocalRequest,
    ..._unusedArgs: unknown[]
  ): void {
    var __dcHit = this.__dcHit;
    // arguments 是原生 abort 收到的同一组参数。
    if (!__dcHit) return abort.apply(this, arguments as IArguments & Parameters<typeof abort>);
    this.__dcHit = null;
    if (__dcHit.sent && !__dcHit.done) {
      setLocalResponseProperty(this, "readyState", 4);
      dispatchRequestEvent(this, "readystatechange");
      dispatchRequestEvent(this, "abort");
      dispatchRequestEvent(this, "loadend");
    }
    clearLocalResponse(this);
  };
  prototype.send = function (
    this: LocalRequest,
    ..._sendArgs: unknown[]
  ): void {
    var __dcHit = this.__dcHit;
    // arguments 是原生 send 收到的同一组参数。
    if (!__dcHit) return send.apply(this, arguments as IArguments & Parameters<typeof send>);
    if (__dcHit.sent) return;
    __dcHit.sent = true;
    var request = this,
      localFile = __dcHit.f,
      responseType = "";
    try {
      responseType = String(request.responseType || "");
    } catch (_error) {}
    var finishLocalRequest = function (
      this: void,
      ..._completionArgs: unknown[]
    ): void {
      if (request.__dcHit !== __dcHit) return; /* aborted or re-opened */
      /* as text: the file's characters (an image's bytes decoded, as fetch().text() gives), never the map's base64 */
      var responseText = localFile.bytes
        ? new TextDecoder().decode(localFile.bytes)
        : localFile.text;
      var responseBody: unknown = responseText;
      // MineDesign: restorer fix — the branches below test the request's responseType (`text`, `rt` in the original script);
      // the restored code tested the response text, so arraybuffer / blob / json / document responses came back as text.
      try {
        if (responseType === "arraybuffer")
          responseBody = localFile.bytes
            ? localFile.bytes.buffer.slice(0)
            : new TextEncoder().encode(localFile.text).buffer;
        else if (responseType === "blob")
          responseBody = new Blob([localFile.bytes || localFile.text], {
            type: localFile.mime,
          });
        else if (responseType === "json") responseBody = JSON.parse(responseText);
        else if (responseType === "document")
          responseBody = new DOMParser().parseFromString(
            responseText,
            localFile.mime === "text/html"
              ? "text/html"
              : localFile.mime === "image/svg+xml"
                ? "image/svg+xml"
                : "application/xml",
          );
      } catch (_error) {
        responseBody = null;
      }
      setLocalResponseProperty(request, "status", 200);
      setLocalResponseProperty(request, "statusText", "OK");
      try {
        setLocalResponseProperty(
          request,
          "responseURL",
          String(
            new URL(
              "/appifact/" +
                localFile.key.split("/").map(encodeURIComponent).join("/"),
                      document.baseURI,
            ),
          ),
        );
      } catch (_error) {}
      setLocalResponseProperty(request, "response", responseBody);
      if (responseType === "" || responseType === "text")
        setLocalResponseProperty(request, "responseText", responseText);
      if (responseType === "document")
        setLocalResponseProperty(request, "responseXML", responseBody);
      request.getResponseHeader = function (
        this: LocalRequest,
        headerName: string,
        ..._unusedArgs: unknown[]
      ): string | null {
        return /^content-type$/i.test(String(headerName)) ? localFile.mime : null;
      };
      request.getAllResponseHeaders = function (
        this: LocalRequest,
        ..._unusedArgs: unknown[]
      ): string {
        return "content-type: " + localFile.mime + "\r\n";
      };
      setLocalResponseProperty(request, "readyState", 4);
      // 闭包只在 __dcHit 判空通过后创建并异步执行。
      __dcHit!.done = true;
      dispatchRequestEvent(request, "readystatechange");
      dispatchRequestEvent(request, "load");
      dispatchRequestEvent(request, "loadend");
    };
    if (__dcHit.async) setTimeout(finishLocalRequest, 0);
    else finishLocalRequest();
  };
})();
