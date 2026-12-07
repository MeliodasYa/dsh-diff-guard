/**
 * dsh-diff-guard — Host Entry (Cordis plugin).
 */
import { ownerAdmission, sendJson } from "./server/auth.mjs";
import { createDiffGuardService } from "./server/service.mjs";

export const name = "dsh-diff-guard";

const API_PREFIX = "/dsh-diff-guard/api";

export function apply(ctx) {
  const service = createDiffGuardService({ ctx });

  ctx.on("agent/pre-step", async (payload, next) => {
    const cwd = payload?.agent?.session?.header?.cwd;
    if (cwd) service.setActiveCwd(cwd);
    return next();
  });

  ctx.inject?.(["connection", "webServer"], (webCtx) => {
    const registerFn = () =>
      webCtx.webServer.register({
        kind: "prefix",
        path: API_PREFIX,
        auth: "required",
        handler: async (req, res, peer) => {
          const admission = ownerAdmission(webCtx.connection, req, peer);
          if (!admission.ok) {
            sendJson(res, admission.status, { ok: false, error: "unauthorized" });
            return;
          }
          let url;
          try {
            url = new URL(req.url || "/", "http://localhost");
          } catch {
            sendJson(res, 400, { ok: false, error: "invalid-url" });
            return;
          }
          const route = url.pathname.slice(API_PREFIX.length) || "/";
          try {
            await service.handleHttp(req, res, { route, url, method: req.method || "GET" });
          } catch (error) {
            ctx.logger?.warn?.(`[dsh-diff-guard] API error: ${String(error?.message || error)}`);
            sendJson(res, 500, { ok: false, error: "internal", message: String(error?.message || error) });
          }
        },
      });
    if (typeof webCtx.effect === "function") {
      webCtx.effect(registerFn, "dsh-diff-guard: API routes");
    } else {
      registerFn();
    }
  });
}

export default { name, apply };
