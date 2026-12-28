import {
  cleanText,
  extractScholarshipDetails,
  fetchHtml,
  htmlToStructuredText,
  inferField,
  inferLevel,
  isLikelyListingUrl,
  parseDateLoose,
  resolveUrl,
  ScrapedScholarship,
  SiteScraper,
} from "./utils";

const BASE_URL =
  "https://scholarwing.com/fully-funded-scholarships-malawi-students/";

const NON_SCHOLARSHIP_HEADING_RE =
  /table of contents|conclusion|related|leave a reply|quick reference|practical tips|faq|strengths|malawi has a scholarship|top scholarships|is malawi|what is|can malawian/i;

export const scrapeScholarWing: SiteScraper = async () => {
  const $ = await fetchHtml(BASE_URL);
  const scholarships: ScrapedScholarship[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  $("h2, h3").each((_, el) => {
    const rawTitle = cleanText($(el).text());
    if (
      !rawTitle ||
      rawTitle.length < 8 ||
      NON_SCHOLARSHIP_HEADING_RE.test(rawTitle)
    ) {
      return;
    }
    // Only pick numbered scholarship entries (e.g. "1. Beit Trust...") or explicit scholarship titles
    const isNumbered = /^\d+\.\s+/.test(rawTitle);
    const hasKeyword =
      /\b(?:scholarship|fellowship|award|fulbright|chevening|commonwealth|daad|erasmus|mext|gks|turkiye|hungaricum|mastercard|manaaki|csc)\b/i.test(
        rawTitle
      );
    if (!isNumbered && !hasKeyword) {
      return;
    }

    const title = rawTitle.replace(/^\d+\.\s+/, "").trim();
    const sectionEls = $(el).nextUntil("h2, h3");
    const sectionHtml = sectionEls
      .map((__, node) => $.html(node))
      .get()
      .join("\n");
    const structuredText = htmlToStructuredText(sectionHtml);
    if (structuredText.length < 40) {
      skipped += 1;
      return;
    }

    const linkEl = $(el).find("a").first().length
      ? $(el).find("a").first()
      : sectionEls.find("a").first();

    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const resolvedLink = resolveUrl(BASE_URL, linkEl.attr("href"));
    const officialLink =
      resolvedLink && isLikelyListingUrl(resolvedLink) ? resolvedLink : BASE_URL;
    const sourceUrl = `${BASE_URL}#${slug}`;

    if (seen.has(sourceUrl)) return;
    seen.add(sourceUrl);

    const combined = `${title} ${structuredText}`;
    const inferredLvl = inferLevel(combined);
    const inferredFld = inferField(combined);
    const parsed = extractScholarshipDetails(structuredText);

    scholarships.push({
      title,
      levels: inferredLvl ? [inferredLvl] : ["Masters", "PhD"],
      fields: inferredFld ? [inferredFld] : [],
      provider: parsed.provider ?? "ScholarWing",
      country: parsed.country,
      summary: parsed.summary ?? (structuredText.slice(0, 800) || null),
      eligibility: parsed.eligibility,
      funding: parsed.funding,
      documents: parsed.documents,
      howToApply: parsed.howToApply,
      deadline: parseDateLoose(combined),
      deadlineText: parsed.deadlineText,
      officialLink,
      sourceUrl,
    });
  });

  return { scholarships: scholarships.slice(0, 25), skipped };
};
