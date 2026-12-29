import {
  cleanText,
  extractScholarshipDetails,
  fetchDetailBody,
  fetchHtml,
  formatJobDetailsWithContacts,
  inferDistrict,
  inferField,
  inferLevel,
  isLikelyListingUrl,
  isNonJobDocumentTitle,
  isScholarshipListingTitle,
  mapWithConcurrency,
  parseDateLoose,
  resolveUrl,
  ScrapedJob,
  ScrapedScholarship,
  SiteScraper,
} from "./utils";

const BASE_URL = "https://www.mvungi.com/";

export const scrapeMvungi: SiteScraper = async () => {
  const $ = await fetchHtml(BASE_URL);
  const jobs: ScrapedJob[] = [];
  const scholarships: ScrapedScholarship[] = [];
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

    // Route scholarship posts to scholarships instead of jobs
    if (
      /\/scholarship/i.test(sourceUrl) ||
      isScholarshipListingTitle(title)
    ) {
      const inferredLvl = inferLevel(combined);
      scholarships.push({
        title,
        levels: inferredLvl ? [inferredLvl] : ["Bachelors"],
        provider: company === "Employer on Mvungi" ? "Mvungi" : company,
        country: "International / Malawi",
        summary: snippet.slice(0, 800),
        deadline: parseDateLoose(snippet),
        officialLink: sourceUrl,
        sourceUrl,
      });
      return;
    }

    if (isNonJobDocumentTitle(title, sourceUrl)) {
      skipped += 1;
      return;
    }

    // Only keep actual Mvungi job URLs (skip blogs, hubs, tenders, info pages)
    if (!/\/(?:job|jobs|vacanc)/i.test(sourceUrl)) {
      skipped += 1;
      return;
    }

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

  const slicedJobs = jobs.slice(0, 25);
  await mapWithConcurrency(slicedJobs, 6, async (job) => {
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

  const slicedScholarships = scholarships.slice(0, 20);
  await mapWithConcurrency(slicedScholarships, 4, async (s) => {
    const detail = await fetchDetailBody(s.sourceUrl, [
      ".entry-content",
      "article",
      "main",
    ]);
    if (detail) {
      const parsed = extractScholarshipDetails(detail);
      s.summary = parsed.summary ?? s.summary;
      s.eligibility = parsed.eligibility;
      s.funding = parsed.funding;
      s.documents = parsed.documents;
      s.howToApply = parsed.howToApply;
      s.country = parsed.country ?? s.country;
      s.provider = parsed.provider ?? s.provider;
      s.deadline = s.deadline ?? parseDateLoose(detail);
    }
  });

  return { jobs: slicedJobs, scholarships: slicedScholarships, skipped };
};
