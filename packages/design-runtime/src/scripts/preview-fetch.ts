/** Restored injected script; compiled as an isolated IIFE before insertion into a preview. */
(function (this: void, ..._extraArguments: unknown[]): void {
  var nativeFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response> = window.fetch.bind(window);
  var projectRoot: string | null =
    typeof window.__dcProjectRoot === "string"
      ? window.__dcProjectRoot
      : null;
  var imageMimeTypes: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    avif: "image/avif",
    bmp: "image/bmp",
    svg: "image/svg+xml",
  };
  var textMimeTypes: Record<string, string> = {
    html: "text/html",
    css: "text/css",
    js: "text/javascript",
    mjs: "text/javascript",
    json: "application/json",
  };
  /* The requested URL as a project key: relative to the root file's folder ('../x' too, and the
   * runtime's encoded '..%2FName.dc.html'), or absolute under <base> (/appifact/...) - resolveRef in preview.ts. */
  var toProjectFileKey = function (
    this: unknown,
    requestUrl?: string | Request | URL | { url?: string },
    ..._normalizeArgs: unknown[]
  ): string | null {
    // 原实现把对象参数的 url 字段当 URL 字符串读取
    if (requestUrl && typeof requestUrl === "object" && typeof (requestUrl as { url?: unknown }).url === "string")
      requestUrl = (requestUrl as { url: string }).url;
    requestUrl = String(requestUrl).split("#")[0]!.split("?")[0];
    // dc-runtime boot() re-fetches location.href to re-adopt its own raw
    // bytes (camelCase attr repair). In a srcdoc document that URL is
    // about:srcdoc, which fetch() can't load - serve the root source from
    // the map instead, keeping the fidelity pass working.
    if (requestUrl === "about:srcdoc" || requestUrl === String(location.href)) {
      return window.__dcRootPath || requestUrl;
    }
    var directory: string = String(
      window.__dcRootPath || "",
    ).replace(/[^/]*$/, "");
    /* an absolute URL counts only on this document's own base origin, under /appifact/ or under the stamped project folder */
    if (/^[a-z][a-z0-9+.-]*:/i.test(requestUrl) || requestUrl.slice(0, 2) === "//") {
      try {
        var absoluteUrl: URL = new URL(requestUrl, document.baseURI),
          baseUrl: URL = new URL(document.baseURI);
        if (
          absoluteUrl.origin !== baseUrl.origin ||
          (absoluteUrl.pathname.indexOf("/appifact/") !== 0 &&
            (projectRoot === null ||
              absoluteUrl.pathname.indexOf(projectRoot) !== 0))
        )
          return null;
        requestUrl = absoluteUrl.pathname;
      } catch (value_e: unknown) {
        return null;
      }
    }
    /* with the published base, a path under the project folder is read as the same path under /appifact/ */
    if (projectRoot !== null && requestUrl.indexOf(projectRoot) === 0)
      requestUrl = "/appifact/" + requestUrl.slice(projectRoot.length);
    if (requestUrl.indexOf("/appifact/") === 0) {
      requestUrl = requestUrl.slice(10);
      directory = "";
    } else if (requestUrl.charAt(0) === "/") directory = "";
    try {
      requestUrl = decodeURIComponent(requestUrl);
    } catch (value_e: unknown) {}
    var normalizedSegments: string[] = [];
    var segments: string[] = (directory + requestUrl).split("/");
    for (var index: number = 0; index < segments.length; index += 1) {
      if (segments[index] === "" || segments[index] === ".") continue;
      if (segments[index] === "..") normalizedSegments.pop();
      else normalizedSegments.push(segments[index]);
    }
    return normalizedSegments.join("/");
  };
  /* the stored file a URL names, read live from the map: {key, mime, text, bytes (images)} or null */
  var __dcLookup = function (
    this: unknown,
    requestUrl?: string | Request | URL | { url?: string },
    ..._lookupArgs: unknown[]
  ): { key: string; mime: string; text: string; bytes: Uint8Array<ArrayBuffer> | null } | null {
    var fileKey: string | null = toProjectFileKey(requestUrl);
    var files: Record<string, string> = window.__dcFiles || {};
    if (
      fileKey === null ||
      !Object.prototype.hasOwnProperty.call(files, fileKey)
    )
      return null;
    var extension: string = fileKey
      .slice(fileKey.lastIndexOf(".") + 1)
      .toLowerCase();
    var imageMimeType: string = imageMimeTypes[extension];
    var fileText: string = String(files[fileKey]);
    var fileBytes: Uint8Array<ArrayBuffer> | null = null;
    if (imageMimeType) {
      try {
        var decodedImage: string = atob(fileText);
        fileBytes = new Uint8Array(decodedImage.length);
        for (var index: number = 0; index < decodedImage.length; index += 1)
          fileBytes[index] = decodedImage.charCodeAt(index);
      } catch (value_e: unknown) {
        imageMimeType = "";
        fileBytes = null;
      }
    }
    return {
      key: fileKey,
      mime: imageMimeType || textMimeTypes[extension] || "text/plain",
      text: fileText,
      bytes: fileBytes,
    };
  };
  window.__dcLookup = __dcLookup;
  window.fetch = function (
    this: unknown,
    request?: RequestInfo | URL,
    requestOptions?: RequestInit,
    ..._fetchArgs: unknown[]
  ): Promise<Response> {
    var localFile = __dcLookup(request);
    if (localFile)
      return Promise.resolve(
        new Response(localFile.bytes || localFile.text, {
          status: 200,
          headers: {
            "Content-Type": localFile.mime,
          },
        }),
      );
    // 原实现直接把 request 交给 fetch；undefined 时由 fetch 自身报错
    if (projectRoot === null) return nativeFetch(request!, requestOptions);
    /* a document with the published base reports to the editor a file under the project folder that was answered 403, 404 or 410 (ADDRESS_REFUSED) */
    return nativeFetch(request!, requestOptions).then(function (
      this: unknown,
      response: Response,
      ..._responseArgs: unknown[]
    ): Response {
      if (
        response &&
        (response.status === 403 ||
          response.status === 404 ||
          response.status === 410) &&
        String(response.url).indexOf(window.origin + projectRoot) ===
          0
      ) {
        try {
          window.parent.postMessage(
            {
              __dc_address_refused: 1,
              u: response.url,
            },
            "*",
          );
        } catch (value_e: unknown) {}
      }
      return response;
    });
  };
})();
