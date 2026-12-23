import { OAuth2Client } from "google-auth-library";
import {
  config,
  signedIn,
  token,
  cookie,
  originOK,
  headers,
  body,
  previewCode,
} from "../server/auth.js";
export default async function handler(req, res) {
  headers(res);
  const c = config();
  if (req.method === "GET")
    return res
      .status(200)
      .json({
        enabled: !!c,
        method: c?.preview ? "code" : "google",
        clientId: c?.preview ? null : c?.clientId || null,
        authenticated: !!c && signedIn(c, req),
      });
  if (!c)
    return res.status(503).json({ error: "Acceso privado sin configurar" });
  if (!originOK(c, req))
    return res.status(403).json({ error: "Origen no autorizado" });
  if (req.method === "DELETE") {
    res.setHeader("Set-Cookie", cookie(""));
    return res.status(200).json({ ok: true });
  }
  if (req.method !== "POST")
    return res.status(405).json({ error: "Método no permitido" });
  try {
    const b = body(req);
    let allowed = false;
    if (c.preview) allowed = previewCode(c, b?.code);
    else if (typeof b?.credential === "string" && b.credential.length < 10000) {
      const t = await new OAuth2Client(c.clientId).verifyIdToken({
        idToken: b.credential,
        audience: c.clientId,
      });
      const p = t.getPayload();
      allowed = !!p?.email_verified && p.email?.toLowerCase() === c.email;
    }
    if (!allowed)
      return res.status(401).json({ error: "Acceso no autorizado" });
    res.setHeader("Set-Cookie", cookie(token(c)));
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(401).json({ error: "Acceso no autorizado" });
  }
}
