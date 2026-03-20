"use client";

import { useState, useCallback } from "react";
import type { SearchData } from "@/lib/types";

export default function Home() {
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SearchData | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = useCallback(async (searchKeyword?: string) => {
    const q = searchKeyword || keyword;
    if (!q.trim()) return;

    setLoading(true);
    setError(null);
    setKeyword(q);

    try {
      const [searchRes, suggestRes] = await Promise.all([
        fetch(`/api/search?q=${encodeURIComponent(q)}`),
        fetch(`/api/suggest?q=${encodeURIComponent(q)}`),
      ]);

      if (!searchRes.ok) {
        const err = await searchRes.json();
        throw new Error(err.error || "検索に失敗しました");
      }

      const searchData = await searchRes.json();
      const suggestData = await suggestRes.json();

      setData({ ...searchData, suggestedKeywords: suggestData.suggestions || [] });
      setSuggestions(suggestData.suggestions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "エラーが発生しました");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [keyword]);

  return (
    <div className="min-h-screen" style={{ background: "var(--background)" }}>
      {/* Header */}
      <header className="border-b" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: "var(--accent)" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>SEO Sales Tool</h1>
            <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>キーワード調査 &amp; 営業支援</p>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {/* Search Bar */}
        <div className="mb-6">
          <form
            onSubmit={(e) => { e.preventDefault(); handleSearch(); }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="対策キーワードを入力（例: Web制作 東京）"
              className="flex-1 px-4 py-3 rounded-lg border text-sm"
              style={{
                borderColor: "var(--border)",
                background: "var(--surface)",
                color: "var(--text-primary)",
              }}
            />
            <button
              type="submit"
              disabled={loading || !keyword.trim()}
              className="px-6 py-3 rounded-lg text-white text-sm font-medium transition-colors disabled:opacity-50"
              style={{ background: loading ? "var(--text-tertiary)" : "var(--accent)" }}
            >
              {loading ? "調査中..." : "調査"}
            </button>
          </form>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-6 p-4 rounded-lg text-sm" style={{ background: "var(--error-subtle)", color: "var(--error)" }}>
            {error}
          </div>
        )}

        {/* Loading skeleton */}
        {loading && <LoadingSkeleton />}

        {/* Results */}
        {data && !loading && (
          <div className="space-y-6 animate-fade-in">
            {/* KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <KPICard label="CPC（広告単価）" value={data.cpc || "--"} sub="1クリックあたり" accent />
              <KPICard label="検索ボリューム" value={data.searchVolume || "--"} sub="月間検索数" />
              <KPICard label="広告出稿数" value={String(data.adsCount)} sub="現在の広告数" />
              <KPICard
                label="SEO価値（月額）"
                value={data.organicTrafficValue || "--"}
                sub="1位表示時の広告換算"
                highlight
              />
            </div>

            {/* AI Overview Alert */}
            {data.hasAiOverview && (
              <div className="p-4 rounded-lg border flex items-start gap-3" style={{ background: "#fdf4ff", borderColor: "#e9d5ff" }}>
                <span className="text-lg">AI</span>
                <div>
                  <p className="text-sm font-medium" style={{ color: "#7c3aed" }}>AIオーバービューが表示されています</p>
                  <p className="text-xs mt-1" style={{ color: "#8b5cf6" }}>
                    このキーワードではGoogleのAI回答が表示されており、オーガニック順位のCTRが低下する可能性があります。AIO対策の提案が有効です。
                  </p>
                </div>
              </div>
            )}

            {/* Sales Talking Point */}
            {data.cpc && data.organicTrafficValue && (
              <div className="p-4 rounded-lg border" style={{ background: "var(--success-subtle)", borderColor: "#bbf7d0" }}>
                <p className="text-xs font-medium mb-1" style={{ color: "var(--success)" }}>営業トークポイント</p>
                <p className="text-sm" style={{ color: "#166534" }}>
                  「{data.keyword}」でリスティング広告を出すと1クリック{data.cpc}かかります。
                  SEOで1位を取れば、月間{data.organicTrafficValue}相当のトラフィックを広告費ゼロで獲得できます。
                  {data.hasAiOverview && "さらにAIオーバービューにも対応することで、AI検索時代でも集客を確保できます。"}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* SERP Results - Main Column */}
              <div className="lg:col-span-2 space-y-6">
                {/* Organic Results */}
                <section>
                  <h2 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                    <span className="w-5 h-5 rounded flex items-center justify-center text-xs text-white" style={{ background: "var(--accent)" }}>G</span>
                    検索結果 1ページ目
                  </h2>
                  <div className="rounded-lg border overflow-hidden" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
                    <table className="w-full text-sm">
                      <thead>
                        <tr style={{ background: "var(--surface-hover)" }}>
                          <th className="px-3 py-2 text-left font-medium w-10" style={{ color: "var(--text-secondary)" }}>#</th>
                          <th className="px-3 py-2 text-left font-medium" style={{ color: "var(--text-secondary)" }}>サイト</th>
                          <th className="px-3 py-2 text-left font-medium hidden md:table-cell" style={{ color: "var(--text-secondary)" }}>URL</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.organicResults.map((r) => (
                          <tr key={r.position} className="border-t" style={{ borderColor: "var(--border)" }}>
                            <td className="px-3 py-2.5">
                              <span
                                className="inline-flex items-center justify-center w-6 h-6 rounded text-xs font-semibold"
                                style={{
                                  background: r.position <= 3 ? "var(--accent-subtle)" : "var(--surface-hover)",
                                  color: r.position <= 3 ? "var(--accent)" : "var(--text-secondary)",
                                }}
                              >
                                {r.position}
                              </span>
                            </td>
                            <td className="px-3 py-2.5">
                              <p className="font-medium text-xs leading-snug" style={{ color: "var(--text-primary)" }}>{r.title}</p>
                              <p className="text-xs mt-0.5 truncate max-w-xs" style={{ color: "var(--text-tertiary)" }}>{r.domain}</p>
                            </td>
                            <td className="px-3 py-2.5 hidden md:table-cell">
                              <a
                                href={r.link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs underline truncate block max-w-xs"
                                style={{ color: "var(--accent)" }}
                              >
                                {r.link}
                              </a>
                            </td>
                          </tr>
                        ))}
                        {data.organicResults.length === 0 && (
                          <tr><td colSpan={3} className="px-3 py-4 text-center text-xs" style={{ color: "var(--text-tertiary)" }}>検索結果がありません</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Ads */}
                {data.adResults.length > 0 && (
                  <section>
                    <h2 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                      <span className="w-5 h-5 rounded flex items-center justify-center text-xs text-white" style={{ background: "var(--warning)" }}>Ad</span>
                      リスティング広告
                    </h2>
                    <div className="rounded-lg border overflow-hidden" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
                      {data.adResults.map((a) => (
                        <div key={a.position} className="px-3 py-2.5 border-b last:border-b-0 flex items-center gap-3" style={{ borderColor: "var(--border)" }}>
                          <span className="text-xs px-1.5 py-0.5 rounded font-medium" style={{ background: "var(--warning-subtle)", color: "var(--warning)" }}>広告</span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium truncate" style={{ color: "var(--text-primary)" }}>{a.title}</p>
                            <p className="text-xs truncate" style={{ color: "var(--text-tertiary)" }}>{a.domain}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>

              {/* Sidebar - Keywords */}
              <div className="space-y-6">
                {/* Suggested Keywords */}
                {suggestions.length > 0 && (
                  <section>
                    <h2 className="text-sm font-semibold mb-3" style={{ color: "var(--text-primary)" }}>
                      サジェストキーワード
                    </h2>
                    <div className="rounded-lg border p-3 space-y-1" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
                      {suggestions.slice(0, 10).map((s) => (
                        <button
                          key={s}
                          onClick={() => handleSearch(s)}
                          className="w-full text-left px-2.5 py-1.5 rounded text-xs hover:bg-blue-50 transition-colors flex items-center gap-2"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                          </svg>
                          {s}
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Related Searches */}
                {data.relatedSearches.length > 0 && (
                  <section>
                    <h2 className="text-sm font-semibold mb-3" style={{ color: "var(--text-primary)" }}>
                      関連キーワード
                    </h2>
                    <div className="rounded-lg border p-3 space-y-1" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
                      {data.relatedSearches.slice(0, 8).map((r) => (
                        <button
                          key={r.keyword}
                          onClick={() => handleSearch(r.keyword)}
                          className="w-full text-left px-2.5 py-1.5 rounded text-xs hover:bg-blue-50 transition-colors flex items-center gap-2"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="15 10 20 15 15 20" /><path d="M4 4v7a4 4 0 0 0 4 4h12" />
                          </svg>
                          {r.keyword}
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Competition Level */}
                {data.competition && (
                  <section>
                    <h2 className="text-sm font-semibold mb-3" style={{ color: "var(--text-primary)" }}>
                      広告競合度
                    </h2>
                    <div className="rounded-lg border p-3" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
                      <CompetitionBar level={data.competition} />
                    </div>
                  </section>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Empty state */}
        {!data && !loading && !error && (
          <div className="text-center py-20">
            <div className="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ background: "var(--accent-subtle)" }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </div>
            <h2 className="text-lg font-semibold mb-2" style={{ color: "var(--text-primary)" }}>キーワードを入力して調査開始</h2>
            <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
              対策したいキーワードを入力すると、CPC・検索順位・関連ワードを一括調査します
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {["Web制作 東京", "SEO対策", "ホームページ制作", "マーケティング ツール"].map((example) => (
                <button
                  key={example}
                  onClick={() => { setKeyword(example); handleSearch(example); }}
                  className="px-3 py-1.5 rounded-full border text-xs transition-colors"
                  style={{
                    borderColor: "var(--border)",
                    color: "var(--text-secondary)",
                    background: "var(--surface)",
                  }}
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function KPICard({ label, value, sub, accent, highlight }: {
  label: string; value: string; sub: string; accent?: boolean; highlight?: boolean;
}) {
  return (
    <div
      className="rounded-lg border p-4"
      style={{
        borderColor: highlight ? "#bbf7d0" : "var(--border)",
        background: highlight ? "var(--success-subtle)" : "var(--surface)",
      }}
    >
      <p className="text-xs mb-1" style={{ color: "var(--text-tertiary)" }}>{label}</p>
      <p
        className="text-xl font-bold"
        style={{ color: accent ? "var(--accent)" : highlight ? "var(--success)" : "var(--text-primary)" }}
      >
        {value}
      </p>
      <p className="text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>{sub}</p>
    </div>
  );
}

function CompetitionBar({ level }: { level: string }) {
  const levels: Record<string, { width: string; color: string; label: string }> = {
    LOW: { width: "33%", color: "var(--success)", label: "低" },
    MEDIUM: { width: "66%", color: "var(--warning)", label: "中" },
    HIGH: { width: "100%", color: "var(--error)", label: "高" },
  };
  const config = levels[level] || levels.MEDIUM;

  return (
    <div>
      <div className="flex justify-between items-center mb-2">
        <span className="text-xs" style={{ color: "var(--text-secondary)" }}>競合度</span>
        <span className="text-xs font-medium" style={{ color: config.color }}>{config.label}</span>
      </div>
      <div className="h-2 rounded-full" style={{ background: "var(--surface-hover)" }}>
        <div className="h-2 rounded-full transition-all" style={{ width: config.width, background: config.color }} />
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="rounded-lg border p-4" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
            <div className="skeleton h-3 w-20 mb-2" />
            <div className="skeleton h-7 w-24 mb-1" />
            <div className="skeleton h-3 w-16" />
          </div>
        ))}
      </div>
      <div className="rounded-lg border p-4" style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex gap-3 py-3">
            <div className="skeleton h-6 w-6 rounded" />
            <div className="flex-1">
              <div className="skeleton h-4 w-3/4 mb-2" />
              <div className="skeleton h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
