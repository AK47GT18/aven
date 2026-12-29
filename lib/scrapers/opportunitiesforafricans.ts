import {
  cleanText,
  extractScholarshipDetails,
  fetchDetailBody,
  fetchHtml,
  inferField,
  inferLevel,
  isLikelyListingUrl,
  mapWithConcurrency,
  parseDateLoose,
  resolveUrl,
  ScrapedScholarship,
  SiteScraper,
} from "./utils";

const BASE_URL = "https://www.opportunitiesforafricans.com/category/malawi/";

export const scrapeOpportunitiesForAfricans: SiteScraper = async () => {
  const $ = await fetchHtml(BASE_URL);
  const scholarships: ScrapedScholarship[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  $("article, .post").each((_, el) => {
    const linkEl = $(el).find("h2 a, h3 a, .entry-title a").first();
    const title = cleanText(linkEl.text());
    const sourceUrl = resolveUrl(BASE_URL, linkEl.attr("href"));
    if (
      !title ||
      title.length < 6 ||
      !isLikelyListingUrl(sourceUrl) ||
      seen.has(sourceUrl)
    ) {
      skipped += 1;
      return;
    }
    seen.add(sourceUrl);

    const summary = cleanText(
      $(el).find(".entry-summary, .entry-content, p").text() || $(el).text()
    );
    const combined = `${title} ${summary}`;
    const inferredLvl = inferLevel(combined);
    const inferredFld = inferField(combined);

    scholarships.push({
      title,
      levels: inferredLvl ? [inferredLvl] : ["Bachelors", "Masters"],
      fields: inferredFld ? [inferredFld] : [],
      provider: "Opportunities For Africans",
      country: null,
      summary: summary.slice(0, 500) || null,
      deadline: parseDateLoose(combined),
      officialLink: sourceUrl,
      sourceUrl,
    });
  });

  const sliced = scholarships.slice(0, 25);
  await mapWithConcurrency(sliced, 6, async (s) => {
    const detail = await fetchDetailBody(s.sourceUrl, [
      ".entry-content",
      "article",
      "main",
    ]);
    if (detail) {
      const cleanedDetail = detail
        .replace(/^\s*\d+(?:\.\d+)?[KM]?\s+(?:Application|Shares?|Views?)\s+/i, "")
        .replace(/\b(?:Share|Tweet|Pin|Email)\s+(?:Share|Tweet|Pin|Email)\b/gi, "");
      const parsed = extractScholarshipDetails(cleanedDetail);
      s.summary = parsed.summary ?? s.summary;
      s.eligibility = parsed.eligibility;
      s.funding = parsed.funding;
      s.documents = parsed.documents;
      s.howToApply = parsed.howToApply;
      s.country = parsed.country ?? s.country;
      s.provider = parsed.provider ?? s.provider;
      s.deadline = s.deadline ?? parseDateLoose(cleanedDetail);
    }
  });

  return { scholarships: sliced, skipped };
};
