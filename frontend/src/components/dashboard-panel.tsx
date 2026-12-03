"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight, CalendarDays, ChartLine, CloudSun, LoaderCircle, Newspaper,
  MessageSquare, Mic, RefreshCw
} from "lucide-react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useConversation } from "@/components/conversation-provider";
import { celsiusToFahrenheit, formatDate, formatDateTime } from "@/lib/format";
import type {
  MarketOverview, NewsResponse, Reminder, Settings, WeatherCurrentResponse
} from "@/types/api";

interface DashboardData {
  settings: Settings | null;
  weather: WeatherCurrentResponse | null;
  news: NewsResponse | null;
  markets: MarketOverview | null;
  reminders: Reminder[];
}
const emptyData: DashboardData = { settings: null, weather: null, news: null, markets: null, reminders: [] };

export default function DashboardPanel() {
  const router = useRouter();
  const { sendMessage, isSending } = useConversation();
  const [data, setData] = useState<DashboardData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);
  const [draft, setDraft] = useState("");

  async function loadDashboard() {
    setLoading(true);
    setErrors([]);
    const failed: string[] = [];
    try {
      const settings = await apiFetch<Settings>("/api/v1/settings");
      const tasks: Promise<unknown>[] = [
        apiFetch<NewsResponse>("/api/v1/news?topic=India&limit=4").catch(error => { failed.push("News is not available: " + safeError(error)); return null; }),
        apiFetch<MarketOverview>("/api/v1/markets/overview").catch(error => { failed.push("Markets are not available: " + safeError(error)); return null; }),
        apiFetch<Reminder[]>("/api/v1/reminders").catch(error => { failed.push("Reminders are not available: " + safeError(error)); return []; })
      ];
      if (settings.preferredLocation) {
        tasks.push(apiFetch<WeatherCurrentResponse>("/api/v1/weather/current").catch(error => {
          failed.push("Weather is not available: " + safeError(error)); return null;
        }));
      } else {
        tasks.push(Promise.resolve(null));
      }
      const [news, markets, reminders, weather] = await Promise.all(tasks) as [
        NewsResponse | null, MarketOverview | null, Reminder[], WeatherCurrentResponse | null
      ];
      setData({ settings, news, markets, reminders, weather });
    } catch (error) {
      failed.push(safeError(error));
    } finally {
      setErrors(failed);
      setLoading(false);
    }
  }

  useEffect(() => { void loadDashboard(); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || isSending) return;
    setDraft("");
    await sendMessage(message);
    router.push("/chat");
  }

  const upcoming = data.reminders.filter(item => item.status === "PENDING").slice(0, 3);
  const firstArticle = data.news?.articles[0];
  const quoteCount = data.markets?.quotes.filter(item => item.status === "ok").length ?? 0;

  return (
    <div>
      <section className="dashboard-hero">
        <div className="hero-emblem"><MessageSquare size={25} /></div>
        <div className="hero-welcome">Welcome back <span>✦</span></div>
        <h1 className="hero-title">What can I help you with today?</h1>
        <form className="composer" onSubmit={submit}>
          <textarea value={draft} onChange={event => setDraft(event.target.value)}
            onKeyDown={event => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Ask JARVIS anything..." maxLength={4000} rows={2} aria-label="Ask JARVIS" />
          <div className="composer-actions">
            <div className="composer-tools">
              <span className="composer-chip"><MessageSquare size={13} /><span>Ask anything</span></span>
              <Link className="composer-chip" href="/assistant"><Mic size={13} /><span>Talk live</span></Link>
            </div>
            <button type="submit" className="send-button" disabled={!draft.trim() || isSending}>
              {isSending ? <LoaderCircle className="spin" size={15} /> : <ArrowRight size={16} />} Send
            </button>
          </div>
        </form>
      </section>

      <div className="section-title-row">
        <div><h2>Your day at a glance</h2><p>Live information from your connected JARVIS services.</p></div>
        <button className="icon-button" aria-label="Refresh dashboard" title="Refresh" onClick={() => void loadDashboard()}><RefreshCw size={16} /></button>
      </div>

      {errors.length > 0 && <div className="status-message status-message-error dashboard-errors">{errors.join(" ")}</div>}
      <div className="dashboard-grid">
        <Link href="/weather" className="info-card">
          <div className="info-card-head"><span>Weather</span><span className="info-icon"><CloudSun size={17} /></span></div>
          {loading ? <div className="loading-row"><LoaderCircle className="spin" size={15} /></div> :
            data.weather ? <>
              <div className="info-value">{Math.round(data.settings?.temperatureUnit === "FAHRENHEIT" ? celsiusToFahrenheit(data.weather.current.temperatureC) : data.weather.current.temperatureC)}°{data.settings?.temperatureUnit === "FAHRENHEIT" ? "F" : "C"}</div>
              <div className="info-description">{data.weather.current.condition} · {data.weather.location.name}</div>
              <div className="info-foot">Feels like {Math.round(data.settings?.temperatureUnit === "FAHRENHEIT" ? celsiusToFahrenheit(data.weather.current.feelsLikeC) : data.weather.current.feelsLikeC)}°{data.settings?.temperatureUnit === "FAHRENHEIT" ? "F" : "C"}</div>
            </> : <>
              <div className="info-value">Set a city</div>
              <div className="info-description">Choose a preferred location in Settings to see local weather.</div>
              <div className="info-foot">Open weather settings ↗</div>
            </>}
        </Link>

        <Link href="/news" className="info-card">
          <div className="info-card-head"><span>Latest news</span><span className="info-icon"><Newspaper size={17} /></span></div>
          {loading ? <div className="loading-row"><LoaderCircle className="spin" size={15} /></div> :
            firstArticle ? <>
              <div className="info-description info-description-strong">{firstArticle.title}</div>
              <div className="info-foot">{firstArticle.publisher} · {firstArticle.publishedAt ? formatDate(firstArticle.publishedAt) : "Date not supplied"}</div>
            </> : <>
              <div className="info-value">No headlines</div><div className="info-description">News results are not available right now.</div>
            </>}
        </Link>

        <Link href="/markets" className="info-card">
          <div className="info-card-head"><span>Market watchlist</span><span className="info-icon"><ChartLine size={17} /></span></div>
          {loading ? <div className="loading-row"><LoaderCircle className="spin" size={15} /></div> :
            <><div className="info-value">{quoteCount}</div><div className="info-description">Daily quotes available for your saved watchlist.</div><div className="info-foot">Previous-close data only</div></>}
        </Link>

        <Link href="/reminders" className="info-card">
          <div className="info-card-head"><span>Pending reminders</span><span className="info-icon"><CalendarDays size={17} /></span></div>
          {loading ? <div className="loading-row"><LoaderCircle className="spin" size={15} /></div> :
            <><div className="info-value">{data.reminders.filter(item => item.status === "PENDING").length}</div>
              <div className="info-description">{upcoming[0]?.title ?? "No upcoming reminder at the moment."}</div>
              <div className="info-foot">{upcoming[0] ? upcoming[0].dueAt ? formatDateTime(upcoming[0].dueAt, upcoming[0].timeZone) : formatDate(upcoming[0].dueDate?.slice(0, 10), upcoming[0].timeZone) + " · All day" : "Create a reminder ↗"}</div></>}
        </Link>
      </div>

      <div className="section-title-row section-top-spaced">
        <div><h2>Coming up</h2><p>Your next pending reminders.</p></div>
        <Link className="text-link" href="/reminders">Open reminders <ArrowRight size={13} /></Link>
      </div>
      <section className="surface-card">
        {loading ? <div className="loading-row"><LoaderCircle className="spin" size={15} /> Loading reminders...</div> :
          upcoming.length > 0 ? upcoming.map(item => (
            <div className="list-row" key={item.id}>
              <div className="list-row-main"><strong>{item.title}</strong><span>{item.dueAt ? formatDateTime(item.dueAt, item.timeZone) : formatDate(item.dueDate?.slice(0, 10), item.timeZone) + " · All day"}</span></div>
              <span className="pill-label">Pending</span>
            </div>
          )) : <div className="empty-state"><CalendarDays size={22} /><strong>No pending reminders</strong><p>When you save a reminder, it will appear here.</p></div>}
      </section>

      <div className="dashboard-bottom-note">
        <span>JARVIS</span><span>Only approved memories are saved. Chat sessions are temporary.</span>
      </div>
    </div>
  );
}

function safeError(error: unknown): string {
  if (error instanceof ApiError && error.code === "NETWORK_ERROR") return "Check that the backend is running.";
  return error instanceof Error ? error.message : "Please try again later.";
}
