"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Brain, Check, LoaderCircle, Plus, ShieldCheck, Trash2 } from "lucide-react";
import PageHeading from "@/components/page-heading";
import { apiFetch } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import type { Memory } from "@/types/api";

const categories: Memory["category"][] = ["PERSONAL", "PREFERENCE", "GOAL", "IMPORTANT_NOTE"];

export default function MemoriesPanel() {
  const [items, setItems] = useState<Memory[]>([]);
  const [category, setCategory] = useState<Memory["category"]>("PERSONAL");
  const [content, setContent] = useState("");
  const [approved, setApproved] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true); setError("");
    try { setItems(await apiFetch<Memory[]>("/api/v1/memories")); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Memories could not be loaded."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!approved) { setError("Confirm that you want JARVIS to save this information."); return; }
    if (!content.trim()) return;
    setSaving(true); setError("");
    try {
      await apiFetch<Memory>("/api/v1/memories", {
        method: "POST",
        body: JSON.stringify({ category, content: content.trim(), explicitApproval: true })
      });
      setContent(""); setApproved(false);
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Memory could not be saved."); }
    finally { setSaving(false); }
  }

  async function saveEdit(item: Memory) {
    if (!editingContent.trim()) return;
    setError("");
    try {
      await apiFetch<Memory>("/api/v1/memories/" + encodeURIComponent(item.id), {
        method: "PATCH", body: JSON.stringify({ content: editingContent.trim() })
      });
      setEditingId(null); setEditingContent("");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Memory could not be updated."); }
  }

  async function remove(item: Memory) {
    setError("");
    try {
      await apiFetch<void>("/api/v1/memories/" + encodeURIComponent(item.id), { method: "DELETE" });
      setItems(current => current.filter(value => value.id !== item.id));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Memory could not be deleted."); }
  }

  return (
    <div>
      <PageHeading eyebrow="USER-APPROVED INFORMATION" title="Memories" description="Only information you explicitly approve is saved. You can review, edit or delete it at any time." />
      <section className="surface-card">
        <h2 className="panel-heading"><Plus size={16} /> Save a memory</h2>
        <form className="stack" onSubmit={create}>
          <div className="field"><label htmlFor="memory-category">Category</label>
            <select id="memory-category" value={category} onChange={event => setCategory(event.target.value as Memory["category"])}>
              {categories.map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
            </select>
          </div>
          <div className="field"><label htmlFor="memory-content">What should JARVIS remember?</label>
            <textarea id="memory-content" value={content} onChange={event => setContent(event.target.value)}
              maxLength={2000} placeholder="Write one useful detail..." required />
          </div>
          <label className="approval-check">
            <input type="checkbox" checked={approved} onChange={event => setApproved(event.target.checked)} />
            <span>I explicitly approve saving this information to my JARVIS account.</span>
          </label>
          <div className="button-row">
            <button className="button button-primary" type="submit" disabled={!approved || !content.trim() || saving}>
              {saving ? <LoaderCircle className="spin" size={15} /> : <ShieldCheck size={15} />} Save approved memory
            </button>
            <span className="meta-text">{content.length}/2000 characters</span>
          </div>
        </form>
      </section>
      {error && <div className="status-message status-message-error feature-error">{error}</div>}

      <div className="section-title-row"><div><h2>Your saved memories</h2><p>{items.length} saved entries</p></div></div>
      <section className="surface-card">
        {loading ? <div className="loading-row"><LoaderCircle className="spin" size={16} /> Loading memories...</div> :
          items.length === 0 ? <div className="empty-state"><Brain size={24} /><strong>No saved memories yet</strong><p>Ask JARVIS to remember a detail and approve it before it is saved.</p></div> :
          items.map(item => (
            <article className="memory-row" key={item.id}>
              <div className="memory-row-top"><span className="pill-label">{item.category.replaceAll("_", " ")}</span><span className="meta-text">Saved {formatDate(item.createdAt)}</span></div>
              {editingId === item.id ? (
                <div className="stack-sm">
                  <textarea className="input-control" value={editingContent} onChange={event => setEditingContent(event.target.value)} maxLength={2000} aria-label="Edit memory" />
                  <div className="button-row">
                    <button className="button button-primary button-small" onClick={() => void saveEdit(item)}><Check size={14} /> Save changes</button>
                    <button className="button button-small" onClick={() => setEditingId(null)}>Cancel</button>
                  </div>
                </div>
              ) : <p className="memory-content">{item.content}</p>}
              {editingId !== item.id && <div className="button-row">
                <button className="button button-small" onClick={() => { setEditingId(item.id); setEditingContent(item.content); }}>Edit</button>
                <button className="button button-small button-danger" onClick={() => void remove(item)}><Trash2 size={13} /> Delete</button>
              </div>}
            </article>
          ))}
      </section>
    </div>
  );
}
