import { useState, useRef, useEffect } from "react";
import { supabase } from "./supabase.js";

// ─── constants ───────────────────────────────────────────────
const STANCE_COLORS = {
  Champion:  "#22c55e", // bright green
  Supporter: "#16a34a", // green
  Neutral:   "#94a3b8", // grey
  Sceptic:   "#f59e0b", // amber
  Blocker:   "#ef4444", // red
};
const STANCE_VALUES = ["Champion", "Supporter", "Neutral", "Sceptic", "Blocker"];
// Grid X axis order (left → right)
const STANCE_X = ["Blocker", "Sceptic", "Neutral", "Supporter", "Champion"];
const INFLUENCE_VALUES = ["High", "Medium", "Low"];

// Mapping between the original 3-level Supabase `sentiment` column and Stance.
const SENTIMENT_TO_STANCE = { positive: "Supporter", neutral: "Neutral", negative: "Blocker" };
const STANCE_TO_SENTIMENT = {
  Champion:  "positive",
  Supporter: "positive",
  Neutral:   "neutral",
  Sceptic:   "negative",
  Blocker:   "negative",
};
const deriveStance = (sentiment) => SENTIMENT_TO_STANCE[sentiment] || "Neutral";

const DEPT_COLORS = {
  Technology:                  "#06b6d4",
  "Supply Chain":              "#f97316",
  "Primary & Small Molecules": "#3b82f6",
  "R&D":                       "#a855f7",
  Executive:                   "#e2e8f0",
};

// ─── helpers ─────────────────────────────────────────────────
function fromDb(row) {
  return {
    id:        row.id,
    name:      row.name,
    title:     row.title || "",
    dept:      row.dept,
    sentiment: row.sentiment,
    budget:    row.budget,
    decision:  row.decision,
    parentId:  row.parent_id ?? null,
  };
}

function toDb(node) {
  return {
    id:        node.id,
    name:      node.name,
    title:     node.title || "",
    dept:      node.dept,
    sentiment: node.sentiment,
    budget:    node.budget,
    decision:  node.decision,
    parent_id: node.parentId ?? null,
  };
}

function buildTree(nodes) {
  const map = {};
  nodes.forEach(n => { map[n.id] = { ...n, children: [] }; });
  const roots = [];
  nodes.forEach(n => {
    if (n.parentId && map[n.parentId]) map[n.parentId].children.push(map[n.id]);
    else roots.push(map[n.id]);
  });
  return { roots, map };
}

// ─── sub-components ──────────────────────────────────────────
function StanceBadge({ stance }) {
  const color = STANCE_COLORS[stance] || "#94a3b8";
  return (
    <span style={{
      display: "inline-block", width: 10, height: 10, borderRadius: "50%",
      background: color, flexShrink: 0, boxShadow: `0 0 5px ${color}88`,
    }} />
  );
}

const INFLUENCE_STYLE = {
  High:   { letter: "H", opacity: 1,    weight: 800 },
  Medium: { letter: "M", opacity: 0.8,  weight: 700 },
  Low:    { letter: "L", opacity: 0.45, weight: 600 },
};
function InfluenceChip({ influence }) {
  if (!influence || !INFLUENCE_STYLE[influence]) return null;
  const s = INFLUENCE_STYLE[influence];
  return (
    <span title={`${influence} influence`} style={{
      fontSize: 9, fontWeight: s.weight, opacity: s.opacity, padding: "1px 5px",
      borderRadius: 4, background: "#334155", color: "#e2e8f0",
      border: "1px solid #475569", lineHeight: 1.4,
    }}>{s.letter}</span>
  );
}

function StakeholderCard({ node, onEdit, compact }) {
  const deptColor = DEPT_COLORS[node.dept] || "#94a3b8";
  return (
    <div
      onClick={() => onEdit(node)}
      onMouseEnter={e => e.currentTarget.style.background = "#1e293b"}
      onMouseLeave={e => e.currentTarget.style.background = "#0f172a"}
      style={{
        background: "#0f172a",
        border: `1.5px solid ${deptColor}44`,
        borderLeft: `3px solid ${deptColor}`,
        borderRadius: 8,
        padding: compact ? "6px 10px" : "10px 14px",
        minWidth: compact ? 140 : 180,
        maxWidth: compact ? 200 : 240,
        cursor: "pointer",
        transition: "background 0.15s",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
        <StanceBadge stance={node.stance} />
        <InfluenceChip influence={node.influence} />
        <span style={{ color: "#f8fafc", fontWeight: 700, fontSize: compact ? 11 : 12, lineHeight: 1.2, flex: 1 }}>
          {node.name}
        </span>
      </div>
      {node.title && (
        <div style={{ color: "#94a3b8", fontSize: 10, marginBottom: 2, lineHeight: 1.3 }}>{node.title}</div>
      )}
      <div style={{ fontSize: 9, marginBottom: 4, color: node.c3Owner ? "#7dd3fc" : "#475569", fontStyle: node.c3Owner ? "normal" : "italic" }}>
        Owner: {node.c3Owner || "Unassigned"}
      </div>
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
        <span style={{
          fontSize: 9, fontWeight: 700, padding: "2px 5px", borderRadius: 4,
          background: node.budget ? "#16a34a22" : "#1e293b",
          color: node.budget ? "#4ade80" : "#475569",
          border: `1px solid ${node.budget ? "#16a34a55" : "#334155"}`,
        }}>💰 Budget</span>
        <span style={{
          fontSize: 9, fontWeight: 700, padding: "2px 5px", borderRadius: 4,
          background: node.decision ? "#1d4ed822" : "#1e293b",
          color: node.decision ? "#60a5fa" : "#475569",
          border: `1px solid ${node.decision ? "#1d4ed855" : "#334155"}`,
        }}>⚡ Decision</span>
      </div>
    </div>
  );
}

function TreeNode({ node, onEdit, depth }) {
  const [open, setOpen] = useState(depth < 3);
  const hasChildren = node.children?.length > 0;
  const compact = depth >= 2;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
      <div style={{ display: "flex", alignItems: "flex-start" }}>
        {depth > 0 && (
          <div style={{ width: 20, height: 1, background: "#334155", marginTop: 28, flexShrink: 0 }} />
        )}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ position: "relative" }}>
            <StakeholderCard node={node} onEdit={onEdit} compact={compact} />
            {hasChildren && (
              <button
                onClick={e => { e.stopPropagation(); setOpen(o => !o); }}
                style={{
                  position: "absolute", bottom: -10, left: "50%", transform: "translateX(-50%)",
                  background: "#1e293b", border: "1px solid #334155", borderRadius: "50%",
                  width: 20, height: 20, color: "#94a3b8", fontSize: 10, cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2,
                }}
              >{open ? "▲" : "▼"}</button>
            )}
          </div>
          {hasChildren && open && (
            <div style={{ display: "flex", flexDirection: "row", gap: 12, marginTop: 18, position: "relative", paddingTop: 4 }}>
              <div style={{ position: "absolute", top: 0, left: 20, right: 20, height: 1, background: "#334155" }} />
              {node.children.map(child => (
                <div key={child.id} style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <div style={{ width: 1, height: 12, background: "#334155" }} />
                  <TreeNode node={child} onEdit={onEdit} depth={depth + 1} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── grid view ───────────────────────────────────────────────
function GridCard({ node, onEdit }) {
  const deptColor = DEPT_COLORS[node.dept] || "#94a3b8";
  return (
    <div
      onClick={() => onEdit(node)}
      onMouseEnter={e => e.currentTarget.style.background = "#1e293b"}
      onMouseLeave={e => e.currentTarget.style.background = "#0f172a"}
      style={{
        background: "#0f172a", border: `1px solid ${deptColor}44`, borderLeft: `3px solid ${deptColor}`,
        borderRadius: 6, padding: "4px 7px", cursor: "pointer", transition: "background 0.15s", width: "100%",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
        <StanceBadge stance={node.stance} />
        <span style={{ color: "#f8fafc", fontWeight: 700, fontSize: 10, lineHeight: 1.2, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {node.name}
        </span>
      </div>
      {node.title && (
        <div style={{ color: "#94a3b8", fontSize: 9, lineHeight: 1.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{node.title}</div>
      )}
      <div style={{ fontSize: 8, color: node.c3Owner ? "#7dd3fc" : "#475569", fontStyle: node.c3Owner ? "normal" : "italic", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        Owner: {node.c3Owner || "Unassigned"}
      </div>
    </div>
  );
}

function GridView({ nodes, onEdit }) {
  const cellNodes = (stance, influence) =>
    nodes.filter(n => n.stance === stance && n.influence === influence);

  const tint = (stance, influence) => {
    if (influence === "High" && stance === "Champion") return "#22c55e14";
    if (influence === "High" && stance === "Blocker")  return "#ef444414";
    return "#0a1628";
  };
  const tintBorder = (stance, influence) => {
    if (influence === "High" && stance === "Champion") return "#22c55e55";
    if (influence === "High" && stance === "Blocker")  return "#ef444455";
    return "#1e293b";
  };

  return (
    <div style={{ padding: 24, overflowX: "auto", flex: 1 }}>
      <div style={{ display: "grid", gridTemplateColumns: `70px repeat(${STANCE_X.length}, minmax(150px, 1fr))`, gap: 8, minWidth: 900 }}>
        {/* header row */}
        <div />
        {STANCE_X.map(stance => (
          <div key={stance} style={{ textAlign: "center", padding: "6px 0", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
            <StanceBadge stance={stance} />
            <span style={{ color: STANCE_COLORS[stance], fontWeight: 800, fontSize: 12 }}>{stance}</span>
          </div>
        ))}

        {INFLUENCE_VALUES.map(influence => (
          <div key={influence} style={{ display: "contents" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", color: "#94a3b8", fontWeight: 800, fontSize: 12 }}>
              {influence}
            </div>
            {STANCE_X.map(stance => {
              const cell = cellNodes(stance, influence);
              return (
                <div key={stance + influence} style={{
                  position: "relative", background: tint(stance, influence),
                  border: `1px solid ${tintBorder(stance, influence)}`, borderRadius: 8,
                  padding: 8, minHeight: 90, display: "flex", flexDirection: "column", gap: 5,
                }}>
                  <span style={{
                    position: "absolute", top: 6, right: 8, fontSize: 10, fontWeight: 800,
                    color: "#64748b", background: "#0f172a", borderRadius: 10, padding: "1px 7px",
                    border: "1px solid #1e293b",
                  }}>{cell.length}</span>
                  <div style={{ display: "flex", flexDirection: "column", gap: 5, marginTop: 16 }}>
                    {cell.map(n => <GridCard key={n.id} node={n} onEdit={onEdit} />)}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div style={{ color: "#475569", fontSize: 11, marginTop: 14 }}>
        Stakeholders without an Influence set do not appear on the grid — set Influence in the edit panel to place them.
      </div>
    </div>
  );
}

// ─── edit modal ──────────────────────────────────────────────
function Modal({ node, allNodes, onSave, onDelete, onClose, saving }) {
  const [form, setForm] = useState({ ...node });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const inp = {
    width: "100%", background: "#0f172a", border: "1px solid #334155",
    borderRadius: 6, color: "#f8fafc", padding: "8px 10px", fontSize: 13,
    outline: "none", boxSizing: "border-box",
  };

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "#000000cc", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
      onClick={e => e.target === e.currentTarget && !saving && onClose()}
    >
      <div style={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 12, padding: 28, width: 440, maxHeight: "92vh", overflowY: "auto", boxShadow: "0 25px 50px #000000bb" }}>
        <h2 style={{ color: "#f8fafc", fontSize: 18, fontWeight: 800, marginBottom: 20, fontFamily: "Georgia, serif" }}>
          {node.id ? "Edit Stakeholder" : "Add Stakeholder"}
        </h2>

        {[["Name", "name"], ["Title / Role", "title"]].map(([label, key]) => (
          <div key={key} style={{ marginBottom: 14 }}>
            <label style={{ color: "#94a3b8", fontSize: 11, fontWeight: 600, display: "block", marginBottom: 5 }}>{label}</label>
            <input style={inp} value={form[key] || ""} onChange={e => set(key, e.target.value)} />
          </div>
        ))}

        <div style={{ marginBottom: 14 }}>
          <label style={{ color: "#94a3b8", fontSize: 11, fontWeight: 600, display: "block", marginBottom: 5 }}>Department</label>
          <select style={inp} value={form.dept} onChange={e => set("dept", e.target.value)}>
            {Object.keys(DEPT_COLORS).map(d => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={{ color: "#94a3b8", fontSize: 11, fontWeight: 600, display: "block", marginBottom: 5 }}>Reports To</label>
          <select style={inp} value={form.parentId ?? ""} onChange={e => set("parentId", e.target.value ? Number(e.target.value) : null)}>
            <option value="">— None (Top Level) —</option>
            {allNodes.filter(n => n.id !== node.id).map(n => (
              <option key={n.id} value={n.id}>{n.name} — {n.title}</option>
            ))}
          </select>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={{ color: "#94a3b8", fontSize: 11, fontWeight: 600, display: "block", marginBottom: 8 }}>Stance toward C3.ai</label>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {STANCE_VALUES.map(s => (
              <button key={s} onClick={() => set("stance", s)} style={{
                flex: "1 1 28%", padding: "8px 0", borderRadius: 6,
                border: `2px solid ${form.stance === s ? STANCE_COLORS[s] : "#334155"}`,
                background: form.stance === s ? STANCE_COLORS[s] + "22" : "transparent",
                color: form.stance === s ? STANCE_COLORS[s] : "#64748b",
                fontWeight: 700, fontSize: 11, cursor: "pointer",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
              }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: STANCE_COLORS[s], display: "inline-block" }} />
                {s}
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={{ color: "#94a3b8", fontSize: 11, fontWeight: 600, display: "block", marginBottom: 8 }}>Influence</label>
          <div style={{ display: "flex", gap: 8 }}>
            {INFLUENCE_VALUES.map(v => (
              <button key={v} onClick={() => set("influence", form.influence === v ? "" : v)} style={{
                flex: 1, padding: "8px 0", borderRadius: 6,
                border: `2px solid ${form.influence === v ? "#3b82f6" : "#334155"}`,
                background: form.influence === v ? "#3b82f622" : "transparent",
                color: form.influence === v ? "#60a5fa" : "#64748b",
                fontWeight: 700, fontSize: 11, cursor: "pointer",
              }}>{v}</button>
            ))}
          </div>
          <div style={{ color: "#475569", fontSize: 10, marginTop: 4 }}>Click the selected option again to clear.</div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={{ color: "#94a3b8", fontSize: 11, fontWeight: 600, display: "block", marginBottom: 5 }}>C3 Owner</label>
          <input style={inp} placeholder="e.g. Harry Patel" value={form.c3Owner || ""} onChange={e => set("c3Owner", e.target.value)} />
        </div>

        <div style={{ marginBottom: 18 }}>
          <label style={{ color: "#94a3b8", fontSize: 11, fontWeight: 600, display: "block", marginBottom: 5 }}>Next Action</label>
          <textarea style={{ ...inp, minHeight: 70, resize: "vertical", fontFamily: "inherit" }} placeholder="Next planned action…" value={form.nextAction || ""} onChange={e => set("nextAction", e.target.value)} />
        </div>

        <div style={{ display: "flex", gap: 10, marginBottom: 22 }}>
          {[["budget", "💰 Budget Power"], ["decision", "⚡ Decision Power"]].map(([key, label]) => (
            <button key={key} onClick={() => set(key, !form[key])} style={{
              flex: 1, padding: "10px 0", borderRadius: 6,
              border: `2px solid ${form[key] ? "#3b82f6" : "#334155"}`,
              background: form[key] ? "#3b82f622" : "transparent",
              color: form[key] ? "#60a5fa" : "#64748b",
              fontWeight: 700, fontSize: 12, cursor: "pointer",
            }}>{label}</button>
          ))}
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          {node.id && (
            <button onClick={() => onDelete(node.id)} disabled={saving} style={{
              padding: "10px 16px", borderRadius: 6, border: "1px solid #ef444455",
              background: "transparent", color: "#ef4444", fontWeight: 700, fontSize: 12, cursor: "pointer",
              opacity: saving ? 0.5 : 1,
            }}>Delete</button>
          )}
          <button onClick={onClose} disabled={saving} style={{
            flex: 1, padding: "10px 0", borderRadius: 6, border: "1px solid #334155",
            background: "transparent", color: "#94a3b8", fontWeight: 700, fontSize: 13, cursor: "pointer",
          }}>Cancel</button>
          <button onClick={() => onSave(form)} disabled={saving} style={{
            flex: 2, padding: "10px 0", borderRadius: 6, border: "none",
            background: saving ? "#334155" : "linear-gradient(135deg, #3b82f6, #6366f1)",
            color: "#fff", fontWeight: 800, fontSize: 13, cursor: saving ? "not-allowed" : "pointer",
          }}>{saving ? "Saving…" : "Save"}</button>
        </div>
      </div>
    </div>
  );
}

// ─── main app ────────────────────────────────────────────────
export default function App() {
  const [nodes, setNodes]                   = useState([]);
  const [loading, setLoading]               = useState(true);
  const [saving, setSaving]                 = useState(false);
  const [error, setError]                   = useState(null);
  const [editing, setEditing]               = useState(null);
  const [view, setView]                     = useState("map");
  const [search, setSearch]                 = useState("");
  const [filterStance, setFilterStance]     = useState("all");
  const [filterInfluence, setFilterInfluence] = useState("all");
  const [filterDept, setFilterDept]         = useState("all");
  const [filterOwner, setFilterOwner]       = useState("all");
  const [lastUpdated, setLastUpdated]       = useState(null);
  const containerRef = useRef(null);

  const fetchNodes = async () => {
    const [shRes, exJson] = await Promise.all([
      supabase.from("stakeholders").select("*").order("id"),
      fetch("/api/extras").then(r => (r.ok ? r.json() : [])).catch(() => []),
    ]);
    if (shRes.error) { setError(shRes.error.message); return; }
    const extras = {};
    (Array.isArray(exJson) ? exJson : []).forEach(e => { extras[e.stakeholder_id] = e; });
    const merged = shRes.data.map(row => {
      const base = fromDb(row);
      const ex = extras[base.id] || {};
      return {
        ...base,
        stance:     ex.stance || deriveStance(base.sentiment),
        influence:  ex.influence || "",
        c3Owner:    ex.c3_owner || "",
        nextAction: ex.next_action || "",
      };
    });
    setNodes(merged);
    setLastUpdated(new Date());
    setError(null);
  };

  useEffect(() => {
    fetchNodes().finally(() => setLoading(false));

    // Realtime covers the original 8 Supabase columns only. Because a stance
    // edit also projects back to the `sentiment` column, stance changes ride
    // this channel too; influence / owner / next-action surface on refresh.
    const channel = supabase
      .channel("stakeholders-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "stakeholders" }, () => {
        fetchNodes();
      })
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, []);

  const saveExtras = async (id, form) => {
    const res = await fetch("/api/extras", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stakeholder_id: id,
        stance:      form.stance || null,
        influence:   form.influence || null,
        c3_owner:    form.c3Owner || null,
        next_action: form.nextAction || null,
      }),
    });
    if (!res.ok) throw new Error("Failed to save extras: " + (await res.text()));
  };

  const handleSave = async (form) => {
    setSaving(true);
    setError(null);
    try {
      // Project stance back to a valid sentiment so the Supabase column stays valid.
      const sentiment = STANCE_TO_SENTIMENT[form.stance] || form.sentiment || "neutral";
      const dbNode = { ...form, sentiment };
      let id = form.id;
      if (id) {
        const { error } = await supabase.from("stakeholders").update(toDb(dbNode)).eq("id", id);
        if (error) throw error;
      } else {
        const maxId = nodes.length ? Math.max(...nodes.map(n => n.id)) : 0;
        id = maxId + 1;
        const { error } = await supabase.from("stakeholders").insert(toDb({ ...dbNode, id }));
        if (error) throw error;
      }
      await saveExtras(id, form);
      await fetchNodes();
      setEditing(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this stakeholder? Their direct reports will also be removed.")) return;
    setSaving(true);
    setError(null);
    try {
      const childIds = nodes.filter(n => n.parentId === id).map(n => n.id);
      const allIds = [id, ...childIds];
      if (childIds.length) {
        await supabase.from("stakeholders").delete().in("id", childIds);
      }
      const { error } = await supabase.from("stakeholders").delete().eq("id", id);
      if (error) throw error;
      // Tidy up the extras rows for the removed stakeholders.
      await fetch("/api/extras", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stakeholder_ids: allIds }),
      }).catch(() => {});
      await fetchNodes();
      setEditing(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const matchesFilters = (n) => {
    if (filterStance !== "all" && n.stance !== filterStance) return false;
    if (filterInfluence !== "all" && n.influence !== filterInfluence) return false;
    if (filterDept !== "all" && n.dept !== filterDept) return false;
    if (filterOwner !== "all") {
      if (filterOwner === "__unassigned__") { if (n.c3Owner) return false; }
      else if (n.c3Owner !== filterOwner) return false;
    }
    if (search && !n.name.toLowerCase().includes(search.toLowerCase()) &&
        !(n.title || "").toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  };

  const filtered = nodes.filter(matchesFilters);
  const { roots: allTree }      = buildTree(nodes);
  const { roots: filteredTree } = buildTree(filtered);
  const isFiltering = search || filterStance !== "all" || filterInfluence !== "all" ||
                      filterDept !== "all" || filterOwner !== "all";

  const owners = [...new Set(nodes.map(n => n.c3Owner).filter(Boolean))].sort();

  const stats = {
    Champion:  nodes.filter(n => n.stance === "Champion").length,
    Supporter: nodes.filter(n => n.stance === "Supporter").length,
    Neutral:   nodes.filter(n => n.stance === "Neutral").length,
    Sceptic:   nodes.filter(n => n.stance === "Sceptic").length,
    Blocker:   nodes.filter(n => n.stance === "Blocker").length,
    highInfluence: nodes.filter(n => n.influence === "High").length,
    budget:    nodes.filter(n => n.budget).length,
    decision:  nodes.filter(n => n.decision).length,
  };

  const selStyle = { background: "#0f172a", border: "1px solid #334155", borderRadius: 8, color: "#94a3b8", padding: "7px 10px", fontSize: 12, outline: "none" };

  if (loading) return (
    <div style={{ background: "#020817", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ textAlign: "center" }}>
        <div style={{ color: "#3b82f6", fontSize: 40, marginBottom: 16 }}>⟳</div>
        <div style={{ color: "#64748b", fontSize: 14, fontFamily: "Georgia, serif" }}>Connecting to database…</div>
      </div>
    </div>
  );

  return (
    <div style={{ background: "#020817", minHeight: "100vh", display: "flex", flexDirection: "column", fontFamily: "'Segoe UI', system-ui, sans-serif", color: "#f8fafc" }}>

      {error && (
        <div style={{ background: "#7f1d1d", borderBottom: "1px solid #ef4444", padding: "10px 28px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ color: "#fca5a5", fontSize: 13 }}>⚠️ {error}</span>
          <button onClick={() => setError(null)} style={{ background: "transparent", border: "none", color: "#fca5a5", cursor: "pointer", fontSize: 16 }}>✕</button>
        </div>
      )}

      {/* Header */}
      <div style={{ background: "#0a1628", borderBottom: "1px solid #1e293b", padding: "16px 28px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontFamily: "Georgia, serif", fontWeight: 900, fontSize: 22, color: "#f8fafc", letterSpacing: "-0.5px" }}>Stakeholder Map</span>
            <span style={{ background: "#3b82f622", border: "1px solid #3b82f655", color: "#60a5fa", fontSize: 11, fontWeight: 700, padding: "3px 8px", borderRadius: 20 }}>GSK × C3.ai</span>
            <span style={{ background: "#22c55e22", border: "1px solid #22c55e55", color: "#4ade80", fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 20 }}>● Live</span>
          </div>
          <div style={{ color: "#475569", fontSize: 11, marginTop: 3 }}>
            {nodes.length} stakeholders · core fields sync instantly · new fields refresh on reload
            {lastUpdated && ` · updated ${lastUpdated.toLocaleTimeString()}`}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {[
            { label: "Champion",  val: stats.Champion,  color: STANCE_COLORS.Champion },
            { label: "Supporter", val: stats.Supporter, color: STANCE_COLORS.Supporter },
            { label: "Neutral",   val: stats.Neutral,   color: STANCE_COLORS.Neutral },
            { label: "Sceptic",   val: stats.Sceptic,   color: STANCE_COLORS.Sceptic },
            { label: "Blocker",   val: stats.Blocker,   color: STANCE_COLORS.Blocker },
            { label: "High Influence", val: stats.highInfluence, color: "#f8fafc" },
            { label: "Budget Power",   val: stats.budget,   color: "#4ade80" },
            { label: "Decision Power", val: stats.decision, color: "#60a5fa" },
          ].map(s => (
            <div key={s.label} style={{ background: "#0f172a", border: `1px solid ${s.color}33`, borderRadius: 8, padding: "6px 12px", display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ color: s.color, fontWeight: 800, fontSize: 16 }}>{s.val}</span>
              <span style={{ color: "#64748b", fontSize: 10, fontWeight: 600 }}>{s.label}</span>
            </div>
          ))}
          <button
            onClick={() => setEditing({ name: "", title: "", dept: "Technology", sentiment: "neutral", stance: "Neutral", influence: "", c3Owner: "", nextAction: "", budget: false, decision: false, parentId: null })}
            style={{ background: "linear-gradient(135deg, #3b82f6, #6366f1)", border: "none", borderRadius: 8, color: "#fff", padding: "8px 16px", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>
            + Add
          </button>
          <button onClick={fetchNodes} style={{ background: "transparent", border: "1px solid #334155", borderRadius: 8, color: "#64748b", padding: "8px 12px", fontSize: 12, cursor: "pointer" }}>
            ↺ Refresh
          </button>
        </div>
      </div>

      {/* Nav + Filters */}
      <div style={{ background: "#0a1628", borderBottom: "1px solid #1e293b", padding: "10px 28px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ display: "flex", background: "#0f172a", border: "1px solid #334155", borderRadius: 8, overflow: "hidden" }}>
          {["map", "grid"].map(v => (
            <button key={v} onClick={() => setView(v)} style={{
              padding: "7px 16px", border: "none", cursor: "pointer", fontSize: 12, fontWeight: 700,
              textTransform: "capitalize",
              background: view === v ? "linear-gradient(135deg, #3b82f6, #6366f1)" : "transparent",
              color: view === v ? "#fff" : "#64748b",
            }}>{v}</button>
          ))}
        </div>
        <input
          placeholder="🔍 Search stakeholders..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, color: "#f8fafc", padding: "7px 12px", fontSize: 12, outline: "none", width: 200 }}
        />
        <select value={filterStance} onChange={e => setFilterStance(e.target.value)} style={selStyle}>
          <option value="all">All Stances</option>
          {STANCE_VALUES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={filterInfluence} onChange={e => setFilterInfluence(e.target.value)} style={selStyle}>
          <option value="all">All Influence</option>
          {INFLUENCE_VALUES.map(v => <option key={v} value={v}>{v}</option>)}
        </select>
        <select value={filterDept} onChange={e => setFilterDept(e.target.value)} style={selStyle}>
          <option value="all">All Departments</option>
          {Object.keys(DEPT_COLORS).map(d => <option key={d} value={d}>{d}</option>)}
        </select>
        <select value={filterOwner} onChange={e => setFilterOwner(e.target.value)} style={selStyle}>
          <option value="all">All Owners</option>
          {owners.map(o => <option key={o} value={o}>{o}</option>)}
          <option value="__unassigned__">Unassigned</option>
        </select>
        <div style={{ display: "flex", gap: 14, marginLeft: "auto", flexWrap: "wrap" }}>
          {Object.entries(DEPT_COLORS).filter(([k]) => k !== "Executive").map(([dept, color]) => (
            <div key={dept} style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <div style={{ width: 10, height: 10, borderRadius: 2, background: color }} />
              <span style={{ color: "#64748b", fontSize: 10 }}>{dept}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Main view */}
      {view === "map" ? (
        <div ref={containerRef} style={{ padding: 32, overflowX: "auto", overflowY: "auto", flex: 1 }}>
          <div style={{ display: "inline-flex", flexDirection: "column", gap: 0 }}>
            {(isFiltering ? filteredTree : allTree).map(root => (
              <TreeNode key={root.id} node={root} onEdit={setEditing} depth={0} />
            ))}
          </div>
        </div>
      ) : (
        <GridView nodes={filtered} onEdit={setEditing} />
      )}

      {/* Table */}
      <div style={{ padding: "0 32px 40px" }}>
        <h3 style={{ color: "#475569", fontSize: 12, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", marginBottom: 14 }}>
          Full Stakeholder List
        </h3>
        <div style={{ overflowX: "auto", borderRadius: 10, border: "1px solid #1e293b" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ background: "#0f172a" }}>
                {["Name", "Title", "Department", "Stance", "Influence", "Budget", "Decision", "Reports To", "C3 Owner", "Next Action", ""].map((h, i) => (
                  <th key={h + i} style={{ color: "#475569", padding: "10px 14px", textAlign: "left", fontWeight: 700, fontSize: 11, borderBottom: "1px solid #1e293b" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {nodes.map((n, i) => {
                const parent = nodes.find(p => p.id === n.parentId);
                return (
                  <tr key={n.id}
                    style={{ background: i % 2 === 0 ? "#020817" : "#060f1e" }}
                    onMouseEnter={e => e.currentTarget.style.background = "#0f172a"}
                    onMouseLeave={e => e.currentTarget.style.background = i % 2 === 0 ? "#020817" : "#060f1e"}
                  >
                    <td style={{ padding: "8px 14px", color: "#f8fafc", fontWeight: 600 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                        <StanceBadge stance={n.stance} />
                        {n.name}
                      </div>
                    </td>
                    <td style={{ padding: "8px 14px", color: "#94a3b8" }}>{n.title}</td>
                    <td style={{ padding: "8px 14px" }}>
                      <span style={{
                        fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 20,
                        background: (DEPT_COLORS[n.dept] || "#94a3b8") + "22",
                        color: DEPT_COLORS[n.dept] || "#94a3b8",
                        border: `1px solid ${(DEPT_COLORS[n.dept] || "#94a3b8")}55`,
                      }}>{n.dept}</span>
                    </td>
                    <td style={{ padding: "8px 14px" }}>
                      <span style={{ color: STANCE_COLORS[n.stance], fontWeight: 700, fontSize: 11 }}>● {n.stance}</span>
                    </td>
                    <td style={{ padding: "8px 14px", color: n.influence ? "#e2e8f0" : "#334155", fontWeight: 700 }}>{n.influence || "–"}</td>
                    <td style={{ padding: "8px 14px" }}>
                      <span style={{ color: n.budget ? "#4ade80" : "#334155", fontWeight: 700 }}>{n.budget ? "✓" : "–"}</span>
                    </td>
                    <td style={{ padding: "8px 14px" }}>
                      <span style={{ color: n.decision ? "#60a5fa" : "#334155", fontWeight: 700 }}>{n.decision ? "✓" : "–"}</span>
                    </td>
                    <td style={{ padding: "8px 14px", color: "#64748b" }}>{parent?.name || "—"}</td>
                    <td style={{ padding: "8px 14px", color: n.c3Owner ? "#7dd3fc" : "#475569", fontStyle: n.c3Owner ? "normal" : "italic" }}>{n.c3Owner || "Unassigned"}</td>
                    <td style={{ padding: "8px 14px", color: "#94a3b8", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={n.nextAction || ""}>
                      {n.nextAction || "—"}
                    </td>
                    <td style={{ padding: "8px 14px" }}>
                      <button onClick={() => setEditing(n)} style={{
                        background: "transparent", border: "1px solid #334155", borderRadius: 5,
                        color: "#64748b", padding: "4px 10px", fontSize: 11, cursor: "pointer",
                      }}>Edit</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <Modal node={editing} allNodes={nodes} onSave={handleSave} onDelete={handleDelete} onClose={() => setEditing(null)} saving={saving} />
      )}
    </div>
  );
}
