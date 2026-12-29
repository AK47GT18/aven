import {
  cleanText,
  extractClosingDeadline,
  fetchHtml,
  formatJobDetailsWithContacts,
  htmlToStructuredText,
  inferDistrict,
  inferField,
  inferLevel,
  mapWithConcurrency,
  parseDateLoose,
  resolveUrl,
  ScrapedJob,
  SiteScraper,
  splitJobDescriptionAndRequirements,
} from "./utils";

const BASE_URL = "https://maiicjobs.mcidirecthire.com/Vacancy";

export const scrapeMaiicVacancies: SiteScraper = async () => {
  const $ = await fetchHtml(BASE_URL);
  const jobs: ScrapedJob[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  $("a[href*='/Vacancy/Details/'], a[href*='/External/Vacancy/'], a[href*='Vacancy/']").each(
    (_, el) => {
      const href = resolveUrl(BASE_URL, $(el).attr("href"));
      const title = cleanText($(el).text());
      if (
        !href ||
        !title ||
        title.length < 4 ||
        /^(view|apply|all vacancies|back)$/i.test(title) ||
        seen.has(href)
      ) {
        return;
      }
      seen.add(href);

      const rowText = cleanText($(el).closest("tr, .card, li, div").text());
      jobs.push({
        title,
        company: "MAIIC",
        description: rowText || title,
        district: inferDistrict(rowText) ?? "Lilongwe",
        deadline: extractClosingDeadline(rowText) ?? parseDateLoose(rowText),
        applyUrl: href,
        sourceUrl: href,
      });
    }
  );

  const sliced = jobs.slice(0, 20);
  await mapWithConcurrency(sliced, 4, async (job) => {
    try {
      const d$ = await fetchHtml(job.sourceUrl);
      const h1 = cleanText(d$("h1, h2").first().text());
      if (h1 && h1.length >= 4 && !/maiic/i.test(h1)) job.title = h1;

      const root = d$("main, .container, article, body").first().clone();
      root.find("nav, footer, header, script, style").remove();
      const structured = htmlToStructuredText(root.html() || "");
      if (structured.length >= 60) {
        const formatted = formatJobDetailsWithContacts(structured);
        const split = splitJobDescriptionAndRequirements(
          formatted.description || structured
        );
        job.description = split.description || structured.slice(0, 4500);
        job.requirements = split.requirements;
        job.district = inferDistrict(structured) ?? job.district;
        job.level = inferLevel(`${job.title} ${structured}`);
        job.field = inferField(`${job.title} ${structured}`);
        job.deadline =
          extractClosingDeadline(structured) ??
          parseDateLoose(structured) ??
          job.deadline;
      }
    } catch {
      // Keep listing text if detail fails
    }
  });

  return { jobs: sliced, skipped };
};
