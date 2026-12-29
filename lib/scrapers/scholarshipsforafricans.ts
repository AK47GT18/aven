import {
  cleanText,
  extractScholarshipDetails,
  fetchHtml,
  inferField,
  inferLevel,
  isLikelyListingUrl,
  mapWithConcurrency,
  parseDateLoose,
  resolveUrl,
  ScrapedScholarship,
  SiteScraper,
} from "./utils";

const BASE_URL = "https://scholarshipsforafricans.com/scholarships/malawi";

const SFA_NOISE_RE =
  /(?:Coverage and exclusions are set by the provider; see the full details below and on the official page\.?|Closing time and time zone are not recorded\s*[—–-]\s*check the official page\.?|Confirm amounts, exclusions and conditions on the official source\.?|This label does not establish any additional components\.?|This text cannot be safely converted to a countdown\.?|Applying from your country\?[\s\S]*)/gi;

const SFA_SKIP_HEADINGS =
  /^(?:source and checks|get deadlines like this by email|ready to apply\??|editorial verification note|frequently asked questions|guides for this scholarship|next steps\s*&\s*guides|explore related programmes|related hubs|read next|site information|share this scholarship|tell us you['’]re applying|browse by category)/i;

function stripSfaNoise(text: string): string {
  return cleanText(text.replace(SFA_NOISE_RE, ""));
}

function dedupeJoin(items: string[], maxLen: number): string | null {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const line = stripSfaNoise(raw);
    if (!line || line.length < 4) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
  }
  const joined = out.join("\n").slice(0, maxLen).trim();
  return joined || null;
}

async function parseSfaDetail(url: string) {
  try {
    const $ = await fetchHtml(url);
    const article = $("article").first();
    if (!article.length) return null;

    let provider: string | null = null;
    let country: string | null = null;
    let studyLevelText = "";
    let deadlineText: string | null = null;
    let officialLink: string | null = null;

    const summaryLines: string[] = [];
    const eligibilityLines: string[] = [];
    const fundingLines: string[] = [];
    const documentLines: string[] = [];
    const howToApplyLines: string[] = [];

    // 1. Parse structured <dt>/<dd> metadata
    article.find("dt").each((_, dt) => {
      const label = cleanText($(dt).text()).toLowerCase();
      const value = stripSfaNoise($(dt).next("dd").text());
      if (!value) return;

      if (label.includes("funder") || label.includes("provider")) {
        provider = value;
      } else if (label.includes("where you study") || label.includes("host country")) {
        country = value;
      } else if (label.includes("study level")) {
        studyLevelText = value;
      } else if (label.includes("deadline")) {
        deadlineText = value;
      } else if (label.includes("funding")) {
        fundingLines.push(value);
      } else if (label.includes("who can apply") || label.includes("eligibility")) {
        eligibilityLines.push(value);
      }
    });

    // 2. Intro paragraph under header
    const headerSummary = stripSfaNoise(
      article.find("header p").first().text()
    );
    if (headerSummary) summaryLines.push(headerSummary);

    // 3. Parse meaningful <h2> sections inside article
    article.find("h2").each((_, h2) => {
      const heading = cleanText($(h2).text());
      if (!heading || SFA_SKIP_HEADINGS.test(heading)) return;

      const sectionEls = $(h2).nextUntil("h2");
      const lines: string[] = [];
      sectionEls.find("p, li").addBack("p, li").each((__, item) => {
        const txt = stripSfaNoise($(item).text());
        if (txt && txt.length >= 6) lines.push(txt);
      });
      if (!lines.length) {
        const fallback = stripSfaNoise(sectionEls.text());
        if (fallback && fallback.length >= 10) lines.push(fallback);
      }
      if (!lines.length) return;

      const lower = heading.toLowerCase();
      if (lower.includes("about")) {
        summaryLines.push(...lines);
      } else if (lower.includes("eligib") || lower.includes("requirement")) {
        eligibilityLines.push(...lines);
      } else if (lower.includes("document")) {
        documentLines.push(...lines);
      } else if (lower.includes("how to apply") || lower.includes("timeline") || lower.includes("deadline")) {
        howToApplyLines.push(...lines);
      } else if (lower.includes("funding") || lower.includes("benefit")) {
        fundingLines.push(...lines);
      }
    });

    // 4. Official external link if present
    article
      .find('a[href^="http"]')
      .each((_, a) => {
        const href = $(a).attr("href") || "";
        const txt = cleanText($(a).text()).toLowerCase();
        if (
          href &&
          !href.includes("scholarshipsforafricans.com") &&
          (txt.includes("official") || txt.includes("apply") || txt.includes("website") || txt.includes("source"))
        ) {
          officialLink = href;
          return false;
        }
      });

    // Fallback to generic extractor if structured parse missed everything
    if (!summaryLines.length && !eligibilityLines.length && !fundingLines.length) {
      const clone = article.clone();
      clone.find("nav, footer, aside, form, script, style").remove();
      const parsed = extractScholarshipDetails(cleanText(clone.text()));
      return {
        ...parsed,
        officialLink,
        studyLevelText,
      };
    }

    return {
      summary: dedupeJoin(summaryLines, 1600),
      eligibility: dedupeJoin(eligibilityLines, 1600),
      funding: dedupeJoin(fundingLines, 1000),
      documents: dedupeJoin(documentLines, 1000),
      howToApply: dedupeJoin(howToApplyLines, 1600),
      country: country ? cleanText(country) : null,
      provider: provider ? cleanText(provider) : null,
      deadlineText: deadlineText ? cleanText(deadlineText).slice(0, 200) : null,
      officialLink,
      studyLevelText,
    };
  } catch {
    return null;
  }
}

export const scrapeScholarshipsForAfricans: SiteScraper = async () => {
  const $ = await fetchHtml(BASE_URL);
  const scholarships: ScrapedScholarship[] = [];
  let skipped = 0;
  const seen = new Set<string>();

  $("article, .post, .scholarship-card").each((_, el) => {
    const linkEl = $(el).find("h2 a, h3 a, a").first();
    const title = cleanText(
      $(el).find("h2, h3").first().text() || linkEl.text()
    );
    const sourceUrl = resolveUrl(BASE_URL, linkEl.attr("href"));
    if (
      !title ||
      title.length < 6 ||
      !isLikelyListingUrl(sourceUrl) ||
      seen.has(sourceUrl)
    ) {
      skipped += 1;
      return;
    }
    seen.add(sourceUrl);

    // Avoid grabbing card UI buttons/FAQ/footer noise for summary
    const pText = stripSfaNoise($(el).find("p").first().text());
    const cardText = stripSfaNoise($(el).text());
    const inferredLvl = inferLevel(`${title} ${cardText}`);
    const inferredFld = inferField(`${title} ${cardText}`);

    scholarships.push({
      title,
      levels: inferredLvl ? [inferredLvl] : ["Bachelors", "Masters"],
      fields: inferredFld ? [inferredFld] : [],
      provider: "Scholarships for Africans",
      country: null,
      summary: pText.slice(0, 400) || null,
      deadline: parseDateLoose(cardText),
      officialLink: sourceUrl,
      sourceUrl,
    });
  });

  const sliced = scholarships.slice(0, 25);
  await mapWithConcurrency(sliced, 6, async (s) => {
    const parsed = await parseSfaDetail(s.sourceUrl);
    if (parsed) {
      s.summary = parsed.summary ?? s.summary;
      s.eligibility = parsed.eligibility;
      s.funding = parsed.funding;
      s.documents = parsed.documents;
      s.howToApply = parsed.howToApply;
      s.country = parsed.country ?? s.country;
      s.provider = parsed.provider ?? s.provider;
      s.deadlineText = parsed.deadlineText ?? s.deadlineText;
      s.officialLink = parsed.officialLink ?? s.officialLink;
      if (parsed.deadlineText && !s.deadline) {
        s.deadline = parseDateLoose(parsed.deadlineText);
      }
      if (parsed.studyLevelText) {
        const lvl = inferLevel(parsed.studyLevelText);
        if (lvl) s.levels = [lvl];
      }
    }
  });

  return { scholarships: sliced, skipped };
};
