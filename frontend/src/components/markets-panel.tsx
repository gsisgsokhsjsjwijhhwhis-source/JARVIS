"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ArrowDownRight, ArrowUpRight, ChartLine, LoaderCircle, Plus, RefreshCw, Trash2 } from "lucide-react";
import PageHeading from "@/components/page-heading";
import { apiFetch } from "@/lib/api-client";
import type { MarketOverview, StockQuote, WatchlistItem } from "@/types/api";

export default function MarketsPanel() {
  const [overview, setOverview] = useState<MarketOverview | null>(null);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [symbol, setSymbol] = useState("");
  const [searchQuoteResult, setSearchQuoteResult] = useState<StockQuote | null>(null);
  const [searching, setSearching] = useState(false);
  const [exchange, setExchange] = useState<"NSE" | "BSE">("NSE");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const [items, prices] = await Promise.all([
        apiFetch<WatchlistItem[]>("/api/v1/watchlist"),
        apiFetch<MarketOverview>("/api/v1/markets/overview")
      ]);
      setWatchlist(items);
      setOverview(prices);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Market data could not be loaded.");
    } finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  async function searchQuote() {
    const query = symbol.trim();
    if (!query) return;
    setSearching(true);
    setError("");
    setSearchQuoteResult(null);
    try {
      const result = await apiFetch<StockQuote>(
        "/api/v1/markets/stocks/" + encodeURIComponent(query) + "?exchange=" + exchange
      );
      setSearchQuoteResult(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "That stock or index could not be found.");
    } finally {
      setSearching(false);
    }
  }

  async function addStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!symbol.trim()) return;
    setSaving(true); setError("");
    try {
      await apiFetch<WatchlistItem>("/api/v1/watchlist", {
        method: "POST", body: JSON.stringify({ symbol: symbol.trim().toUpperCase(), exchange })
      });
      setSymbol("");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Stock could not be added.");
    } finally { setSaving(false); }
  }

  async function removeStock(id: string) {
    setError("");
    try {
      await apiFetch<void>("/api/v1/watchlist/" + encodeURIComponent(id), { method: "DELETE" });
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Stock could not be removed."); }
  }

  return (
    <div>
      <PageHeading eyebrow="MARKET INFORMATION" title="Markets" description="Indian equities and index quotes with latest available prices, session timings and freshness labels." />
      <form className="surface-card watchlist-form" onSubmit={addStock}>
        <div className="field"><label htmlFor="stock-symbol">Stock symbol</label>
          <input id="stock-symbol" value={symbol} onChange={event => { setSymbol(event.target.value); setSearchQuoteResult(null); }} maxLength={32} placeholder="RELIANCE, Tata Gold, Tata Investment, NIFTY 50" />
        </div>
        <div className="field"><label htmlFor="stock-exchange">Exchange</label>
          <select id="stock-exchange" value={exchange} onChange={event => setExchange(event.target.value as "NSE" | "BSE")}>
            <option value="BSE">BSE</option><option value="NSE">NSE</option>
          </select>
        </div>
        <button type="button" className="button button-secondary" onClick={() => void searchQuote()} disabled={searching || !symbol.trim()}>
          {searching ? <LoaderCircle className="spin" size={15} /> : <ChartLine size={15} />} Search quote
        </button>
        <button type="submit" className="button button-primary" disabled={saving || !symbol.trim()}>
          {saving ? <LoaderCircle className="spin" size={15} /> : <Plus size={15} />} Add to watchlist
        </button>
      </form>
      {searchQuoteResult && (
        <section className="surface-card market-card market-search-result">
          <div className="market-card-title">
            <div>
              <strong>{searchQuoteResult.displayName}</strong>
              <span>{searchQuoteResult.symbol} · {searchQuoteResult.exchange} · {searchQuoteResult.lastTradingDate}</span>
            </div>
            <span className="pill-label">{searchQuoteResult.priceStatus === "delayed" ? "Delayed quote" : "Last available close"}</span>
          </div>
          <div className="market-price">{searchQuoteResult.currency === "INR" ? "₹" : ""}{searchQuoteResult.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}{searchQuoteResult.currency === "POINTS" ? " points" : ""}</div>
          <div className="market-change">
            {searchQuoteResult.changePercent === null ? "Change unavailable" : (searchQuoteResult.changePercent >= 0 ? "+" : "") + searchQuoteResult.changePercent.toFixed(2) + "%"}
          </div>
          <div className="market-quote-details">
            <span><small>Open</small><strong>{searchQuoteResult.currency === "INR" ? "₹" : ""}{searchQuoteResult.open.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong></span>
            <span><small>Day high</small><strong>{searchQuoteResult.currency === "INR" ? "₹" : ""}{searchQuoteResult.high.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong></span>
            <span><small>Day low</small><strong>{searchQuoteResult.currency === "INR" ? "₹" : ""}{searchQuoteResult.low.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong></span>
            <span><small>Previous close</small><strong>{searchQuoteResult.previousClose === null ? "—" : (searchQuoteResult.currency === "INR" ? "₹" : "") + searchQuoteResult.previousClose.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong></span>
          </div>
          {searchQuoteResult.quoteTime && <p className="provider-note">Quote time: {new Date(searchQuoteResult.quoteTime).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p>}
          <p className="provider-note">{searchQuoteResult.notice} <a href={searchQuoteResult.sourceUrl} target="_blank" rel="noopener noreferrer">Source</a></p>
        </section>
      )}
      {error && <div className="status-message status-message-error feature-error">{error}</div>}
      <div className="section-title-row"><div><h2>{watchlist.length === 0 ? "India indices" : "Your watchlist"}</h2><p>{watchlist.length === 0 ? "Default benchmarks · NIFTY 50 and SENSEX" : watchlist.length + " saved symbols"}</p></div>
        <button className="icon-button" aria-label="Refresh market data" onClick={() => void load()}><RefreshCw size={16} /></button>
      </div>
      {loading && <div className="loading-row"><LoaderCircle className="spin" size={16} /> Loading watchlist...</div>}
      {!loading && watchlist.length === 0 && (overview?.quotes.length ?? 0) === 0 && <div className="empty-state"><ChartLine size={25} /><strong>India index quotes are unavailable</strong><p>The market provider did not return NIFTY 50 or SENSEX. Try refreshing or search for a symbol above.</p></div>}
      <div className="market-list">
        {(overview?.quotes ?? []).map((item, index) => (
          <div className="surface-card market-card" key={item.status === "ok" ? item.quote.symbol + item.quote.exchange : item.symbol + item.exchange}>
            {item.status === "ok" ? (
              <>
                <div className="market-card-title"><div><strong>{item.quote.displayName}</strong><span>{item.quote.symbol} · {item.quote.exchange} · {item.quote.lastTradingDate}</span></div>
                  {watchlist.some(value => value.symbol === item.quote.symbol && value.exchange === item.quote.exchange) && <button className="icon-button" aria-label={"Remove " + item.quote.symbol} onClick={() => {
                    const saved = watchlist.find(value => value.symbol === item.quote.symbol && value.exchange === item.quote.exchange);
                    if (saved) void removeStock(saved.id);
                  }}><Trash2 size={15} /></button>}
                </div>
                <div className="market-price">{item.quote.currency === "INR" ? "₹" : ""}{item.quote.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}{item.quote.currency === "POINTS" ? " points" : ""}</div>
                <div className="market-change">
                  {item.quote.changePercent === null ? "Change unavailable" : <>
                    {item.quote.changePercent >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                    {item.quote.changePercent.toFixed(2)}%
                  </>}
                  <span>{item.quote.priceStatus === "delayed" ? "Delayed quote" : "Last available close"}</span>
                </div>
                <div className="market-quote-details">
                  <span><small>Open</small><strong>{item.quote.currency === "INR" ? "₹" : ""}{item.quote.open.toLocaleString("en-IN", { maximumFractionDigits: 2 })}{item.quote.currency === "POINTS" ? " pts" : ""}</strong></span>
                  <span><small>Day high</small><strong>{item.quote.currency === "INR" ? "₹" : ""}{item.quote.high.toLocaleString("en-IN", { maximumFractionDigits: 2 })}{item.quote.currency === "POINTS" ? " pts" : ""}</strong></span>
                  <span><small>Day low</small><strong>{item.quote.currency === "INR" ? "₹" : ""}{item.quote.low.toLocaleString("en-IN", { maximumFractionDigits: 2 })}{item.quote.currency === "POINTS" ? " pts" : ""}</strong></span>
                  <span><small>Previous close</small><strong>{item.quote.previousClose === null ? "—" : (item.quote.currency === "INR" ? "₹" : "") + item.quote.previousClose.toLocaleString("en-IN", { maximumFractionDigits: 2 }) + (item.quote.currency === "POINTS" ? " pts" : "")}</strong></span>
                </div>
                {item.quote.quoteTime && <div className="provider-note">Last quote time: {new Date(item.quote.quoteTime).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</div>}
                <div className="provider-note">{item.quote.notice} <a href={item.quote.sourceUrl} target="_blank" rel="noopener noreferrer">Source</a></div>
              </>
            ) : (
              <div className="market-card-title"><div><strong>{item.symbol}</strong><span>{item.exchange} · Quote unavailable</span><small>{item.message}</small></div>
                {watchlist.some(value => value.symbol === item.symbol && value.exchange === item.exchange) && <button className="icon-button" aria-label={"Remove " + item.symbol} onClick={() => {
                  const saved = watchlist.find(value => value.symbol === item.symbol && value.exchange === item.exchange);
                  if (saved) void removeStock(saved.id);
                }}><Trash2 size={15} /></button>}
              </div>
            )}
          </div>
        ))}
      </div>
      {overview && <p className="provider-note">{overview.note}</p>}
      <div className="status-message"><ChartLine size={16} /><span>Market data is descriptive only. JARVIS does not trade or issue automated buy/sell orders.</span></div>
    </div>
  );
}
