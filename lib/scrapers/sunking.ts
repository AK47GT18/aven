import {
  cleanText,
  extractClosingDeadline,
  extractExperienceYears,
  formatJobDetailsWithContacts,
  htmlToStructuredText,
  inferDistrict,
  inferField,
  inferLevel,
  parseDateLoose,
  ScrapedJob,
  SiteScraper,
} from "./utils";

const API_URL = "https://sunking.pinpointhq.com/postings.json";

interface PinpointPosting {
  id: string;
  title: string;
  url: string;
  description?: string;
  key_responsibilities?: string;
  skills_knowledge_expertise?: string;
  benefits?: string;
  employment_type?: string;
  employment_type_text?: string;
  location?: {
    name?: string;
    city?: string;
    country?: string;
  };
  deadline_at?: string | null;
  created_at?: string | null;
}

export const scrapeSunKingMalawi: SiteScraper = async () => {
  const res = await fetch(API_URL, {
    headers: { Accept: "application/json", "User-Agent": "AvenBot/1.0" },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    throw new Error(`Sun King PinpointHQ returned ${res.status}`);
  }

  const json = (await res.json()) as { data?: PinpointPosting[] };
  const postings = (json.data ?? []).filter((p) => {
    const loc = `${p.location?.name ?? ""} ${p.location?.city ?? ""} ${p.location?.country ?? ""} ${p.title}`.toLowerCase();
    return loc.includes("malawi") || /\b(lilongwe|blantyre|mzuzu|zomba)\b/.test(loc);
  });

  const jobs: ScrapedJob[] = postings.slice(0, 25).map((p) => {
    const descText = htmlToStructuredText(p.description).replace(/^About the role:\s*\.\s*/i, "About the role:\n");
    const respText = htmlToStructuredText(p.key_responsibilities);
    const reqText = htmlToStructuredText(p.skills_knowledge_expertise);
    const benText = htmlToStructuredText(p.benefits);

    const summaryParts: string[] = [];
    if (descText) summaryParts.push(descText);
    if (respText) summaryParts.push(`Key Responsibilities:\n${respText}`);
    if (benText) summaryParts.push(`Benefits:\n${benText}`);

    const summaryRaw = summaryParts.join("\n\n").trim();
    const formatted = formatJobDetailsWithContacts(summaryRaw);
    const fullText = `${summaryRaw}\n\n${reqText}`.trim();

    const locText = `${p.location?.city ?? ""} ${p.location?.name ?? ""} ${p.title} ${descText.slice(0, 300)}`;
    const inferredDistrict = inferDistrict(locText);

    return {
      title: cleanText(p.title),
      company: "Sun King Malawi",
      description: formatted.description || p.title,
      requirements: reqText ? `Qualifications & Experience:\n${reqText}` : formatted.requirements,
      level: inferLevel(`${p.title}\n${fullText}`),
      field: inferField(`${p.title}\n${fullText}`),
      district:
        inferredDistrict && inferredDistrict !== "Malawi"
          ? inferredDistrict
          : "Nationwide / Remote",
      experienceYears: extractExperienceYears(fullText),
      employmentType: p.employment_type_text || p.employment_type || "Full-time",
      deadline: p.deadline_at
        ? new Date(p.deadline_at)
        : extractClosingDeadline(fullText) ?? parseDateLoose(fullText),
      postedAt: p.created_at ? new Date(p.created_at) : new Date(),
      applyUrl: p.url,
      sourceUrl: p.url,
    };
  });

  return { jobs, skipped: 0 };
};
