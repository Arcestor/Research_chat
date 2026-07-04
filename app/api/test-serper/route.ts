import { NextResponse, type NextRequest } from "next/server";
import { resolveCompanyWebsite, serperSearch, SerperError } from "@/lib/serper";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("query");
  const company = searchParams.get("company");

  if (!query && !company) {
    return NextResponse.json(
      { error: "Provide a query or company search parameter" },
      { status: 400 }
    );
  }

  try {
    const [results, website] = await Promise.all([
      query ? serperSearch(query) : Promise.resolve(null),
      company ? resolveCompanyWebsite(company) : Promise.resolve(null)
    ]);

    return NextResponse.json({ query, company, results, website });
  } catch (error) {
    if (error instanceof SerperError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status === 429 ? 429 : 502 }
      );
    }

    return NextResponse.json({ error: "Unexpected Serper test failure" }, { status: 500 });
  }
}
