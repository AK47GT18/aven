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
  isScholarshipListingTitle,
  mapWithConcurrency,
  parseDateLoose,
  resolveUrl,
  ScrapedJob,
  ScrapedScholarship,
  SiteScraper,
} from "./utils";
import { isStaleHistoricalPosting } from "../jobs-maintenance";

const BASE_URL = "https://ntchito.com/";

export const scrapeNtchito: SiteScraper = async () => {
  const $ = await fetchHtml(BASE_URL);
  const jobs: ScrapedJob[] = [];
  const scholarships: ScrapedScholarship[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  $("article, .post, .job_listing, .entry").each((_, el) => {
    const linkEl = $(el).find("h2 a, h3 a, .entry-title a, a").first();
    const title = cleanText(linkEl.text() || $(el).find("h2, h3").first().text());
    const sourceUrl = resolveUrl(BASE_URL, linkEl.attr("href"));
    if (!title || title.length < 4 || !isLikelyListingUrl(sourceUrl) || seen.has(sourceUrl)) {
      skipped += 1;
      return;
    }
    seen.add(sourceUrl);

    const snippet = cleanText(
      $(el).find(".entry-summary, .excerpt, p").text() || $(el).text()
    );
    if (snippet.length < 20) {
      skipped += 1;
      return;
    }

    const postedRaw =
      $(el).find("time").attr("datetime") ||
      cleanText($(el).find(".entry-date, .posted-on, time").first().text());
    const postedAt = parseDateLoose(postedRaw) ?? parseDateLoose(snippet);
    const deadline = parseDateLoose(snippet);

    if (isStaleHistoricalPosting({ title, description: snippet, deadline, postedAt })) {
      skipped += 1;
      return;
    }

    const combined = `${title} ${snippet}`;
    if (isScholarshipListingTitle(title)) {
      const lvl = inferLevel(combined);
      const fld = inferField(combined);
      scholarships.push({
        title,
        levels: lvl ? [lvl] : ["Masters", "PhD"],
        fields: fld ? [fld] : [],
        provider: "Listed on Ntchito",
        country: null,
        summary: snippet.slice(0, 600),
        deadline,
        officialLink: sourceUrl,
        sourceUrl,
      });
      return;
    }

    jobs.push({
      title,
      company: "Listed on Ntchito",
      description: snippet,
      level: inferLevel(combined),
      field: inferField(combined),
      district: inferDistrict(combined),
      deadline,
      postedAt,
      applyUrl: sourceUrl,
      sourceUrl,
    });
  });

  const slicedJobs = jobs.slice(0, 30);
  await mapWithConcurrency(slicedJobs, 6, async (job) => {
    const detail = await fetchDetailBody(job.sourceUrl, [
      ".entry-content",
      ".job_description",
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

  const slicedScholarships = scholarships.slice(0, 15);
  await mapWithConcurrency(slicedScholarships, 6, async (s) => {
    const detail = await fetchDetailBody(s.sourceUrl, [
      ".entry-content",
      "main",
      "article",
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
