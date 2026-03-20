export interface OrganicResult {
  position: number;
  title: string;
  link: string;
  domain: string;
  snippet: string;
}

export interface AdResult {
  position: number;
  title: string;
  link: string;
  domain: string;
}

export interface RelatedKeyword {
  keyword: string;
}

export interface SearchData {
  keyword: string;
  searchVolume: string | null;
  cpc: string | null;
  competition: string | null;
  adsCount: number;
  organicResults: OrganicResult[];
  adResults: AdResult[];
  relatedSearches: RelatedKeyword[];
  suggestedKeywords: string[];
  hasAiOverview: boolean;
  organicTrafficValue: string | null;
}
