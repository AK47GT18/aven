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

const BASE_URLS = [
  "https://www.careeradmw.com/jobs",
  "https://www.careeradmw.com/jobs?page=2",
];

function extractCareerAdCompany(headerText: string, title: string): string | null {
  const withoutTitle = headerText
    .replace(title, "")
    .replace(/\b(?:Back to Jobs|Job opportunity|Featured|Pinned)\b/gi, "")
    .trim();
  const beforeMeta = withoutTitle
    .split(/\b(?:Posted|Apply by|Closes|Full time|Part time|Contract|Internship|Lilongwe|Blantyre|Mzuzu|Zomba|Malawi)\b/i)[0]
    ?.trim();
  if (beforeMeta && beforeMeta.length >= 2 && beforeMeta.length <= 90) {
    return cleanText(beforeMeta);
  }
  return null;
}

export const scrapeCareerAdMw: SiteScraper = async () => {
  const jobs: ScrapedJob[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  for (const pageUrl of BASE_URLS) {
    const $ = await fetchHtml(pageUrl).catch(() => null);
    if (!$) continue;

    $("a[href*='/jobs/']").each((_, el) => {
      const sourceUrl = resolveUrl(pageUrl, $(el).attr("href"));
      if (!isLikelyListingUrl(sourceUrl) || seen.has(sourceUrl)) return;
      if (/\/jobs\?page=/i.test(sourceUrl)) return;

      const title = cleanText(
        $(el).find("h2, h3, h4, .job-title, .title").first().text() ||
          $(el).find("p, div").first().text()
      );
      if (!title || title.length < 3 || title.length > 160) {
        skipped += 1;
        return;
      }

      const snippet = cleanText($(el).text());
      if (snippet.length < 20 || /\bAdvertised opportunity\b/i.test(snippet)) {
        skipped += 1;
        return;
      }

      seen.add(sourceUrl);

      const companyEl = cleanText($(el).find(".company, .employer").first().text());
      const company =
        companyEl ||
        extractCareerAdCompany(snippet, title) ||
        "Employer on CareerAd Malawi";

      const postedMatch = snippet.match(/\bPosted\s+([A-Za-z]+\s+\d{1,2},?\s+20\d{2}|\d+\s+(?:hr|hrs|day|days|wk|wks)\s+ago)/i);
      const closesMatch = snippet.match(/\b(?:Closes|Apply by)\s+([A-Za-z]+\s+\d{1,2}(?:,?\s+20\d{2})?)/i);

      const combined = `${title} ${snippet}`;
      jobs.push({
        title,
        company,
        description: snippet,
        level: inferLevel(combined),
        field: inferField(combined),
        district: inferDistrict(combined),
        deadline:
          (closesMatch?.[1] ? parseDateLoose(closesMatch[1]) : null) ??
          parseDateLoose(snippet),
        postedAt: postedMatch?.[1] ? parseDateLoose(postedMatch[1]) : null,
        applyUrl: sourceUrl,
        sourceUrl,
      });
    });
  }

  const sliced = jobs.slice(0, 60);
  await mapWithConcurrency(sliced, 6, async (job) => {
    try {
      const d$ = await fetchHtml(job.sourceUrl);
      const h1 = cleanText(d$("h1").first().text());
      if (h1 && h1.length >= 3) job.title = h1;

      const headerBlock = cleanText(d$("h1").first().parent().text());
      const parsedComp = extractCareerAdCompany(headerBlock, job.title);
      if (parsedComp) job.company = parsedComp;

      const detailRaw = await fetchDetailBody(job.sourceUrl, [
        ".job-description",
        ".description",
        "main",
        "article",
      ]);

      const sourceText =
        detailRaw ||
        cleanText(d$("main, article").first().text());

      if (sourceText) {
        const cleaned = sourceText
          .replace(/\bBack to Jobs\b/gi, "")
          .replace(/\bFree\s+Share\s+WhatsApp\s+Facebook\s+X\s+LinkedIn\s+Copy Link\s+Copied\b/gi, "")
          .replace(/\bNo description provided\.?/gi, "")
          .replace(/\bCategories\b[\s\S]*?(?=\bKey\s+Responsibilities|\bDuties|\bMinimum\s+Requirements|\bQualifications|\bHow\s+to\s+Apply|$)/gi, "")
          .replace(/\bSimilar\s+jobs\b[\s\S]*$/gi, "")
          .trim();

        const formatted = formatJobDetailsWithContacts(cleaned);
        job.description = formatted.description;
        job.requirements = formatted.requirements;
        job.level = inferLevel(`${job.title} ${cleaned}`) ?? job.level;
        job.field = inferField(`${job.title} ${cleaned}`) ?? job.field;
        job.district = job.district ?? inferDistrict(cleaned);
        job.deadline =
          extractClosingDeadline(cleaned) ??
          job.deadline ??
          parseDateLoose(cleaned);
      }
    } catch {
      // Keep listing card summary on detail fetch failure
    }
  });

  return { jobs: sliced, skipped };
};
