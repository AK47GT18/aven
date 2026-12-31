import {
  buildPdfJobDescription,
  cleanText,
  fetchHtml,
  inferField,
  inferLevel,
  isLikelyListingUrl,
  isPdfOlderThanOneMonth,
  parseDateLoose,
  resolveUrl,
  ScrapedJob,
  SiteScraper,
} from "./utils";
import { isStaleHistoricalPosting } from "../jobs-maintenance";

const BASE_URL = "https://www.rbm.mw/MediaCenter/Vacancies";

export const scrapeRbmVacancies: SiteScraper = async () => {
  const $ = await fetchHtml(BASE_URL);
  const jobs: ScrapedJob[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  $("table tbody tr, .document-item, .vacancy-item, a[href*='Vacanc'], a[href$='.pdf']").each(
    (_, el) => {
      const linkEl = $(el).is("a") ? $(el) : $(el).find("a").first();
      const title = cleanText(
        $(el).find("td:first-child, h3, h4").first().text() || linkEl.text()
      );
      const sourceUrl = resolveUrl(BASE_URL, linkEl.attr("href"));
      if (!title || title.length < 4 || !isLikelyListingUrl(sourceUrl) || seen.has(sourceUrl)) {
        return;
      }
      seen.add(sourceUrl);

      const text = cleanText($(el).text()) || title;
      if (isPdfOlderThanOneMonth(sourceUrl, `${title} ${text}`)) {
        skipped += 1;
        return;
      }

      const postedAt = parseDateLoose(text);
      const isPdf = sourceUrl.toLowerCase().endsWith(".pdf");
      const candidate: ScrapedJob = {
        title,
        company: "Reserve Bank of Malawi (RBM)",
        description: isPdf
          ? buildPdfJobDescription(title, "Reserve Bank of Malawi (RBM)", sourceUrl, text)
          : `${text} (Official RBM vacancy notice.)`,
        level: inferLevel(`${title} ${text}`),
        field: inferField(`${title} ${text}`),
        district: "Lilongwe",
        deadline: null,
        postedAt,
        applyUrl: sourceUrl,
        sourceUrl,
      };

      if (isStaleHistoricalPosting(candidate)) {
        skipped += 1;
        return;
      }

      jobs.push(candidate);
    }
  );

  return { jobs: jobs.slice(0, 25), skipped };
};
