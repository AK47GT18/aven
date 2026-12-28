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
  mapWithConcurrency,
  parseDateLoose,
  resolveUrl,
  ScrapedJob,
  SiteScraper,
} from "./utils";

const BASE_URL = "https://careersmw.com/";

export const scrapeCareersMw: SiteScraper = async () => {
  const $ = await fetchHtml(BASE_URL);
  const jobs: ScrapedJob[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  $("article").each((_, el) => {
    const titleLink = $(el)
      .find(".cmw-cjm-job-summary h3 a, h2 a, h3 a")
      .first();
    const title = cleanText(
      titleLink.text() || $(el).find("h2, h3").first().text()
    );
    const sourceUrl = resolveUrl(
      BASE_URL,
      titleLink.attr("href") || $(el).find("a").first().attr("href")
    );
    if (
      !title ||
      title.length < 3 ||
      !isLikelyListingUrl(sourceUrl) ||
      seen.has(sourceUrl)
    ) {
      skipped += 1;
      return;
    }
    seen.add(sourceUrl);

    const meta = cleanText($(el).find(".cmw-cjm-meta").first().text());
    const [companyPart, locationPart] = meta.split("·").map((s) => s.trim());
    const company = companyPart || "Employer on Careers Malawi";
    const employmentType =
      cleanText($(el).find(".cmw-cjm-job-type").first().text()) || null;
    const postedAttr = $(el).find("time.cmw-cjm-posted").attr("datetime");
    const expiresText = cleanText(
      $(el).find("small").last().text()
    );
    const snippet = cleanText($(el).text());
    const combined = `${title} ${meta} ${snippet}`;

    jobs.push({
      title,
      company,
      description: `${title} at ${company}${locationPart ? ` (${locationPart})` : ""}. ${snippet}`,
      level: inferLevel(combined),
      field: inferField(combined),
      district: inferDistrict(locationPart || combined),
      employmentType,
      deadline: parseDateLoose(expiresText) ?? parseDateLoose(snippet),
      postedAt: parseDateLoose(postedAttr),
      applyUrl: sourceUrl,
      sourceUrl,
    });
  });

  const sliced = jobs.slice(0, 30);
  await mapWithConcurrency(sliced, 6, async (job) => {
    const detail = await fetchDetailBody(job.sourceUrl, [
      ".cmw-job-description",
      ".job_description",
      ".cmw-cjm-job-details",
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
      job.deadline = extractClosingDeadline(detail) ?? job.deadline;
    }
  });

  return { jobs: sliced, skipped };
};
