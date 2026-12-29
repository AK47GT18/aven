import {
  cleanText,
  extractClosingDeadline,
  formatJobDetailsWithContacts,
  htmlToStructuredText,
  inferDistrict,
  inferField,
  inferLevel,
  parseDateLoose,
  ScrapedJob,
  SiteScraper,
  splitJobDescriptionAndRequirements,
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
    const parts = [
      p.description,
      p.key_responsibilities,
      p.skills_knowledge_expertise,
      p.benefits,
    ]
      .filter(Boolean)
      .map((html) => htmlToStructuredText(html!));

    const fullText = parts.join("\n\n").trim();
    const formatted = formatJobDetailsWithContacts(fullText);
    const split = splitJobDescriptionAndRequirements(
      formatted.description || fullText
    );
    const locText = `${p.location?.city ?? ""} ${p.location?.name ?? ""}`;

    return {
      title: cleanText(p.title),
      company: "Sun King Malawi",
      description: split.description || fullText.slice(0, 4500) || p.title,
      requirements: split.requirements,
      level: inferLevel(`${p.title} ${fullText}`),
      field: inferField(`${p.title} ${fullText}`),
      district: inferDistrict(locText) ?? "Nationwide / Remote",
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
