"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CalendarDays, Check, Clock3, LoaderCircle, Plus, Trash2 } from "lucide-react";
import PageHeading from "@/components/page-heading";
import { apiFetch } from "@/lib/api-client";
import { formatDate, formatDateTime } from "@/lib/format";
import { localDateTimeToIso } from "@/lib/date-time";
import type { Reminder, Settings } from "@/types/api";

export default function RemindersPanel() {
  const [items, setItems] = useState<Reminder[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [timeZone, setTimeZone] = useState("Asia/Kolkata");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const [reminders, settings] = await Promise.all([
        apiFetch<Reminder[]>("/api/v1/reminders"),
        apiFetch<Settings>("/api/v1/settings")
      ]);
      setItems(reminders);
      setTimeZone(settings.timezone || "Asia/Kolkata");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Reminders could not be loaded."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !dueDate) { setError("Add a title and a date for this reminder."); return; }
    setSaving(true); setError("");
    try {
      const payload: Record<string, string> = {
        title: title.trim(), timeZone,
        ...(description.trim() ? { description: description.trim() } : {})
      };
      if (dueTime) {
        payload.dueAt = localDateTimeToIso(dueDate, dueTime, timeZone);
      } else payload.dueDate = dueDate;

      await apiFetch<Reminder>("/api/v1/reminders", { method: "POST", body: JSON.stringify(payload) });
      setTitle(""); setDescription(""); setDueDate(""); setDueTime("");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Reminder could not be saved."); }
    finally { setSaving(false); }
  }

  async function updateStatus(item: Reminder, status: Reminder["status"]) {
    setError("");
    try {
      await apiFetch<Reminder>("/api/v1/reminders/" + encodeURIComponent(item.id), {
        method: "PATCH", body: JSON.stringify({ status })
      });
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Reminder could not be updated."); }
  }

  async function remove(item: Reminder) {
    setError("");
    try {
      await apiFetch<void>("/api/v1/reminders/" + encodeURIComponent(item.id), { method: "DELETE" });
      setItems(current => current.filter(value => value.id !== item.id));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Reminder could not be deleted."); }
  }

  const pending = items.filter(item => item.status === "PENDING");
  const completed = items.filter(item => item.status === "COMPLETED");

  return (
    <div>
      <PageHeading eyebrow="PERSONAL ORGANIZATION" title="Reminders" description="Save a date-only reminder or choose an exact time. JARVIS will not invent a time if you leave it blank." />
      <section className="surface-card">
        <h2 className="panel-heading"><Plus size={16} /> Create a reminder</h2>
        <form className="form-grid" onSubmit={create}>
          <div className="field field-full"><label htmlFor="reminder-title">What should JARVIS remind you about?</label>
            <input id="reminder-title" value={title} onChange={event => setTitle(event.target.value)} maxLength={160} placeholder="Submit the project report" required />
          </div>
          <div className="field field-full"><label htmlFor="reminder-description">Notes (optional)</label>
            <input id="reminder-description" value={description} onChange={event => setDescription(event.target.value)} maxLength={1000} placeholder="Add a short note" />
          </div>
          <div className="field"><label htmlFor="reminder-date">Date</label>
            <input id="reminder-date" type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} required />
          </div>
          <div className="field"><label htmlFor="reminder-time">Time (optional)</label>
            <input id="reminder-time" type="time" value={dueTime} onChange={event => setDueTime(event.target.value)} />
          </div>
          <div className="field-full button-row">
            <button className="button button-primary" type="submit" disabled={saving}>{saving ? <LoaderCircle className="spin" size={15} /> : <Plus size={15} />} Save reminder</button>
            <span className="meta-text">Timezone: {timeZone}</span>
          </div>
        </form>
      </section>
      {error && <div className="status-message status-message-error feature-error">{error}</div>}

      <div className="section-title-row"><div><h2>Pending</h2><p>{pending.length} reminders</p></div></div>
      <section className="surface-card">
        {loading ? <div className="loading-row"><LoaderCircle className="spin" size={16} /> Loading reminders...</div> :
          pending.length === 0 ? <div className="empty-state"><CalendarDays size={24} /><strong>No pending reminders</strong><p>Create one above, or ask JARVIS to remind you about something.</p></div> :
          pending.map(item => (
            <div className="list-row" key={item.id}>
              <div className="list-row-main"><strong>{item.title}</strong>
                <span>{item.dueAt ? formatDateTime(item.dueAt, item.timeZone) : formatDate(item.dueDate?.slice(0, 10), item.timeZone) + " · All day"}</span>
                {item.description && <span>{item.description}</span>}
              </div>
              <div className="button-row">
                <button className="button button-small" onClick={() => void updateStatus(item, "COMPLETED")}><Check size={14} /> Complete</button>
                <button className="icon-button" aria-label="Delete reminder" onClick={() => void remove(item)}><Trash2 size={15} /></button>
              </div>
            </div>
          ))}
      </section>

      {completed.length > 0 && <>
        <div className="section-title-row"><div><h2>Completed</h2><p>{completed.length} completed reminders</p></div></div>
        <section className="surface-card">
          {completed.map(item => <div className="list-row" key={item.id}>
            <div className="list-row-main"><strong className="completed-title">{item.title}</strong><span>{item.dueAt ? formatDateTime(item.dueAt, item.timeZone) : formatDate(item.dueDate?.slice(0, 10), item.timeZone)}</span></div>
            <button className="icon-button" aria-label="Delete reminder" onClick={() => void remove(item)}><Trash2 size={15} /></button>
          </div>)}
        </section>
      </>}
      <div className="provider-note"><Clock3 size={13} /> Exact times are interpreted using your browser's local clock and saved with the selected account timezone. Verify the timezone in Settings.</div>
    </div>
  );
}
