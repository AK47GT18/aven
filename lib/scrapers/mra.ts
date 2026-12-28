import {
  cleanText,
  extractClosingDeadline,
  fetchDetailBody,
  fetchHtml,
  formatJobDetailsWithContacts,
  inferDistrict,
  inferField,
  inferLevel,
  isLikelyListingUrl,
  parseDateLoose,
  resolveUrl,
  ScrapedJob,
  SiteScraper,
} from "./utils";

const SEARCH_URL = "https://careers.mra.mw/search/";

export const scrapeMraCareers: SiteScraper = async () => {
  const $ = await fetchHtml(SEARCH_URL);
  const jobs: ScrapedJob[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  $("a[href*='/job/'], table tbody tr").each((_, el) => {
    const linkEl = $(el).is("a") ? $(el) : $(el).find("a[href*='/job/']").first();
    const title = cleanText(linkEl.text());
    const sourceUrl = resolveUrl(SEARCH_URL, linkEl.attr("href"));
    if (
      !title ||
      title.length < 4 ||
      !isLikelyListingUrl(sourceUrl) ||
      seen.has(sourceUrl)
    ) {
      return;
    }
    seen.add(sourceUrl);

    const rowText = cleanText($(el).closest("tr").text() || $(el).text());
    const combined = `${title} ${rowText}`;

    jobs.push({
      title,
      company: "Malawi Revenue Authority (MRA)",
      description: `${title} — Official vacancy on MRA Careers portal. ${rowText}`,
      level: inferLevel(combined),
      field: inferField(combined),
      district: inferDistrict(combined) ?? "Blantyre",
      deadline: null,
      postedAt: parseDateLoose(rowText),
      applyUrl: sourceUrl,
      sourceUrl,
    });
  });

  const sliced = jobs.slice(0, 30);
  await Promise.all(
    sliced.map(async (job) => {
      const detail = await fetchDetailBody(job.sourceUrl, [
        ".job",
        ".jobdescription",
        "#job-description",
        "main",
      ]);
      if (detail) {
        const formatted = formatJobDetailsWithContacts(detail);
        job.description = formatted.description;
        job.requirements = formatted.requirements;
        job.level = job.level ?? inferLevel(detail);
        job.field = job.field ?? inferField(detail);
        job.deadline = extractClosingDeadline(detail) ?? job.deadline;
      }
    })
  );

  return { jobs: sliced, skipped };
};
