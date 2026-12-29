import {
  cleanText,
  extractClosingDeadline,
  formatJobDetailsWithContacts,
  htmlToStructuredText,
  inferDistrict,
  inferField,
  inferLevel,
  mapWithConcurrency,
  parseDateLoose,
  ScrapedJob,
  SiteScraper,
  splitJobDescriptionAndRequirements,
} from "./utils";

const API_URL =
  "https://api.smartrecruiters.com/v1/companies/StandardBankGroup/postings?q=Malawi&limit=30";

interface SmartRecruitersListResponse {
  content?: Array<{
    id: string;
    name: string;
    releasedDate?: string;
    location?: {
      city?: string;
      country?: string;
      fullLocation?: string;
    };
    typeOfEmployment?: { label?: string };
  }>;
}

interface SmartRecruitersDetailResponse {
  id: string;
  name: string;
  releasedDate?: string;
  unpublishOn?: string;
  postingUrl?: string;
  applyUrl?: string;
  location?: {
    city?: string;
    country?: string;
    fullLocation?: string;
  };
  typeOfEmployment?: { label?: string };
  jobAd?: {
    sections?: {
      companyDescription?: { text?: string };
      jobDescription?: { text?: string };
      qualifications?: { text?: string };
      additionalInformation?: { text?: string };
    };
  };
}

export const scrapeStandardBankMalawi: SiteScraper = async () => {
  const res = await fetch(API_URL, {
    headers: { Accept: "application/json", "User-Agent": "AvenBot/1.0" },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    throw new Error(`Standard Bank SmartRecruiters returned ${res.status}`);
  }

  const listData = (await res.json()) as SmartRecruitersListResponse;
  const postings = (listData.content ?? []).filter((p) => {
    const country = p.location?.country?.toLowerCase() ?? "";
    const fullLoc = p.location?.fullLocation?.toLowerCase() ?? "";
    return country === "mw" || fullLoc.includes("malawi");
  });

  const jobs: ScrapedJob[] = [];
  let skipped = 0;

  await mapWithConcurrency(postings.slice(0, 20), 4, async (item) => {
    try {
      const dRes = await fetch(
        `https://api.smartrecruiters.com/v1/companies/StandardBankGroup/postings/${item.id}`,
        {
          headers: { Accept: "application/json", "User-Agent": "AvenBot/1.0" },
          signal: AbortSignal.timeout(10000),
        }
      );
      if (!dRes.ok) {
        skipped += 1;
        return;
      }
      const d = (await dRes.json()) as SmartRecruitersDetailResponse;
      const sections = d.jobAd?.sections;
      const parts = [
        sections?.jobDescription?.text,
        sections?.qualifications?.text,
        sections?.additionalInformation?.text,
      ]
        .filter(Boolean)
        .map((html) => htmlToStructuredText(html!));

      const fullText = parts.join("\n\n").trim();
      const formatted = formatJobDetailsWithContacts(fullText);
      const split = splitJobDescriptionAndRequirements(
        formatted.description || fullText
      );
      const sourceUrl =
        d.postingUrl ||
        `https://jobs.smartrecruiters.com/StandardBankGroup/${d.id}`;

      jobs.push({
        title: cleanText(d.name || item.name),
        company: "Standard Bank Malawi",
        description: split.description || fullText.slice(0, 4500) || d.name,
        requirements: split.requirements,
        level: inferLevel(`${d.name} ${fullText}`),
        field: inferField(`${d.name} ${fullText}`),
        district:
          inferDistrict(
            d.location?.city || d.location?.fullLocation || "Lilongwe"
          ) ?? "Lilongwe",
        employmentType: d.typeOfEmployment?.label || "Full-time",
        deadline: d.unpublishOn
          ? new Date(d.unpublishOn)
          : extractClosingDeadline(fullText) ?? parseDateLoose(fullText),
        postedAt: d.releasedDate ? new Date(d.releasedDate) : new Date(),
        applyUrl: d.applyUrl || sourceUrl,
        sourceUrl,
      });
    } catch {
      skipped += 1;
    }
  });

  return { jobs, skipped };
};
