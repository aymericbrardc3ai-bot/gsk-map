import { getDatabase } from "@netlify/database";

// Single endpoint backing the stakeholder map. Persists to the managed
// Netlify Database (Postgres) — replaces the previous external service.
const db = getDatabase();

const COLUMNS = ["name", "title", "dept", "sentiment", "budget", "decision", "parent_id"];

function fromBody(body) {
  return {
    name:      body.name ?? "",
    title:     body.title ?? "",
    dept:      body.dept ?? "Technology",
    sentiment: body.sentiment ?? "neutral",
    budget:    Boolean(body.budget),
    decision:  Boolean(body.decision),
    parent_id: body.parentId ?? null,
  };
}

export default async (req) => {
  try {
    if (req.method === "GET") {
      const rows = await db.sql`SELECT * FROM stakeholders ORDER BY id`;
      return Response.json(rows);
    }

    if (req.method === "POST") {
      const v = fromBody(await req.json());
      const [row] = await db.sql`
        INSERT INTO stakeholders (name, title, dept, sentiment, budget, decision, parent_id)
        VALUES (${v.name}, ${v.title}, ${v.dept}, ${v.sentiment}, ${v.budget}, ${v.decision}, ${v.parent_id})
        RETURNING *
      `;
      return Response.json(row, { status: 201 });
    }

    if (req.method === "PUT") {
      const body = await req.json();
      if (!body.id) return Response.json({ error: "id is required" }, { status: 400 });
      const v = fromBody(body);
      const [row] = await db.sql`
        UPDATE stakeholders SET
          name = ${v.name}, title = ${v.title}, dept = ${v.dept},
          sentiment = ${v.sentiment}, budget = ${v.budget},
          decision = ${v.decision}, parent_id = ${v.parent_id}
        WHERE id = ${body.id}
        RETURNING *
      `;
      if (!row) return Response.json({ error: "not found" }, { status: 404 });
      return Response.json(row);
    }

    if (req.method === "DELETE") {
      const url = new URL(req.url);
      const id = Number(url.searchParams.get("id"));
      if (!id) return Response.json({ error: "id is required" }, { status: 400 });
      // Direct reports cascade automatically via the foreign key.
      await db.sql`DELETE FROM stakeholders WHERE id = ${id}`;
      return new Response(null, { status: 204 });
    }

    return new Response("Method not allowed", { status: 405 });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
};

export const config = {
  path: "/api/stakeholders",
};
