import { config, signedIn, originOK, headers, body } from "../server/auth.js";
import { collection } from "../server/db.js";
import { validate } from "../studio/model.js";
export default async function handler(req, res) {
  headers(res);
  const c = config();
  if (!c)
    return res.status(503).json({ error: "Espacio privado sin configurar" });
  if (!signedIn(c, req))
    return res.status(401).json({ error: "Inicia sesión" });
  if (req.method !== "GET" && req.method !== "PUT")
    return res.status(405).json({ error: "Método no permitido" });
  if (req.method === "PUT" && !originOK(c, req))
    return res.status(403).json({ error: "Origen no autorizado" });
  let b;
  if (req.method === "PUT") {
    try {
      b = body(req);
      if (
        !b ||
        JSON.stringify(b).length > 1e6 ||
        !(
          b.revision === null ||
          (Number.isSafeInteger(b.revision) && b.revision > 0)
        )
      )
        throw Error();
      validate(b.workspace);
    } catch {
      return res.status(400).json({ error: "CV no válido" });
    }
  }
  try {
    const col = await collection(c);
    if (req.method === "GET") {
      const d = await col.findOne(
        { _id: c.email },
        { projection: { workspace: 1, revision: 1 } },
      );
      return res
        .status(200)
        .json({
          workspace: d?.workspace || null,
          revision: d?.revision || null,
        });
    }
    const next = (b.revision || 0) + 1;
    try {
      if (b.revision === null)
        await col.insertOne({
          _id: c.email,
          workspace: b.workspace,
          revision: next,
          updatedAt: new Date(),
        });
      else {
        const r = await col.updateOne(
          { _id: c.email, revision: b.revision },
          {
            $set: {
              workspace: b.workspace,
              revision: next,
              updatedAt: new Date(),
            },
          },
        );
        if (r.matchedCount !== 1)
          return res.status(409).json({ error: "La versión ha cambiado" });
      }
      return res.status(200).json({ revision: next });
    } catch (e) {
      if (e.code === 11000)
        return res.status(409).json({ error: "La versión ha cambiado" });
      throw e;
    }
  } catch {
    return res.status(503).json({ error: "Almacenamiento no disponible" });
  }
}
