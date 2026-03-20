import { NextRequest, NextResponse } from "next/server";

// ============================================================
// In-memory LRU cache for CPC data (SerpAPI calls)
// Reduces paid API usage by caching keyword → CPC mappings
// ============================================================
interface CpcCacheEntry {
  cpc: string | null;
  searchVolume: string | null;
  competition: string | null;
  organicTrafficValue: string | null;
  adsCount: number;
  adResults: { position: number; title: string; link: string; domain: string }[];
  hasAiOverview: boolean;
  timestamp: number;
}

const cpcCache = new Map<string, CpcCacheEntry>();
const CPC_CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours
const CPC_CACHE_MAX = 500;

function getCpcCache(keyword: string): CpcCacheEntry | null {
  const entry = cpcCache.get(keyword);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CPC_CACHE_TTL) {
    cpcCache.delete(keyword);
    return null;
  }
  return entry;
}

function setCpcCache(keyword: string, entry: Omit<CpcCacheEntry, "timestamp">) {
  // LRU eviction
  if (cpcCache.size >= CPC_CACHE_MAX) {
    const oldestKey = cpcCache.keys().next().value;
    if (oldestKey) cpcCache.delete(oldestKey);
  }
  cpcCache.set(keyword, { ...entry, timestamp: Date.now() });
}

// ============================================================
// In-memory cache for Google Custom Search results
// ============================================================
interface SearchCacheEntry {
  organicResults: { position: number; title: string; link: string; domain: string; snippet: string }[];
  relatedSearches: { keyword: string }[];
  totalResults: string | null;
  timestamp: number;
}

const searchCache = new Map<string, SearchCacheEntry>();
const SEARCH_CACHE_TTL = 6 * 60 * 60 * 1000; // 6 hours
const SEARCH_CACHE_MAX = 500;

function getSearchCache(keyword: string): SearchCacheEntry | null {
  const entry = searchCache.get(keyword);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > SEARCH_CACHE_TTL) {
    searchCache.delete(keyword);
    return null;
  }
  return entry;
}

function setSearchCache(keyword: string, entry: Omit<SearchCacheEntry, "timestamp">) {
  if (searchCache.size >= SEARCH_CACHE_MAX) {
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey) searchCache.delete(oldestKey);
  }
  searchCache.set(keyword, { ...entry, timestamp: Date.now() });
}

// ============================================================
// Google Custom Search API (free: 100 queries/day)
// ============================================================
async function fetchGoogleCustomSearch(keyword: string): Promise<Omit<SearchCacheEntry, "timestamp"> | null> {
  const cached = getSearchCache(keyword);
  if (cached) return cached;

  const apiKey = process.env.GOOGLE_API_KEY;
  const cx = process.env.GOOGLE_CSE_ID;

  if (!apiKey || !cx) return null;

  const params = new URLSearchParams({
    q: keyword,
    key: apiKey,
    cx,
    gl: "jp",
    hl: "ja",
    num: "10",
  });

  const response = await fetch(`https://www.googleapis.com/customsearch/v1?${params.toString()}`);
  if (!response.ok) return null;

  const data = await response.json();

  const organicResults = (data.items || []).map(
    (item: Record<string, unknown>, i: number) => ({
      position: i + 1,
      title: (item.title as string) || "",
      link: (item.link as string) || "",
      domain: (item.displayLink as string) || "",
      snippet: (item.snippet as string) || "",
    })
  );

  const totalResults = data.searchInformation?.totalResults || null;

  const result = { organicResults, relatedSearches: [], totalResults };
  setSearchCache(keyword, result);
  return result;
}

// ============================================================
// SerpAPI (free: 100 queries/month) - for CPC & ad data
// ============================================================
async function fetchSerpApiData(keyword: string): Promise<Omit<CpcCacheEntry, "timestamp"> | null> {
  const cached = getCpcCache(keyword);
  if (cached) return cached;

  const apiKey = process.env.SERPAPI_KEY;
  if (!apiKey) return null;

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
  if (!response.ok) return null;

  const data = await response.json();

  // Ads
  const ads = [...(data.ads || []), ...(data.shopping_results || [])];
  const adResults = ads.slice(0, 5).map(
    (a: Record<string, unknown>, i: number) => ({
      position: i + 1,
      title: (a.title as string) || "",
      link: (a.link as string) || "",
      domain: (a.displayed_link as string) || "",
    })
  );

  // AI Overview detection
  const hasAiOverview = !!(data.ai_overview || data.answer_box?.type === "ai_overview");

  // CPC data
  const adsKeywordInfo = data.ads_keyword_info;
  const cpc = adsKeywordInfo?.cpc
    ? `¥${Math.round(Number(adsKeywordInfo.cpc) * 150)}`
    : null;
  const searchVolume = adsKeywordInfo?.search_volume
    ? String(adsKeywordInfo.search_volume)
    : null;
  const competition = adsKeywordInfo?.competition || null;

  // Organic traffic value
  let organicTrafficValue: string | null = null;
  if (adsKeywordInfo?.cpc && adsKeywordInfo?.search_volume) {
    const monthlyVolume = Number(adsKeywordInfo.search_volume);
    const cpcYen = Number(adsKeywordInfo.cpc) * 150;
    const estimatedClicks = monthlyVolume * 0.3;
    const value = Math.round(estimatedClicks * cpcYen);
    organicTrafficValue = `¥${value.toLocaleString()}/月`;
  }

  const result = { cpc, searchVolume, competition, organicTrafficValue, adsCount: ads.length, adResults, hasAiOverview };
  setCpcCache(keyword, result);
  return result;
}

// ============================================================
// SerpAPI full search (fallback when Google CSE is not configured)
// ============================================================
async function fetchSerpApiFull(keyword: string) {
  const apiKey = process.env.SERPAPI_KEY;
  if (!apiKey) return null;

  // Check CPC cache first
  const cachedCpc = getCpcCache(keyword);
  const cachedSearch = getSearchCache(keyword);
  if (cachedCpc && cachedSearch) {
    return { ...cachedSearch, ...cachedCpc };
  }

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
  if (!response.ok) return null;

  const data = await response.json();

  const organicResults = (data.organic_results || []).slice(0, 10).map(
    (r: Record<string, unknown>, i: number) => ({
      position: i + 1,
      title: (r.title as string) || "",
      link: (r.link as string) || "",
      domain: (r.displayed_link as string) || new URL(r.link as string).hostname,
      snippet: (r.snippet as string) || "",
    })
  );

  const relatedSearches = (data.related_searches || []).map(
    (r: Record<string, string>) => ({ keyword: r.query || "" })
  );

  const ads = [...(data.ads || []), ...(data.shopping_results || [])];
  const adResults = ads.slice(0, 5).map(
    (a: Record<string, unknown>, i: number) => ({
      position: i + 1,
      title: (a.title as string) || "",
      link: (a.link as string) || "",
      domain: (a.displayed_link as string) || "",
    })
  );

  const hasAiOverview = !!(data.ai_overview || data.answer_box?.type === "ai_overview");
  const adsKeywordInfo = data.ads_keyword_info;
  const searchInfo = data.search_information || {};

  const cpc = adsKeywordInfo?.cpc
    ? `¥${Math.round(Number(adsKeywordInfo.cpc) * 150)}`
    : null;
  const searchVolume = adsKeywordInfo?.search_volume
    ? String(adsKeywordInfo.search_volume)
    : null;
  const competition = adsKeywordInfo?.competition || null;

  let organicTrafficValue: string | null = null;
  if (adsKeywordInfo?.cpc && adsKeywordInfo?.search_volume) {
    const monthlyVolume = Number(adsKeywordInfo.search_volume);
    const cpcYen = Number(adsKeywordInfo.cpc) * 150;
    const estimatedClicks = monthlyVolume * 0.3;
    const value = Math.round(estimatedClicks * cpcYen);
    organicTrafficValue = `¥${value.toLocaleString()}/月`;
  }

  const totalResults = searchInfo.total_results || null;

  // Cache both parts
  setSearchCache(keyword, { organicResults, relatedSearches, totalResults });
  setCpcCache(keyword, { cpc, searchVolume, competition, organicTrafficValue, adsCount: ads.length, adResults, hasAiOverview });

  return {
    organicResults,
    relatedSearches,
    totalResults,
    cpc,
    searchVolume,
    competition,
    organicTrafficValue,
    adsCount: ads.length,
    adResults,
    hasAiOverview,
  };
}

// ============================================================
// Main handler
// ============================================================
export async function GET(request: NextRequest) {
  const keyword = request.nextUrl.searchParams.get("q");
  if (!keyword) {
    return NextResponse.json({ error: "キーワードを指定してください" }, { status: 400 });
  }

  const hasGoogleCse = !!(process.env.GOOGLE_API_KEY && process.env.GOOGLE_CSE_ID);
  const hasSerpApi = !!process.env.SERPAPI_KEY;

  if (!hasGoogleCse && !hasSerpApi) {
    return NextResponse.json(
      { error: "API キーが設定されていません。.env.local を確認してください。詳細は .env.local.example を参照。" },
      { status: 500 }
    );
  }

  try {
    // Strategy: Use Google CSE for organic results (free) + SerpAPI for CPC data (cached)
    if (hasGoogleCse) {
      const [searchData, cpcData] = await Promise.all([
        fetchGoogleCustomSearch(keyword),
        hasSerpApi ? fetchSerpApiData(keyword) : Promise.resolve(null),
      ]);

      return NextResponse.json({
        keyword,
        searchVolume: cpcData?.searchVolume || null,
        cpc: cpcData?.cpc || null,
        competition: cpcData?.competition || null,
        adsCount: cpcData?.adsCount || 0,
        organicResults: searchData?.organicResults || [],
        adResults: cpcData?.adResults || [],
        relatedSearches: searchData?.relatedSearches || [],
        suggestedKeywords: [],
        hasAiOverview: cpcData?.hasAiOverview || false,
        organicTrafficValue: cpcData?.organicTrafficValue || null,
      });
    }

    // Fallback: SerpAPI only (uses 1 call for everything)
    const fullData = await fetchSerpApiFull(keyword);
    if (!fullData) {
      return NextResponse.json({ error: "データの取得に失敗しました" }, { status: 500 });
    }

    return NextResponse.json({
      keyword,
      searchVolume: fullData.searchVolume,
      cpc: fullData.cpc,
      competition: fullData.competition,
      adsCount: fullData.adsCount,
      organicResults: fullData.organicResults,
      adResults: fullData.adResults,
      relatedSearches: fullData.relatedSearches,
      suggestedKeywords: [],
      hasAiOverview: fullData.hasAiOverview,
      organicTrafficValue: fullData.organicTrafficValue,
    });
  } catch (error) {
    console.error("Search API error:", error);
    return NextResponse.json(
      { error: "検索中にエラーが発生しました" },
      { status: 500 }
    );
  }
}
