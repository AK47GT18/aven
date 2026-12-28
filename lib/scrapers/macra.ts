import {
  cleanText,
  fetchHtml,
  inferField,
  inferLevel,
  isLikelyListingUrl,
  parseDateLoose,
  resolveUrl,
  ScrapedJob,
  SiteScraper,
} from "./utils";

const BASE_URL = "https://macra.mw/available-vacancies/";

export const scrapeMacraVacancies: SiteScraper = async () => {
  const $ = await fetchHtml(BASE_URL);
  const jobs: ScrapedJob[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  $("article, .vacancy, .wp-block-file, a[href$='.pdf']").each((_, el) => {
    const linkEl = $(el).is("a") ? $(el) : $(el).find("a").first();
    const title = cleanText(
      $(el).find("h2, h3, h4").first().text() || linkEl.text()
    );
    const sourceUrl = resolveUrl(BASE_URL, linkEl.attr("href"));
    if (!title || title.length < 4 || !isLikelyListingUrl(sourceUrl) || seen.has(sourceUrl)) {
      return;
    }
    seen.add(sourceUrl);

    const text = cleanText($(el).text()) || title;
    const combined = `${title} ${text}`;
    jobs.push({
      title,
      company: "MACRA",
      description: `${text} (Official MACRA vacancy listing.)`,
      level: inferLevel(combined),
      field: inferField(combined),
      district: "Lilongwe",
      deadline: parseDateLoose(text),
      applyUrl: sourceUrl,
      sourceUrl,
    });
  });

  return { jobs: jobs.slice(0, 25), skipped };
};
