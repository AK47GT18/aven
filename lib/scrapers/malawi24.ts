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

const BASE_URL = "https://malawi24.com/marketplace/jobs/";

export const scrapeMalawi24Jobs: SiteScraper = async () => {
  const $ = await fetchHtml(BASE_URL);
  const jobs: ScrapedJob[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  $("a[href*='/marketplace/listing/']").each((_, el) => {
    const href = resolveUrl(BASE_URL, $(el).attr("href"));
    if (!href || seen.has(href)) return;

    const cardText = cleanText($(el).text());
    if (!cardText || cardText.length < 6) return;

    if (
      /\b(?:tenders?|property|house|apartment|plot|scholarship)\b/i.test(cardText) &&
      !/\bjob\b/i.test(cardText)
    ) {
      return;
    }

    seen.add(href);

    const titlePart = cleanText(
      $(el).find("h2, h3, h4, .hp-listing__title").first().text() ||
        cardText.split(/\bJob\b/i)[0] ||
        cardText
    );
    if (!titlePart || titlePart.length < 4) {
      skipped += 1;
      return;
    }

    const companyMatch = cardText.match(
      /\bJob\s+([A-Z][A-Za-z0-9&.,'’()\-\s]{2,60}?)(?=\s+(?:Lilongwe|Blantyre|Mzuzu|Zomba|Mangochi|Kasungu|Salima|Karonga|Mulanje|Thyolo|Dedza|Balaka|Ntcheu|Mzimba|Nkhotakota|Chikwawa|Nsanje|Mchinji|Dowa|Phalombe|Rumphi|Nkhata Bay|Chitipa|Mwanza|Neno|Chiradzulu|Machinga|Ntchisi|Likoma|Malawi|Remote|Nationwide|Closes)\b)/i
    );

    jobs.push({
      title: titlePart.slice(0, 140),
      company: companyMatch?.[1] ? cleanText(companyMatch[1]) : "Employer on Malawi24",
      description: cardText,
      district: inferDistrict(cardText),
      deadline: extractClosingDeadline(cardText) ?? parseDateLoose(cardText),
      applyUrl: href,
      sourceUrl: href,
    });
  });

  const sliced = jobs.slice(0, 25);
  await mapWithConcurrency(sliced, 5, async (job) => {
    try {
      const d$ = await fetchHtml(job.sourceUrl);
      const title = cleanText(d$("h1").first().text());
      if (title && title.length >= 4) job.title = title;

      const root = d$("main, article, .hp-listing").first().clone();
      root
        .find("nav, footer, script, style, .hp-listing__actions, .whatsapp-share")
        .remove();
      const rawHtml = root.html() || "";
      const structured = htmlToStructuredText(rawHtml)
        .replace(/Copy job details[\s\S]*?WhatsApp\./gi, "")
        .replace(
          /Applications go directly to the employer(?:;\s*see how to apply below|,\s*not to Malawi24)\.?/gi,
          ""
        )
        .replace(/For the latest job opportunities[\s\S]*/gi, "")
        .replace(/Share this job\s*Close$/gi, "")
        .replace(/^Marketplace\s*›\s*Job\s*/im, "")
        .trim();

      if (structured.length >= 80) {
        const empMatch = structured.match(/\bEmployer\s*:\s*([^\n]{2,80})/i);
        const locMatch = structured.match(/\bLocation\s*:\s*([^\n]{2,60})/i);
        const closeMatch = structured.match(
          /\b(?:Closing date|Closes)\s*:\s*([^\n]{4,60})/i
        );
        const salMatch = structured.match(/\bSALARY\s*:?\s*([^\n]{3,60})/i);

        if (empMatch?.[1]) job.company = cleanText(empMatch[1]);
        if (locMatch?.[1]) job.district = inferDistrict(locMatch[1]) ?? job.district;
        if (salMatch?.[1]) job.salary = cleanText(salMatch[1]);
        if (closeMatch?.[1]) {
          job.deadline =
            extractClosingDeadline(closeMatch[1]) ??
            parseDateLoose(closeMatch[1]) ??
            job.deadline;
        }

        const formatted = formatJobDetailsWithContacts(structured);
        job.description = formatted.description || structured.slice(0, 4500);
        job.requirements = formatted.requirements;
        job.level = inferLevel(`${job.title} ${structured}`);
        job.field = inferField(`${job.title} ${structured}`);
        job.employmentType = /\bpart[\s-]time\b/i.test(structured)
          ? "Part-time"
          : /\bcontract|fixed[\s-]term\b/i.test(structured)
          ? "Contract"
          : /\bintern(?:ship)?\b/i.test(structured)
          ? "Internship"
          : "Full-time";

        const extApply = d$("a[href^='mailto:'], a[href]")
          .map((_, el) => d$(el).attr("href") || "")
          .get()
          .find((href) => {
            if (!href) return false;
            if (href.startsWith("mailto:")) return true;
            if (!/apply|careers|jobs|recruit|forms\.gle|docs\.google\.com\/forms/i.test(href)) {
              return false;
            }
            return !/wa\.me|whatsapp\.com|facebook\.com|twitter\.com|x\.com|linkedin\.com\/share|t\.me\/share|malawi24\.com/i.test(
              href
            );
          });
        if (extApply) {
          job.applyUrl = extApply.startsWith("mailto:")
            ? extApply
            : resolveUrl(job.sourceUrl, extApply);
        }
      }
    } catch {
      // Keep listing summary if detail fetch fails
    }
  });

  return { jobs: sliced, skipped };
};
