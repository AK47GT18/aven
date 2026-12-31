import {
  buildPdfJobDescription,
  cleanText,
  extractClosingDeadline,
  fetchHtml,
  formatJobDetailsWithContacts,
  htmlToStructuredText,
  inferDistrict,
  inferField,
  inferLevel,
  isPdfOlderThanOneMonth,
  mapWithConcurrency,
  parseDateLoose,
  resolveUrl,
  ScrapedJob,
  SiteScraper,
  splitJobDescriptionAndRequirements,
} from "./utils";

interface EmployerConfig {
  baseUrl: string;
  company: string;
  linkPattern: RegExp;
  defaultDistrict?: string;
}

function createHtmlEmployerScraper(cfg: EmployerConfig): SiteScraper {
  return async () => {
    const $ = await fetchHtml(cfg.baseUrl);
    const jobs: ScrapedJob[] = [];
    let skipped = 0;
    const seen = new Set<string>();

    $("a[href]").each((_, el) => {
      const href = resolveUrl(cfg.baseUrl, $(el).attr("href"));
      if (!href || !cfg.linkPattern.test(href) || seen.has(href)) return;

      const rawText = cleanText($(el).text());
      const containerText = cleanText(
        $(el).closest("article, li, tr, .awsm-job-listing-item, div").text()
      );
      const heading = cleanText(
        $(el).find("h2, h3, h4").first().text() ||
          $(el).closest("article, li, div").find("h2, h3, h4").first().text()
      );
      const title =
        rawText && !/^(more details|view details|apply|download|read more)$/i.test(rawText)
          ? rawText
          : heading;

      if (!title || title.length < 4 || title.length > 160) {
        skipped += 1;
        return;
      }

      const uploadDateMatch = href.match(/\/uploads\/(20\d{2})\/(\d{2})\//);
      const inferredPostedAt = uploadDateMatch
        ? new Date(
            Date.UTC(
              Number(uploadDateMatch[1]),
              Number(uploadDateMatch[2]) - 1,
              15
            )
          )
        : undefined;

      const isPdf = href.toLowerCase().endsWith(".pdf");
      if (isPdf && isPdfOlderThanOneMonth(href, `${title} ${containerText}`)) {
        skipped += 1;
        return;
      }

      const cleanTitle = title.replace(/\s+More Details$/i, "").trim();
      seen.add(href);
      jobs.push({
        title: cleanTitle,
        company: cfg.company,
        description: isPdf
          ? buildPdfJobDescription(cleanTitle, cfg.company, href, containerText)
          : containerText || cleanTitle,
        district: inferDistrict(containerText) ?? cfg.defaultDistrict ?? "Malawi",
        deadline:
          extractClosingDeadline(containerText) ?? parseDateLoose(containerText),
        postedAt: inferredPostedAt,
        applyUrl: href,
        sourceUrl: href,
      });
    });

    const sliced = jobs.slice(0, 20);
    await mapWithConcurrency(sliced, 4, async (job) => {
      if (job.sourceUrl.toLowerCase().endsWith(".pdf")) return;
      try {
        const d$ = await fetchHtml(job.sourceUrl);
        const h1 = cleanText(d$("h1").first().text());
        if (h1 && h1.length >= 4 && h1.length <= 140) job.title = h1;

        const root = d$("main, article, .entry-content, .item-page").first().clone();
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
        // Keep listing summary
      }
    });

    return { jobs: sliced, skipped };
  };
}

export const scrapeIdiasCareers = createHtmlEmployerScraper({
  baseUrl: "https://www.idias.mw/company/careers",
  company: "Idias Corporation Limited",
  linkPattern: /\/company\/careers\/[^/?#]+/i,
  defaultDistrict: "Lilongwe",
});

export const scrapeEdfCareers = createHtmlEmployerScraper({
  baseUrl: "https://www.edf.mw/careers/",
  company: "Export Development Fund (EDF)",
  linkPattern: /edf\.mw\/jobs\/[^/?#]+/i,
  defaultDistrict: "Lilongwe",
});

export const scrapeRaiplyCareers = createHtmlEmployerScraper({
  baseUrl: "https://www.raiplymalawi.com/careers/",
  company: "Raiply Malawi Limited",
  linkPattern: /awsm_job_openings|raiplymalawi\.com\/jobs\//i,
  defaultDistrict: "Mzimba",
});

export const scrapeMtlCareers = createHtmlEmployerScraper({
  baseUrl: "https://www.mtl.mw/careers/",
  company: "Malawi Telecommunications Limited (MTL)",
  linkPattern: /\/wp-content\/uploads\/.*\.pdf$/i,
  defaultDistrict: "Blantyre",
});
