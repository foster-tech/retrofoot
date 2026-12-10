import type { Instrumentation } from "next";

export const onRequestError: Instrumentation.onRequestError = (_error, request, context) => {
  console.error(JSON.stringify({
    event: "request_error", method: request.method, route: context.routePath, kind: context.routeType,
  }));
};
