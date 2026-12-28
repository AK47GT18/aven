import {
  cleanText,
  fetchHtml,
  inferLevel,
  isLikelyListingUrl,
  parseDateLoose,
  resolveUrl,
  ScrapedScholarship,
  SiteScraper,
} from "./utils";

const BASE_URL = "https://education.gov.mw/opportunities/scholarship?status=all";

export const scrapeMinistryOfEducationScholarships: SiteScraper = async () => {
  const $ = await fetchHtml(BASE_URL);
  const scholarships: ScrapedScholarship[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  $("a:contains('Download Attachment'), article, .scholarship-item").each(
    (_, el) => {
      const linkEl = $(el).is("a") ? $(el) : $(el).find("a").first();
      const sourceUrl = resolveUrl(BASE_URL, linkEl.attr("href"));
      if (!isLikelyListingUrl(sourceUrl) || seen.has(sourceUrl)) {
        return;
      }

      const container = $(el).is("a")
        ? $(el).closest("div").parent()
        : $(el);
      const containerText = cleanText(container.text());
      const heading = cleanText(
        container.find("h2, h3, h4, strong").first().text()
      );
      const title =
        heading && heading.length >= 6
          ? heading
          : containerText.split("Deadline:")[0]?.trim().slice(0, 180) || "";

      if (!title || title.length < 6 || containerText.length < 15) {
        skipped += 1;
        return;
      }
      seen.add(sourceUrl);

      const isClosed = /\bclosed\b/i.test(containerText);
      const inferred = inferLevel(`${title} ${containerText}`);

      scholarships.push({
        title,
        levels: inferred ? [inferred] : ["Bachelors", "Masters"],
        provider: "Ministry of Education (Malawi)",
        country: null,
        summary: containerText.slice(0, 500) || null,
        deadline: parseDateLoose(containerText),
        statusNote: isClosed ? "closed" : "open",
        officialLink: sourceUrl,
        sourceUrl,
      });
    }
  );

  return { scholarships: scholarships.slice(0, 30), skipped };
};
