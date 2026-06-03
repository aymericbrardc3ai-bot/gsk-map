import { getDatabase } from "@netlify/database";

const db = getDatabase();

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export default async (req) => {
  try {
    if (req.method === "GET") {
      const rows = await db.sql`
        SELECT stakeholder_id, stance, influence, c3_owner, next_action
        FROM stakeholder_extras
        ORDER BY stakeholder_id
      `;
      return json(rows ?? []);
    }

    if (req.method === "PUT" || req.method === "POST") {
      const body = await req.json();
      const id = Number(body.stakeholder_id);
      if (!Number.isInteger(id)) {
        return json({ error: "stakeholder_id is required" }, 400);
      }
      const stance = body.stance || null;
      const influence = body.influence || null;
      const c3_owner = body.c3_owner || null;
      const next_action = body.next_action || null;

      const [row] = await db.sql`
        INSERT INTO stakeholder_extras
          (stakeholder_id, stance, influence, c3_owner, next_action, updated_at)
        VALUES (${id}, ${stance}, ${influence}, ${c3_owner}, ${next_action}, NOW())
        ON CONFLICT (stakeholder_id) DO UPDATE SET
          stance      = EXCLUDED.stance,
          influence   = EXCLUDED.influence,
          c3_owner    = EXCLUDED.c3_owner,
          next_action = EXCLUDED.next_action,
          updated_at  = NOW()
        RETURNING stakeholder_id, stance, influence, c3_owner, next_action
      `;
      return json(row);
    }

    if (req.method === "DELETE") {
      const body = await req.json().catch(() => ({}));
      const ids = Array.isArray(body.stakeholder_ids)
        ? body.stakeholder_ids.map(Number).filter(Number.isInteger)
        : [Number(body.stakeholder_id)].filter(Number.isInteger);
      if (ids.length) {
        await db.sql`DELETE FROM stakeholder_extras WHERE stakeholder_id = ANY(${ids}::int[])`;
      }
      return json({ deleted: ids });
    }

    return json({ error: "Method not allowed" }, 405);
  } catch (err) {
    return json({ error: err.message }, 500);
  }
};

export const config = {
  path: "/api/extras",
};
