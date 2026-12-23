const SERVER_FUNCTION_PATH = "/_serverFn/";
const ALLOWED_REQUEST_HEADERS = new Set(["authorization", "content-type", "x-tsr-serverfn"]);
const ALLOW_HEADERS = "Authorization, Content-Type, X-Tsr-ServerFn";

function isServerFunctionRequest(request: Request): boolean {
  return new URL(request.url).pathname.startsWith(SERVER_FUNCTION_PATH);
}

function addVary(headers: Headers, values: string[]): void {
  const vary = new Set(
    (headers.get("Vary") ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
  values.forEach((value) => vary.add(value));
  headers.set("Vary", [...vary].join(", "));
}

export function createServerFunctionPreflight(
  request: Request,
  allowedOrigin: string | undefined,
): Response | null {
  if (
    request.method !== "OPTIONS" ||
    !allowedOrigin ||
    request.headers.get("Origin") !== allowedOrigin ||
    !isServerFunctionRequest(request)
  ) {
    return null;
  }

  const method = request.headers.get("Access-Control-Request-Method");
  const requestedHeaders = (request.headers.get("Access-Control-Request-Headers") ?? "")
    .split(",")
    .map((header) => header.trim().toLowerCase())
    .filter(Boolean);

  if (
    method !== "POST" ||
    requestedHeaders.some((header) => !ALLOWED_REQUEST_HEADERS.has(header))
  ) {
    return new Response("Forbidden", { status: 403, headers: { Vary: "Origin" } });
  }

  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": allowedOrigin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": ALLOW_HEADERS,
      "Access-Control-Max-Age": "600",
      Vary: "Origin, Access-Control-Request-Method, Access-Control-Request-Headers",
    },
  });
}

export function addServerFunctionCorsHeaders(
  request: Request,
  response: Response,
  allowedOrigin: string | undefined,
): Response {
  if (
    !allowedOrigin ||
    request.headers.get("Origin") !== allowedOrigin ||
    !isServerFunctionRequest(request)
  ) {
    return response;
  }

  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", allowedOrigin);
  headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  headers.set("Access-Control-Allow-Headers", ALLOW_HEADERS);
  addVary(headers, ["Origin"]);

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
