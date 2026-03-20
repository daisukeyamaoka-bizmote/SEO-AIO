import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const keyword = request.nextUrl.searchParams.get("q");
  if (!keyword) {
    return NextResponse.json({ error: "キーワードを指定してください" }, { status: 400 });
  }

  try {
    const params = new URLSearchParams({
      q: keyword,
      client: "firefox",
      hl: "ja",
      gl: "jp",
    });

    const response = await fetch(
      `https://suggestqueries.google.com/complete/search?${params.toString()}`
    );

    if (!response.ok) {
      return NextResponse.json({ suggestions: [] });
    }

    const data = await response.json();
    // Google Suggest returns [query, [suggestions]]
    const suggestions: string[] = (data[1] || []).filter(
      (s: string) => s.toLowerCase() !== keyword.toLowerCase()
    );

    return NextResponse.json({ suggestions });
  } catch (error) {
    console.error("Suggest API error:", error);
    return NextResponse.json({ suggestions: [] });
  }
}
