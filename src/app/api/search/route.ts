import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const keyword = request.nextUrl.searchParams.get("q");
  if (!keyword) {
    return NextResponse.json({ error: "キーワードを指定してください" }, { status: 400 });
  }

  const apiKey = process.env.SERPAPI_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "SERPAPI_KEY が設定されていません。.env.local に設定してください。" },
      { status: 500 }
    );
  }

  try {
    const params = new URLSearchParams({
      q: keyword,
      engine: "google",
      gl: "jp",
      hl: "ja",
      google_domain: "google.co.jp",
      num: "10",
      api_key: apiKey,
    });

    const response = await fetch(`https://serpapi.com/search.json?${params.toString()}`);
    if (!response.ok) {
      const errorText = await response.text();
      return NextResponse.json(
        { error: `SerpAPI error: ${response.status} - ${errorText}` },
        { status: response.status }
      );
    }

    const data = await response.json();

    // Organic results
    const organicResults = (data.organic_results || []).slice(0, 10).map(
      (r: Record<string, unknown>, i: number) => ({
        position: i + 1,
        title: r.title || "",
        link: r.link || "",
        domain: r.displayed_link || new URL(r.link as string).hostname,
        snippet: r.snippet || "",
      })
    );

    // Ads
    const ads = [
      ...(data.ads || []),
      ...(data.shopping_results || []),
    ];
    const adResults = ads.slice(0, 5).map(
      (a: Record<string, unknown>, i: number) => ({
        position: i + 1,
        title: a.title || "",
        link: a.link || "",
        domain: a.displayed_link || "",
      })
    );

    // Related searches
    const relatedSearches = (data.related_searches || []).map(
      (r: Record<string, string>) => ({ keyword: r.query || "" })
    );

    // Search information - keyword stats
    const searchInfo = data.search_information || {};
    const keywordInfo = data.search_metadata || {};

    // Detect AI Overview
    const hasAiOverview = !!(data.ai_overview || data.answer_box?.type === "ai_overview");

    // CPC and search volume from ads_keyword_info if available
    const adsKeywordInfo = data.ads_keyword_info;

    const cpc = adsKeywordInfo?.cpc
      ? `¥${Math.round(Number(adsKeywordInfo.cpc) * 150)}`
      : null;
    const searchVolume = adsKeywordInfo?.search_volume
      ? String(adsKeywordInfo.search_volume)
      : searchInfo.total_results
        ? String(searchInfo.total_results)
        : null;
    const competition = adsKeywordInfo?.competition || null;

    // Organic traffic value estimate
    let organicTrafficValue: string | null = null;
    if (adsKeywordInfo?.cpc && adsKeywordInfo?.search_volume) {
      const monthlyVolume = Number(adsKeywordInfo.search_volume);
      const cpcYen = Number(adsKeywordInfo.cpc) * 150;
      // Top position CTR ~30%, decreasing
      const estimatedClicks = monthlyVolume * 0.3;
      const value = Math.round(estimatedClicks * cpcYen);
      organicTrafficValue = `¥${value.toLocaleString()}/月`;
    }

    return NextResponse.json({
      keyword,
      searchVolume,
      cpc,
      competition,
      adsCount: ads.length,
      organicResults,
      adResults,
      relatedSearches,
      suggestedKeywords: [],
      hasAiOverview,
      organicTrafficValue,
    });
  } catch (error) {
    console.error("Search API error:", error);
    return NextResponse.json(
      { error: "検索中にエラーが発生しました" },
      { status: 500 }
    );
  }
}
