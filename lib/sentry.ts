import * as Sentry from "@sentry/nextjs";

export function captureRouteWarning(code: string, extra?: Record<string, unknown>): void {
  Sentry.withScope((scope) => {
    scope.setLevel("warning");
    scope.setTag("skupost_code", code);
    if (extra) scope.setExtras(extra);
    Sentry.captureMessage(code);
  });
}

export function captureRouteError(
  code: string,
  extra?: Record<string, unknown>,
  cause?: unknown,
): void {
  Sentry.withScope((scope) => {
    scope.setTag("skupost_code", code);
    if (extra) scope.setExtras(extra);
    if (cause instanceof Error) {
      Sentry.captureException(cause);
      return;
    }
    Sentry.captureMessage(code);
  });
}
