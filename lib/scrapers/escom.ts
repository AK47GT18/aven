import {
  cleanText,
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

const BASE_URL = "https://www.escom.mw/vacancies/";

export const scrapeEscomVacancies: SiteScraper = async () => {
  const $ = await fetchHtml(BASE_URL);
  const jobs: ScrapedJob[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  $("article, .vacancy, .entry-content a[href$='.pdf'], table tbody tr").each(
    (_, el) => {
      const linkEl = $(el).is("a") ? $(el) : $(el).find("a").first();
      const title = cleanText(
        $(el).find("h2, h3, td:first-child").first().text() || linkEl.text()
      );
      const sourceUrl = resolveUrl(BASE_URL, linkEl.attr("href"));
      if (!title || title.length < 4 || !isLikelyListingUrl(sourceUrl) || seen.has(sourceUrl)) {
        return;
      }
      seen.add(sourceUrl);

      const text = cleanText($(el).text()) || title;
      if (text.length < 10) {
        skipped += 1;
        return;
      }

      const combined = `${title} ${text}`;
      jobs.push({
        title,
        company: "ESCOM Malawi",
        description: `${text} (Check attached vacancy advert on ESCOM website.)`,
        level: inferLevel(combined),
        field: inferField(combined),
        district: "Blantyre",
        deadline: parseDateLoose(text),
        applyUrl: sourceUrl,
        sourceUrl,
      });
    }
  );

  const sliced = jobs.slice(0, 30);
  await Promise.all(
    sliced.map(async (job) => {
      if (job.sourceUrl.toLowerCase().endsWith(".pdf")) return;
      const detail = await fetchDetailBody(job.sourceUrl, [
        ".entry-content",
        "article",
        "main",
      ]);
      if (detail) {
        const formatted = formatJobDetailsWithContacts(detail);
        job.description = formatted.description;
        job.requirements = formatted.requirements;
        job.level = job.level ?? inferLevel(detail);
        job.field = job.field ?? inferField(detail);
        job.district = inferDistrict(detail) ?? job.district;
        job.deadline = job.deadline ?? parseDateLoose(detail);
      }
    })
  );

  return { jobs: sliced, skipped };
};
