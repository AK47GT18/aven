import {
  cleanText,
  fetchHtml,
  inferDistrict,
  inferField,
  inferLevel,
  isLikelyListingUrl,
  isNonJobDocumentTitle,
  isScholarshipListingTitle,
  parseDateLoose,
  resolveUrl,
  ScrapedJob,
  SiteScraper,
} from "./utils";

const BASE_URL = "https://www.labour.gov.mw/";

export const scrapeMinistryOfLabour: SiteScraper = async () => {
  const $ = await fetchHtml(BASE_URL);
  const jobs: ScrapedJob[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  $("article, .vacancy, a[href*='vacanc'], a[href*='opportunit'], a[href$='.pdf']").each(
    (_, el) => {
      const linkEl = $(el).is("a") ? $(el) : $(el).find("a").first();
      const title = cleanText(
        $(el).find("h2, h3, h4").first().text() || linkEl.text()
      );
      const sourceUrl = resolveUrl(BASE_URL, linkEl.attr("href"));
      if (
        !title ||
        title.length < 5 ||
        !isLikelyListingUrl(sourceUrl) ||
        isNonJobDocumentTitle(title, sourceUrl) ||
        isScholarshipListingTitle(title) ||
        seen.has(sourceUrl)
      ) {
        skipped += 1;
        return;
      }
      seen.add(sourceUrl);

      const snippet = cleanText($(el).text()) || title;
      const combined = `${title} ${snippet}`;

      // Only accept actual vacancy/recruitment notices from Ministry of Labour
      if (
        !/\b(?:vacanc|job|position|recruit|career|intern|officer|driver|clerk|assistant|inspector|manager|specialist|engineer)\b/i.test(
          `${title} ${sourceUrl}`
        )
      ) {
        skipped += 1;
        return;
      }

      jobs.push({
        title,
        company: "Ministry of Labour (Malawi)",
        description: `${snippet} (Official Ministry of Labour notice.)`,
        level: inferLevel(combined),
        field: inferField(combined),
        district: inferDistrict(combined) ?? "Lilongwe",
        deadline: parseDateLoose(snippet),
        applyUrl: sourceUrl,
        sourceUrl,
      });
    }
  );

  return { jobs: jobs.slice(0, 20), skipped };
};
