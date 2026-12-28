import {
  cleanText,
  fetchDetailBody,
  fetchHtml,
  formatJobDetailsWithContacts,
  inferDistrict,
  inferField,
  inferLevel,
  isLikelyListingUrl,
  mapWithConcurrency,
  parseDateLoose,
  resolveUrl,
  ScrapedJob,
  SiteScraper,
} from "./utils";

const BASE_URL = "https://www.myjobo.com/";

export const scrapeMyJobo: SiteScraper = async () => {
  const $ = await fetchHtml(BASE_URL);
  const jobs: ScrapedJob[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  $("article, .job-card, .job-item, a[href*='/job'], a[href*='/vacanc']").each(
    (_, el) => {
      const linkEl = $(el).is("a") ? $(el) : $(el).find("a").first();
      const title = cleanText(
        $(el).find("h2, h3, .title").first().text() || linkEl.text()
      );
      const sourceUrl = resolveUrl(BASE_URL, linkEl.attr("href"));
      if (
        !title ||
        title.length < 4 ||
        !isLikelyListingUrl(sourceUrl) ||
        seen.has(sourceUrl)
      ) {
        return;
      }
      seen.add(sourceUrl);

      const snippet = cleanText($(el).text()) || title;
      const combined = `${title} ${snippet}`;

      jobs.push({
        title,
        company: "Employer on MyJobo",
        description: snippet.length >= 20 ? snippet : `${title} — Listed on MyJobo Malawi.`,
        level: inferLevel(combined),
        field: inferField(combined),
        district: inferDistrict(combined),
        deadline: parseDateLoose(snippet),
        applyUrl: sourceUrl,
        sourceUrl,
      });
    }
  );

  const sliced = jobs.slice(0, 25);
  await mapWithConcurrency(sliced, 6, async (job) => {
    const detail = await fetchDetailBody(job.sourceUrl, [
      ".job-description",
      ".entry-content",
      "main",
      "article",
    ]);
    if (detail) {
      const formatted = formatJobDetailsWithContacts(detail);
      job.description = formatted.description;
      job.requirements = formatted.requirements;
      job.level = job.level ?? inferLevel(detail);
      job.field = job.field ?? inferField(detail);
      job.district = job.district ?? inferDistrict(detail);
      job.deadline = job.deadline ?? parseDateLoose(detail);
    }
  });

  return { jobs: sliced, skipped };
};
