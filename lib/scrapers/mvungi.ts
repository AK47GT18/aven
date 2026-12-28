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

const BASE_URL = "https://www.mvungi.com/";

export const scrapeMvungi: SiteScraper = async () => {
  const $ = await fetchHtml(BASE_URL);
  const jobs: ScrapedJob[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  $("article, .job-card, .job-listing, .post").each((_, el) => {
    const linkEl = $(el).find("h2 a, h3 a, a").first();
    const title = cleanText(
      linkEl.text() || $(el).find("h2, h3").first().text()
    );
    const sourceUrl = resolveUrl(BASE_URL, linkEl.attr("href"));
    if (
      !title ||
      title.length < 4 ||
      !isLikelyListingUrl(sourceUrl) ||
      seen.has(sourceUrl)
    ) {
      skipped += 1;
      return;
    }
    seen.add(sourceUrl);

    const snippet = cleanText($(el).text());
    if (snippet.length < 20) {
      skipped += 1;
      return;
    }

    const company =
      cleanText($(el).find(".company, .employer").first().text()) ||
      "Employer on Mvungi";
    const combined = `${title} ${snippet}`;

    jobs.push({
      title,
      company,
      description: snippet,
      level: inferLevel(combined),
      field: inferField(combined),
      district: inferDistrict(combined),
      deadline: parseDateLoose(snippet),
      applyUrl: sourceUrl,
      sourceUrl,
    });
  });

  const sliced = jobs.slice(0, 25);
  await mapWithConcurrency(sliced, 6, async (job) => {
    const detail = await fetchDetailBody(job.sourceUrl, [
      ".entry-content",
      ".job-description",
      "article",
      "main",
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
