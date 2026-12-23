export function rewriteServerFunctionUrl(
  input: RequestInfo | URL,
  pageOrigin: string,
  apiBaseUrl: string,
  baseUrl: string,
): URL | undefined {
  const inputUrl =
    typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const requestUrl = new URL(inputUrl, pageOrigin);
  const basePath = new URL(baseUrl, pageOrigin).pathname.replace(/\/$/, "");
  const serverFunctionPath = `${basePath}/_serverFn/`;

  if (!requestUrl.pathname.startsWith(serverFunctionPath)) return undefined;

  const apiPath = requestUrl.pathname.slice(basePath.length);
  return new URL(`${apiPath}${requestUrl.search}`, apiBaseUrl);
}
