import * as cheerio from "cheerio";
import {
  cleanText,
  extractClosingDeadline,
  extractOrganisationFromText,
  fetchDetailBody,
  fetchHtml,
  fetchWithTimeout,
  formatJobDetailsWithContacts,
  htmlToStructuredText,
  inferDistrict,
  inferField,
  inferLevel,
  isLikelyListingUrl,
  mapWithConcurrency,
  parseDateLoose,
  resolveUrl,
  ScrapedJob,
  SiteScraper,
  stripRssNoise,
} from "./utils";

const BASE_URL = "https://jobsearchmalawi.com";

async function enrichJobSearchJobs(jobs: ScrapedJob[]) {
  await mapWithConcurrency(jobs, 4, async (job) => {
    try {
      const $ = await fetchHtml(job.sourceUrl, 20000);
      const companyFromDom = cleanText(
        $(".company strong, .company_name, .job-company").first().text()
      );
      const bodyEl = $(
        ".job_description, .single_job_listing, .nv-content-wrap, .entry-content, article, main"
      ).first();
      const detail = bodyEl.length
        ? htmlToStructuredText(bodyEl.html())
        : null;
      const cleanSource = stripRssNoise(
        detail && detail.length >= 80 ? detail : job.description
      );
      const formatted = formatJobDetailsWithContacts(cleanSource);
      job.description = formatted.description;
      job.requirements = formatted.requirements ?? job.requirements;
      if (job.company === "Employer on Job Search Malawi") {
        job.company =
          (companyFromDom.length >= 3 ? companyFromDom : null) ??
          extractOrganisationFromText(cleanSource) ??
          job.company;
      }
      job.level = job.level ?? inferLevel(cleanSource);
      job.field = job.field ?? inferField(cleanSource);
      job.district = job.district ?? inferDistrict(cleanSource);
      job.deadline =
        extractClosingDeadline(cleanSource) ??
        job.deadline ??
        parseDateLoose(cleanSource);
    } catch {
      // Keep existing summary if detail page fails
    }
  });
}

export const scrapeJobSearchMalawi: SiteScraper = async () => {
  const jobs: ScrapedJob[] = [];
  let skipped = 0;

  // Prefer WordPress REST API first
  try {
    const apiRes = await fetchWithTimeout(
      `${BASE_URL}/wp-json/wp/v2/job_listing?per_page=25&_embed`
    );
    if (apiRes.ok) {
      const posts = (await apiRes.json()) as Array<{
        link?: string;
        date?: string;
        title?: { rendered?: string };
        content?: { rendered?: string };
        excerpt?: { rendered?: string };
        meta?: Record<string, unknown>;
      }>;

      for (const post of posts) {
        const title = cleanText(cheerio.load(post.title?.rendered ?? "").text());
        const rawHtml = post.content?.rendered || post.excerpt?.rendered || "";
        const structured = stripRssNoise(htmlToStructuredText(rawHtml));
        const sourceUrl = resolveUrl(BASE_URL, post.link);

        if (!title || !isLikelyListingUrl(sourceUrl) || structured.length < 20) {
          skipped += 1;
          continue;
        }

        const { description, requirements } =
          formatJobDetailsWithContacts(structured);
        const company =
          cleanText(String(post.meta?._company_name ?? "")) ||
          extractOrganisationFromText(structured) ||
          "Employer on Job Search Malawi";
        const location = cleanText(String(post.meta?._job_location ?? ""));
        const combined = `${title} ${structured} ${location}`;

        jobs.push({
          title,
          company,
          description,
          requirements,
          level: inferLevel(combined),
          field: inferField(combined),
          district: inferDistrict(combined),
          deadline:
            parseDateLoose(String(post.meta?._job_expires ?? "")) ??
            parseDateLoose(structured),
          applyUrl: sourceUrl,
          sourceUrl,
          postedAt: parseDateLoose(post.date),
        });
      }

      if (jobs.length > 0) {
        // Enrich any listing that is short or ends with an ellipsis from its full detail page
        const needsDetail = jobs.filter(
          (j) => j.description.length < 1500 || /…|\[\.\.\.\]/.test(j.description)
        );
        if (needsDetail.length > 0) await enrichJobSearchJobs(needsDetail);
        return { jobs, skipped };
      }
    }
  } catch {
    // Fall back to RSS feed
  }

  // RSS fallback (prefer content:encoded, then always enrich from detail page)
  try {
    const rssRes = await fetchWithTimeout(`${BASE_URL}/feed/?post_type=job_listing`);
    if (rssRes.ok) {
      const xml = await rssRes.text();
      const $ = cheerio.load(xml, { xmlMode: true });
      $("item").each((_, el) => {
        const title = cleanText($(el).find("title").first().text());
        const sourceUrl = resolveUrl(BASE_URL, $(el).find("link").first().text());
        const encodedHtml =
          $(el).find("content\\:encoded").first().text() ||
          $(el).find("description").first().text();
        const structured = stripRssNoise(htmlToStructuredText(encodedHtml));
        const pubDate = cleanText($(el).find("pubDate").first().text());

        if (!title || !isLikelyListingUrl(sourceUrl) || structured.length < 20) {
          skipped += 1;
          return;
        }

        const formatted = formatJobDetailsWithContacts(structured);
        const combined = `${title} ${structured}`;
        jobs.push({
          title,
          company:
            extractOrganisationFromText(structured) ??
            "Employer on Job Search Malawi",
          description: formatted.description,
          requirements: formatted.requirements,
          level: inferLevel(combined),
          field: inferField(combined),
          district: inferDistrict(combined),
          deadline: parseDateLoose(structured),
          applyUrl: sourceUrl,
          sourceUrl,
          postedAt: parseDateLoose(pubDate),
        });
      });

      const sliced = jobs.slice(0, 25);
      await enrichJobSearchJobs(sliced);
      return { jobs: sliced, skipped };
    }
  } catch {
    // Fall back to HTML
  }

  const $ = await fetchHtml(`${BASE_URL}/?post_type=job_listing`);
  $("article, .job_listing").each((_, el) => {
    const linkEl = $(el).find("a").first();
    const title = cleanText(linkEl.text() || $(el).find("h2, h3").first().text());
    const sourceUrl = resolveUrl(BASE_URL, linkEl.attr("href"));
    const description = cleanText($(el).text());
    if (!title || !isLikelyListingUrl(sourceUrl) || description.length < 20) {
      skipped += 1;
      return;
    }
    const combined = `${title} ${description}`;
    jobs.push({
      title,
      company:
        extractOrganisationFromText(description) ?? "Employer on Job Search Malawi",
      description,
      level: inferLevel(combined),
      field: inferField(combined),
      district: inferDistrict(combined),
      deadline: parseDateLoose(description),
      applyUrl: sourceUrl,
      sourceUrl,
    });
  });

  const sliced = jobs.slice(0, 25);
  await enrichJobSearchJobs(sliced);
  return { jobs: sliced, skipped };
};
