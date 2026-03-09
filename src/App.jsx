import { useState, useRef, useEffect } from "react";
import { supabase } from "./supabase.js";

// ─── constants ───────────────────────────────────────────────
const SENTIMENT_COLORS = {
  positive: "#22c55e",
  neutral:  "#94a3b8",
  negative: "#ef4444",
};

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
function SentimentBadge({ sentiment }) {
  return (
    <span style={{
      display: "inline-block", width: 10, height: 10, borderRadius: "50%",
      background: SENTIMENT_COLORS[sentiment], flexShrink: 0,
      boxShadow: `0 0 5px ${SENTIMENT_COLORS[sentiment]}88`,
    }} />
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
        <SentimentBadge sentiment={node.sentiment} />
        <span style={{ color: "#f8fafc", fontWeight: 700, fontSize: compact ? 11 : 12, lineHeight: 1.2, flex: 1 }}>
          {node.name}
        </span>
      </div>
      {node.title && (
        <div style={{ color: "#94a3b8", fontSize: 10, marginBottom: 4, lineHeight: 1.3 }}>{node.title}</div>
      )}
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
      <div style={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 12, padding: 28, width: 420, maxHeight: "90vh", overflowY: "auto", boxShadow: "0 25px 50px #000000bb" }}>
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
          <label style={{ color: "#94a3b8", fontSize: 11, fontWeight: 600, display: "block", marginBottom: 8 }}>Sentiment toward C3.ai</label>
          <div style={{ display: "flex", gap: 8 }}>
            {["positive", "neutral", "negative"].map(s => (
              <button key={s} onClick={() => set("sentiment", s)} style={{
                flex: 1, padding: "8px 0", borderRadius: 6,
                border: `2px solid ${form.sentiment === s ? SENTIMENT_COLORS[s] : "#334155"}`,
                background: form.sentiment === s ? SENTIMENT_COLORS[s] + "22" : "transparent",
                color: form.sentiment === s ? SENTIMENT_COLORS[s] : "#64748b",
                fontWeight: 700, fontSize: 11, cursor: "pointer", textTransform: "capitalize",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
              }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: SENTIMENT_COLORS[s], display: "inline-block" }} />
                {s}
              </button>
            ))}
          </div>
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
  const [nodes, setNodes]                     = useState([]);
  const [loading, setLoading]                 = useState(true);
  const [saving, setSaving]                   = useState(false);
  const [error, setError]                     = useState(null);
  const [editing, setEditing]                 = useState(null);
  const [search, setSearch]                   = useState("");
  const [filterSentiment, setFilterSentiment] = useState("all");
  const [filterDept, setFilterDept]           = useState("all");
  const [lastUpdated, setLastUpdated]         = useState(null);
  const containerRef = useRef(null);

  const fetchNodes = async () => {
    const { data, error } = await supabase
      .from("stakeholders")
      .select("*")
      .order("id");
    if (error) { setError(error.message); return; }
    setNodes(data.map(fromDb));
    setLastUpdated(new Date());
    setError(null);
  };

  useEffect(() => {
    fetchNodes().finally(() => setLoading(false));

    // Real-time — all colleagues see changes instantly without refreshing
    const channel = supabase
      .channel("stakeholders-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "stakeholders" }, () => {
        fetchNodes();
      })
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, []);

  const handleSave = async (form) => {
    setSaving(true);
    setError(null);
    try {
      if (form.id) {
        const { error } = await supabase
          .from("stakeholders")
          .update(toDb(form))
          .eq("id", form.id);
        if (error) throw error;
      } else {
        const maxId = nodes.length ? Math.max(...nodes.map(n => n.id)) : 0;
        const { error } = await supabase
          .from("stakeholders")
          .insert(toDb({ ...form, id: maxId + 1 }));
        if (error) throw error;
      }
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
      if (childIds.length) {
        await supabase.from("stakeholders").delete().in("id", childIds);
      }
      const { error } = await supabase.from("stakeholders").delete().eq("id", id);
      if (error) throw error;
      setEditing(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const filtered = nodes.filter(n => {
    if (filterSentiment !== "all" && n.sentiment !== filterSentiment) return false;
    if (filterDept !== "all" && n.dept !== filterDept) return false;
    if (search && !n.name.toLowerCase().includes(search.toLowerCase()) &&
        !(n.title || "").toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const { roots: allTree }      = buildTree(nodes);
  const { roots: filteredTree } = buildTree(filtered);
  const isFiltering = search || filterSentiment !== "all" || filterDept !== "all";

  const stats = {
    positive: nodes.filter(n => n.sentiment === "positive").length,
    neutral:  nodes.filter(n => n.sentiment === "neutral").length,
    negative: nodes.filter(n => n.sentiment === "negative").length,
    budget:   nodes.filter(n => n.budget).length,
    decision: nodes.filter(n => n.decision).length,
  };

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
            {nodes.length} stakeholders · edits sync instantly to all teammates
            {lastUpdated && ` · updated ${lastUpdated.toLocaleTimeString()}`}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {[
            { label: "Positive",       val: stats.positive, color: "#22c55e" },
            { label: "Neutral",        val: stats.neutral,  color: "#94a3b8" },
            { label: "Negative",       val: stats.negative, color: "#ef4444" },
            { label: "Budget Power",   val: stats.budget,   color: "#4ade80" },
            { label: "Decision Power", val: stats.decision, color: "#60a5fa" },
          ].map(s => (
            <div key={s.label} style={{ background: "#0f172a", border: `1px solid ${s.color}33`, borderRadius: 8, padding: "6px 12px", display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ color: s.color, fontWeight: 800, fontSize: 16 }}>{s.val}</span>
              <span style={{ color: "#64748b", fontSize: 10, fontWeight: 600 }}>{s.label}</span>
            </div>
          ))}
          <button
            onClick={() => setEditing({ name: "", title: "", dept: "Technology", sentiment: "neutral", budget: false, decision: false, parentId: null })}
            style={{ background: "linear-gradient(135deg, #3b82f6, #6366f1)", border: "none", borderRadius: 8, color: "#fff", padding: "8px 16px", fontWeight: 800, fontSize: 13, cursor: "pointer" }}>
            + Add
          </button>
          <button onClick={fetchNodes} style={{ background: "transparent", border: "1px solid #334155", borderRadius: 8, color: "#64748b", padding: "8px 12px", fontSize: 12, cursor: "pointer" }}>
            ↺ Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div style={{ background: "#0a1628", borderBottom: "1px solid #1e293b", padding: "10px 28px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <input
          placeholder="🔍 Search stakeholders..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, color: "#f8fafc", padding: "7px 12px", fontSize: 12, outline: "none", width: 220 }}
        />
        <select value={filterSentiment} onChange={e => setFilterSentiment(e.target.value)}
          style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, color: "#94a3b8", padding: "7px 10px", fontSize: 12, outline: "none" }}>
          <option value="all">All Sentiments</option>
          <option value="positive">Positive</option>
          <option value="neutral">Neutral</option>
          <option value="negative">Negative</option>
        </select>
        <select value={filterDept} onChange={e => setFilterDept(e.target.value)}
          style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, color: "#94a3b8", padding: "7px 10px", fontSize: 12, outline: "none" }}>
          <option value="all">All Departments</option>
          {Object.keys(DEPT_COLORS).map(d => <option key={d} value={d}>{d}</option>)}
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

      {/* Tree */}
      <div ref={containerRef} style={{ padding: 32, overflowX: "auto", overflowY: "auto", flex: 1 }}>
        <div style={{ display: "inline-flex", flexDirection: "column", gap: 0 }}>
          {(isFiltering ? filteredTree : allTree).map(root => (
            <TreeNode key={root.id} node={root} onEdit={setEditing} depth={0} />
          ))}
        </div>
      </div>

      {/* Table */}
      <div style={{ padding: "0 32px 40px" }}>
        <h3 style={{ color: "#475569", fontSize: 12, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", marginBottom: 14 }}>
          Full Stakeholder List
        </h3>
        <div style={{ overflowX: "auto", borderRadius: 10, border: "1px solid #1e293b" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ background: "#0f172a" }}>
                {["Name", "Title", "Department", "Sentiment", "Budget", "Decision", "Reports To", ""].map(h => (
                  <th key={h} style={{ color: "#475569", padding: "10px 14px", textAlign: "left", fontWeight: 700, fontSize: 11, borderBottom: "1px solid #1e293b" }}>{h}</th>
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
                        <SentimentBadge sentiment={n.sentiment} />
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
                      <span style={{ color: SENTIMENT_COLORS[n.sentiment], fontWeight: 700, fontSize: 11, textTransform: "capitalize" }}>● {n.sentiment}</span>
                    </td>
                    <td style={{ padding: "8px 14px" }}>
                      <span style={{ color: n.budget ? "#4ade80" : "#334155", fontWeight: 700 }}>{n.budget ? "✓" : "–"}</span>
                    </td>
                    <td style={{ padding: "8px 14px" }}>
                      <span style={{ color: n.decision ? "#60a5fa" : "#334155", fontWeight: 700 }}>{n.decision ? "✓" : "–"}</span>
                    </td>
                    <td style={{ padding: "8px 14px", color: "#64748b" }}>{parent?.name || "—"}</td>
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
