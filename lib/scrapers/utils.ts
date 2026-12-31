import * as cheerio from "cheerio";

export interface ScrapedJob {
  title: string;
  company: string;
  description: string;
  requirements?: string | null;
  level?: string | null;
  field?: string | null;
  district?: string | null;
  experienceYears?: number | null;
  salary?: string | null;
  employmentType?: string | null;
  deadline?: Date | null;
  applyUrl?: string | null;
  sourceUrl: string;
  postedAt?: Date | null;
}

export interface ScrapedScholarship {
  title: string;
  levels: string[];
  fields?: string[];
  provider?: string | null;
  country?: string | null;
  summary?: string | null;
  eligibility?: string | null;
  funding?: string | null;
  documents?: string | null;
  howToApply?: string | null;
  deadline?: Date | null;
  deadlineText?: string | null;
  statusNote?: string | null;
  officialLink?: string | null;
  sourceUrl: string;
}

export interface ScraperResult {
  jobs?: ScrapedJob[];
  scholarships?: ScrapedScholarship[];
  skipped?: number;
}

export type SiteScraper = () => Promise<ScraperResult>;

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

export async function fetchWithTimeout(
  url: string,
  timeoutMs = 15000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept:
          "text/html,application/xhtml+xml,application/xml,application/json;q=0.9,*/*;q=0.8",
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchHtml(
  url: string,
  timeoutMs = 25000
): Promise<cheerio.CheerioAPI> {
  const res = await fetchWithTimeout(url, timeoutMs);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  const html = await res.text();
  return cheerio.load(html);
}

/**
 * Checks robots.txt for the given target URL, respecting both Disallow and Allow rules.
 */
export async function isAllowedByRobots(targetUrl: string): Promise<boolean> {
  try {
    const parsed = new URL(targetUrl);
    const robotsUrl = `${parsed.origin}/robots.txt`;
    const res = await fetchWithTimeout(robotsUrl, 8000);
    if (!res.ok) return true;
    const text = await res.text();
    const lines = text.split(/\r?\n/);

    let appliesToUs = false;
    const rules: Array<{ type: "allow" | "disallow"; path: string }> = [];

    for (const rawLine of lines) {
      const line = rawLine.split("#")[0].trim();
      if (!line) continue;
      const lower = line.toLowerCase();
      if (lower.startsWith("user-agent:")) {
        const ua = line.slice("user-agent:".length).trim().toLowerCase();
        appliesToUs = ua === "*" || ua.includes("avenmalawibot");
      } else if (appliesToUs && lower.startsWith("disallow:")) {
        const path = line.slice("disallow:".length).trim();
        if (path) rules.push({ type: "disallow", path });
      } else if (appliesToUs && lower.startsWith("allow:")) {
        const path = line.slice("allow:".length).trim();
        if (path) rules.push({ type: "allow", path });
      }
    }

    const targetPath = parsed.pathname + parsed.search;
    // Longest matching rule wins (standard robots.txt precedence)
    let matched: { type: "allow" | "disallow"; path: string } | null = null;
    for (const rule of rules) {
      if (
        (rule.path === "/" || targetPath.startsWith(rule.path)) &&
        (!matched || rule.path.length > matched.path.length)
      ) {
        matched = rule;
      }
    }
    return matched ? matched.type === "allow" : true;
  } catch {
    return true;
  }
}

export function cleanText(value: string | undefined | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

export function isScholarshipListingTitle(title: string): boolean {
  const lower = title.toLowerCase();
  if (/\b(?:officer|coordinator|manager|assistant|administrator)\b/.test(lower)) {
    return false;
  }
  return /\b(?:scholarships?|studentships?|fellowships?|bursar(?:y|ies)|grants?|postdoctoral\s+(?:research\s+)?opportunities)\b/i.test(
    lower
  );
}

/**
 * Rejects government acts, bills, policies, regulations, tenders, and scholarship URLs
 * that should never be stored as job vacancies.
 */
export function isNonJobDocumentTitle(title: string, url?: string | null): boolean {
  const lowerTitle = title.toLowerCase().trim();
  const lowerUrl = (url ?? "").toLowerCase();

  if (
    /\/(?:scholarships?|tenders?|procurement|blogs?|articles?|news|about|how-it-works|hubs?|interviews?|smart-hr|ati)(?:\/|\?|$)/i.test(
      lowerUrl
    )
  ) {
    return true;
  }

  // Navigation / promo / info / how-to pages
  if (
    /^(?:browse\s+jobs|find\s+a\s+hub|how\s+.+\s+works|how\s+to\s+find|open\s+smart\s+hr|practi[cs]e\s+interviews|organi[sz]ational\s+chart)\b/i.test(
      lowerTitle
    ) ||
    /\bwhat\s+employers\s+can\s+do\b/i.test(lowerTitle)
  ) {
    return true;
  }

  // Tenders, procurement, bids, supply contracts (EN & FR)
  if (
    /\b(?:invitation\s+to\s+bid|retender|procure|procurement|prequalification|long[- ]term\s+agreement|supply\s+and\s+delivery|drilling\s+and\s+construction|construction\s+of|provision\s+of\s+.+\s+system|catering\s+services|achat\s+de|s[eé]lection\s+de\s+prestataires|r[eé]alisation\s+d['’]une|fresque\s+murale)\b/i.test(
      lowerTitle
    )
  ) {
    return true;
  }

  if (
    /\b(?:act|bill|policy|policies|regulation|regulations|gazette|amendment|strategic\s+plan|annual\s+report|guidelines|code\s+of\s+conduct|constitution|standing\s+orders|tender|request\s+for\s+proposals|rfp|rfq|expression\s+of\s+interest|eoi|press\s+release|speech|access\s+to\s+information|request\s+form|application\s+form|declaration\s+form|manual|handbook|brochure)\b/i.test(
      lowerTitle
    ) &&
    !/\b(?:officer|manager|coordinator|assistant|director|specialist|engineer|clerk|analyst|driver|guard|cleaner|intern|consultant)\b/i.test(
      lowerTitle
    )
  ) {
    return true;
  }

  if (/^(?:vacancies|careers|jobs|opportunities|current\s+vacancies)$/i.test(lowerTitle)) {
    return true;
  }

  return false;
}

export function stripRssNoise(text: string): string {
  return text
    .replace(/\s*(?:\[?\.\.\.\]?|…)?\s*The post\s+.+?\s+appeared first on\s+.+?\.\s*$/i, "")
    .trim();
}

export function extractOrganisationFromText(text: string): string | null {
  const match = text.match(
    /\b(?:Organi[sz]ation|Employer|Company|Institution)\s*:\s*([^\n\r|•]{3,80}?)(?=\s+(?:Location|Duty\s+Station|Title|Position|Deadline|Closing\s+Date|ABOUT)\b|\n|$)/i
  );
  if (!match) return null;
  const cleaned = cleanText(match[1]).replace(/[.,;:]+$/, "");
  return cleaned.length >= 3 ? cleaned : null;
}

/**
 * Converts HTML into readable multi-line text while preserving headings,
 * paragraphs, and list bullet points for Responsibilities & Requirements.
 */
export function htmlToStructuredText(html: string | undefined | null): string {
  if (!html) return "";
  const withBreaks = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<\/(p|div|li|h1|h2|h3|h4|h5|h6|tr)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n");
  const text = cheerio.load(withBreaks).text();
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

export function splitJobDescriptionAndRequirements(fullText: string): {
  description: string;
  requirements: string | null;
} {
  const reqMarker = fullText.search(
    /(?:^|\n)(?:minimum\s+requirements?(?:\s*(?:&|and)\s*qualifications?)?|requirements?(?:\s*(?:&|and)\s*qualifications?)?|qualifications?(?:\s*(?:&|and)\s*experience)?|experience\s+and\s+education\s+qualification|education\s+and\s+experience|person\s+specification)\b[:\s]*/i
  );
  if (reqMarker === -1) {
    return { description: fullText, requirements: null };
  }
  const description = fullText.slice(0, reqMarker).trim();
  const requirements = fullText.slice(reqMarker).trim();
  return {
    description: description || fullText,
    requirements: requirements || null,
  };
}

export async function fetchDetailBody(
  url: string,
  selectors: string[]
): Promise<string | null> {
  try {
    const $ = await fetchHtml(url, 20000);
    for (const sel of selectors) {
      const el = $(sel).first();
      if (el.length > 0) {
        const structured = htmlToStructuredText(el.html());
        if (structured.length >= 60) return structured.slice(0, 14000);
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function mapWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  let index = 0;
  async function next() {
    while (index < items.length) {
      const current = items[index++];
      await worker(current).catch(() => undefined);
    }
  }
  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => next()
  );
  await Promise.all(workers);
}

export function resolveUrl(
  baseUrl: string,
  href: string | undefined
): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith("#")) return null;
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return null;
    }
    resolved.hash = "";
    const out = resolved.toString();
    const baseClean = baseUrl.split("#")[0];
    if (out === baseClean || out === `${baseClean}/`) return null;
    return out;
  } catch {
    return null;
  }
}

const SKIP_PATH_PATTERNS = [
  /\/category\//i,
  /\/tag\//i,
  /\/author\//i,
  /\/page\/\d+/i,
  /\/wp-login/i,
  /\/login/i,
  /\/register/i,
  /\/cart/i,
  /\/checkout/i,
  /facebook\.com\/sharer/i,
  /twitter\.com\/intent/i,
  /api\.whatsapp\.com/i,
  /linkedin\.com\/share/i,
];

export function isLikelyListingUrl(url: string | null): url is string {
  if (!url) return false;
  return !SKIP_PATH_PATTERNS.some((re) => re.test(url));
}

export function parseDateLoose(text: string | undefined | null): Date | null {
  if (!text) return null;
  const cleaned = cleanText(text);
  if (!cleaned) return null;

  // Try ISO YYYY-MM-DD first (21:59:59Z = 23:59:59 CAT so Malawi dates never shift +1 day)
  const isoMatch = cleaned.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    const d = new Date(`${isoMatch[1]}T21:59:59Z`);
    if (!Number.isNaN(d.getTime())) return d;
  }

  // Try DD Month YYYY or DDth Month YYYY (e.g. "15 January 2027" or "2nd February, 2027")
  const dmyMatch = cleaned.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?),?\s+(20\d{2})\b/i
  );
  if (dmyMatch) {
    const d = new Date(`${dmyMatch[1]} ${dmyMatch[2]} ${dmyMatch[3]} 21:59:59 UTC`);
    if (!Number.isNaN(d.getTime())) return d;
  }

  // Try Month DD, YYYY
  const mdyMatch = cleaned.match(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b/i
  );
  if (mdyMatch) {
    const d = new Date(`${mdyMatch[1]} ${mdyMatch[2]} ${mdyMatch[3]} 21:59:59 UTC`);
    if (!Number.isNaN(d.getTime())) return d;
  }

  // Try DD/MM/YYYY or DD-MM-YYYY
  const slashMatch = cleaned.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](20\d{2})\b/);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(Date.UTC(year, month - 1, day, 21, 59, 59));
      if (!Number.isNaN(d.getTime())) return d;
    }
  }

  // Try yearless Month DD or DD Month (e.g. "Jan 11", "Closes Dec 31", "15 Jan")
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const yearlessMdy = cleaned.match(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i
  );
  const yearlessDmy = cleaned.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\b/i
  );
  const monthStr = yearlessMdy?.[1] ?? yearlessDmy?.[2];
  const dayStr = yearlessMdy?.[2] ?? yearlessDmy?.[1];
  if (monthStr && dayStr) {
    let candidate = new Date(`${dayStr} ${monthStr} ${currentYear} 21:59:59 UTC`);
    if (!Number.isNaN(candidate.getTime())) {
      const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;
      const hundredEightyDaysMs = 180 * 24 * 60 * 60 * 1000;
      // If it's >60 days in the past (e.g. Dec 2026 parsing "Jan 11"), roll forward to next year
      if (candidate.getTime() < now.getTime() - sixtyDaysMs) {
        candidate = new Date(`${dayStr} ${monthStr} ${currentYear + 1} 21:59:59 UTC`);
      } else if (candidate.getTime() > now.getTime() + hundredEightyDaysMs) {
        // If it's >180 days in the future (e.g. Jan 2027 parsing "Dec 28"), it belongs to last year
        candidate = new Date(`${dayStr} ${monthStr} ${currentYear - 1} 21:59:59 UTC`);
      }
      if (!Number.isNaN(candidate.getTime())) return candidate;
    }
  }

  // Only allow direct Date parsing if an explicit 4-digit year is present (prevents V8 defaulting to 2001)
  if (/\b20\d{2}\b/.test(cleaned)) {
    const direct = new Date(cleaned);
    if (!Number.isNaN(direct.getTime()) && direct.getUTCFullYear() >= 2010) {
      return direct;
    }
  }
  return null;
}

export function inferDistrict(text: string): string | null {
  const districts = [
    "Lilongwe",
    "Blantyre",
    "Mzuzu",
    "Zomba",
    "Mangochi",
    "Kasungu",
    "Salima",
    "Karonga",
    "Mulanje",
    "Thyolo",
    "Dedza",
    "Balaka",
    "Ntcheu",
    "Mzimba",
    "Nkhotakota",
    "Chikwawa",
    "Nsanje",
    "Mchinji",
    "Dowa",
    "Phalombe",
    "Rumphi",
    "Nkhata Bay",
    "Chitipa",
    "Mwanza",
    "Neno",
    "Chiradzulu",
    "Machinga",
    "Ntchisi",
    "Likoma",
  ];
  const lower = text.toLowerCase();
  for (const d of districts) {
    if (lower.includes(d.toLowerCase())) return d;
  }
  if (lower.includes("remote") || lower.includes("nationwide")) {
    return "Nationwide / Remote";
  }
  return null;
}

export function inferLevel(text: string): string | null {
  const lower = text.toLowerCase();
  if (/\bphd\b|doctorate/.test(lower)) return "PhD";
  if (/\bmasters?\b|\bmsc\b|\bmba\b/.test(lower)) return "Masters";
  if (/\bbachelor|degree|\bbsc\b|\bba\b|\bbcom\b/.test(lower)) return "Bachelors";
  if (/\bdiploma\b/.test(lower)) return "Diploma";
  if (/\bcertificate\b|\btevet\b|trade\s+test/.test(lower)) return "Certificate";
  if (/\bmsce\b/.test(lower)) return "MSCE";
  if (/\bjce\b/.test(lower)) return "JCE";
  if (
    /\b(?:driver|maid|housekeeper|househelp|nanny|cleaner|gardener|watchman|security\s+guard|messenger|labourer|laborer|cook|chef|waiter|waitress|porter|attendant|general\s+worker|helper)\b/.test(
      lower
    )
  ) {
    return "MSCE";
  }
  return null;
}

export function inferField(text: string): string | null {
  const rules: Array<[RegExp, string]> = [
    [
      /\b(?:geo[\s-]?information(?:\s+system)?|\bgis\b|geomatics|cartograph(?:y|er)|remote\s+sensing|spatial\s+(?:data|database|analysis)|land\s+survey(?:or|ing)?|land\s+administration|land\s+economy|land\s+management|land\s+registrar|physical\s+planning|urban\s+planning|town\s+planning|earth\s+observation)\b/gi,
      "Land Surveying and GIS",
    ],
    [
      /\b(?:ict|it\s+officer|it\s+support|information\s+technology|techops|technology\s+operations|software|developer|programmer|database\s+admin|dba\b|network\s+(?:admin|engineer)|cybersecurity|data\s+scientist|data\s+analyst|systems?\s+admin|business\s+intelligence|coremis|echannels|helpdesk|devops|cloud\s+engineer|web\s+developer)\b/gi,
      "ICT and Computer Science",
    ],
    [
      /\b(?:public\s+health|epidemiolog(?:y|ist)|environmental\s+health|occupational\s+safety\s+and\s+health|health\s+promotion|disease\s+control|reproductive\s+health|srhr\b|\bwash\b)\b/gi,
      "Public Health",
    ],
    [
      /\b(?:nurse|midwife|midwifery|nursing\s+(?:officer|facilitator|superintendent|tutor|assistant))\b/gi,
      "Nursing and Midwifery",
    ],
    [
      /\b(?:environmental\s+(?:management|studies|science|officer|specialist)|climate\s+(?:change|resilience|science)|disaster\s+risk|biodiversity|ecology|conservation\s+(?:officer|manager)|forestry)\b/gi,
      "Environmental Management",
    ],
    [
      /\b(?:quantity\s+survey(?:or|ing)?|real\s+estate|architect(?:ure)?|built\s+environment|construction\s+(?:manager|engineer|supervisor))\b/gi,
      "Construction and Built Environment",
    ],
    [
      /\b(?:food\s+security|food\s+and\s+economic\s+security|livelihoods?|humanitarian|nutrition(?:ist)?|resilience\s+programme|cash\s+programming)\b/gi,
      "Food Security and Nutrition (FSN)",
    ],
    [
      /\b(?:accountant|accounting|auditor|internal\s+audit|finance\s+manager|finance\s+officer|financial\s+controller|tax\b|payroll|budget\s+officer|treasury|credit\s+origination|loan\s+officer|debt\s+recovery)\b/gi,
      "Accounting and Finance",
    ],
    [
      /\b(?:clinical\s+officer|medical\s+officer|doctor|gynaecologist|obstetrician|pharmac(?:ist|y)|laboratory\s+technician|caregiver|health\s+worker)\b/gi,
      "Medicine and Health",
    ],
    [
      /\b(?:human\s+resources?|hr\s+(?:officer|manager|assistant|business\s+partner)|recruitment|talent\s+acquisition|people\s+operations)\b/gi,
      "Human Resource Management",
    ],
    [
      /\b(?:procurement|logistics|supply\s+chain|stores\s+officer|warehous(?:e|ing))\b/gi,
      "Procurement and Logistics",
    ],
    [
      /\b(?:marketing|communications|public\s+relations|sales\s+(?:officer|manager|representative|executive)|brand\s+manager|cashier|shop\s+assistant|retail|merchandiser|social\s+media|digital\s+and\s+events)\b/gi,
      "Marketing and Communications",
    ],
    [
      /\b(?:mathematics|math|physics|chemistry|biology|science|ict|computer\s+studies|stem)\s+(?:teacher|tutor|lecturer|educator|instructor)|stem\s+education\b/gi,
      "STEM Education",
    ],
    [
      /\b(?:early\s+childhood|\becd\b|pre-primary|preschool|kindergarten|montessori|special\s+needs\s+education|inclusive\s+education|teacher|lecturer|assistant\s+lecturer|senior\s+lecturer|tutor|headteacher|deputy\s+head|school\s+principal|professor|vice-chancellor|dean\b|secondary\s+school|primary\s+school|tvet|teveta|curriculum\s+(?:developer|specialist)|humanities\s+(?:teacher|lecturer)|english\s+teacher|chichewa\s+teacher|history\s+teacher|geography\s+teacher)\b/gi,
      "Education",
    ],
    [
      /\b(?:civil\s+engineer|electrical\s+engineer|mechanical\s+engineer|agricultural\s+engineer|water\s+engineer|structural\s+engineer|engineering)\b/gi,
      "Engineering",
    ],
    [
      /\b(?:agricult(?:ure|ural)|agronom(?:y|ist)|livestock|veterinary|fisheries|farm\s+worker|gardener|irrigation)\b/gi,
      "Agriculture and Natural Resources",
    ],
    [
      /\b(?:lawyer|legal\s+(?:clerk|officer|counsel|advisor|manager)|advocate|paralegal|company\s+secretary|magistrate|attorney|shariah\s+compliance)\b/gi,
      "Law",
    ],
    [
      /\b(?:social\s+sciences?|development\s+studies|monitoring\s+and\s+evaluation|\bmeal\b|social\s+protection|community\s+development|gender\s+(?:analysis|officer)|child\s+protection|program(?:me)?\s+(?:officer|coordinator|manager))\b/gi,
      "Social Sciences and Development",
    ],
    [
      /\b(?:business\s+administration|business\s+development|operations\s+manager|director\s+[\-–]\s+operations|office\s+manager|general\s+manager)\b/gi,
      "Business and Management",
    ],
    [
      /\b(?:driver|chauffeur|courier|transport|rider|delivery|truck|bus\s+driver|heavy\s+goods|forklift|psv)\b/gi,
      "Transport and Logistics",
    ],
    [
      /\b(?:maid|housekeeper|househelp|house\s+help|nanny|domestic|cleaner|janitor|laundry|cook|chef|kitchen|waiter|waitress|steward|hospitality|hotel|lodge|caretaker|front\s+desk)\b/gi,
      "Hospitality and Domestic",
    ],
    [
      /\b(?:carpenter|plumber|electrician|welder|mechanic|bricklayer|mason|painter|tailor|artisan|technician|handyman|maintenance|fitter|operator)\b/gi,
      "Trades and Technical",
    ],
    [
      /\b(?:security\s+guard|watchman|messenger|office\s+assistant|receptionist|clerk|general\s+worker|labourer|laborer|porter|attendant|administration\s+officer|administrative\s+officer)\b/gi,
      "General and Support",
    ],
  ];

  // 1. Prioritize the job title line so org names or body words don't override the role itself.
  const titleHead = (text.split(/\r?\n/)[0] ?? text).slice(0, 140).toLowerCase();
  for (const [pattern, field] of rules) {
    pattern.lastIndex = 0;
    if (pattern.test(titleHead)) return field;
  }

  // 2. Check explicit degree/qualification phrase before general body text
  const qualMatch = text.match(
    /(?:bachelor['’]?s?|master['’]?s?|diploma|certificate|degree)\s+(?:degree\s+)?in\s+[^\n.]{5,180}/i
  );
  if (qualMatch) {
    const qualText = qualMatch[0].toLowerCase();
    for (const [pattern, field] of rules) {
      pattern.lastIndex = 0;
      if (pattern.test(qualText)) return field;
    }
  }

  // 3. Fall back to frequency scoring across the full text
  const lower = text.toLowerCase();
  let bestField: string | null = null;
  let bestCount = 0;
  for (const [pattern, field] of rules) {
    pattern.lastIndex = 0;
    const matches = lower.match(pattern);
    const count = matches ? matches.length : 0;
    if (count > bestCount) {
      bestCount = count;
      bestField = field;
    }
  }
  return bestField;
}

const SCRAPER_EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const SCRAPER_PHONE_RE = /(?:\+265|0)(?:[\s-]?\d){8,10}/g;
const SCRAPER_POSTAL_RE =
  /\b(?:P\.?\s*O\.?\s*Box|Private\s+Bag)\s+[A-Z0-9\-/]+(?:,\s*[A-Za-z\s]+)?/gi;

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
};

/**
 * Extracts minimum required years of experience from numeric ("3+ years", "1 - 2 years")
 * or worded ("three years", "at least two (2) years") text.
 */
export function extractExperienceYears(text: string | undefined | null): number | null {
  if (!text) return null;
  const normalized = text.replace(/[–—]/g, "-");

  // e.g. "1 - 2 years experience", "at least 5+ years of experience", "minimum of 3 yrs"
  const numMatch = normalized.match(
    /(?:at\s+least|minimum(?:\s+of)?|with)?\s*(\d{1,2})\s*(?:\+|(?:\s*-\s*\d{1,2}))?\s*(?:years?|yrs?)['’]?(?:\s+of)?\s+(?:relevant\s+|practical\s+|professional\s+|work\s+|technical\s+)?experienc/i
  );
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (n >= 0 && n <= 25) return n;
  }

  // e.g. "experience: 3 years" or "experience of 2+ years"
  const revNumMatch = normalized.match(
    /experienc(?:e|ing)\s*(?:of|:|for)?\s*(?:at\s+least|minimum\s+of)?\s*(\d{1,2})\s*(?:\+|(?:\s*-\s*\d{1,2}))?\s*(?:years?|yrs?)['’]?/i
  );
  if (revNumMatch) {
    const n = Number(revNumMatch[1]);
    if (n >= 0 && n <= 25) return n;
  }

  // Worded numbers: "three (3) years", "two (2) years’ experience", "at least five years of experience"
  const wordMatch = normalized.match(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen)\s*(?:\(\s*\d{1,2}\s*\))?\s*(?:years?|yrs?)['’]?(?:\s+of)?\s+(?:relevant\s+|practical\s+|professional\s+|work\s+|technical\s+)?experienc/i
  );
  if (wordMatch) {
    const n = WORD_NUMBERS[wordMatch[1].toLowerCase()];
    if (n !== undefined) return n;
  }

  const revWordMatch = normalized.match(
    /experienc(?:e|ing)\s*(?:of|:|for)?\s*(?:at\s+least|minimum\s+of)?\s*\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen)\b\s*(?:\(\s*\d{1,2}\s*\))?\s*(?:years?|yrs?)['’]?/i
  );
  if (revWordMatch) {
    const n = WORD_NUMBERS[revWordMatch[1].toLowerCase()];
    if (n !== undefined) return n;
  }

  return null;
}

export function inferEmploymentType(text: string | undefined | null): string {
  if (!text) return "Full-time";
  if (
    /\b(?:intern(?:ship)?|graduate\s+trainee|industrial\s+attachment|attach[eé]|apprentice(?:ship)?|fellow(?:ship)?)\b/i.test(
      text
    )
  ) {
    return "Internship";
  }
  if (/\bpart[\s-]time\b/i.test(text)) return "Part-time";
  if (/\b(?:contract|fixed[\s-]term|consultan(?:t|cy)|temporary)\b/i.test(text)) {
    return "Contract";
  }
  return "Full-time";
}

export function isPdfOlderThanOneMonth(
  pdfUrl: string,
  contextText?: string | null,
  now = new Date()
): boolean {
  const oneMonthMs = 30 * 24 * 60 * 60 * 1000;
  const uploadMatch = pdfUrl.match(/\/uploads\/(20\d{2})\/(\d{2})\//);
  if (uploadMatch) {
    const approxDate = new Date(
      Date.UTC(Number(uploadMatch[1]), Number(uploadMatch[2]) - 1, 28, 21, 59, 59)
    );
    if (approxDate.getTime() < now.getTime() - oneMonthMs) {
      return true;
    }
  }
  const parsed = parseDateLoose(contextText);
  if (parsed && parsed.getTime() < now.getTime() - oneMonthMs) {
    return true;
  }
  return false;
}

export function buildPdfJobDescription(
  title: string,
  company: string,
  pdfUrl: string,
  extraContext?: string | null
): string {
  const lines = [
    `Position: ${title}`,
    `Employer: ${company}`,
    "",
    "All vacancy details, minimum qualifications, responsibilities, and application instructions are provided in the official PDF notice.",
  ];
  const cleanExtra = cleanText(extraContext);
  if (cleanExtra && cleanExtra.toLowerCase() !== title.toLowerCase() && cleanExtra.length > 15) {
    lines.push("", cleanExtra);
  }
  lines.push("", `Official PDF Notice:\n${pdfUrl}`);
  return lines.join("\n");
}

export function extractClosingDeadline(text: string | undefined | null): Date | null {
  if (!text) return null;
  const match = text.match(
    /(?:closing\s+date(?:\s+of\s+receiving\s+applications)?|deadline(?:\s+on)?|listing\s+expires|expires|apply\s+before|due\s+date|not\s+later\s+than|on\s+or\s+before)\s*[:\-]?[\s\r\n]*(?:is\s+)?([^\n\r.;]{4,45})/i
  );
  if (match) {
    const parsed = parseDateLoose(match[1]);
    if (parsed) return parsed;
  }
  const byMatch = text.match(
    /\bby\s+(?:\d{1,2}(?::\d{2})?\s*(?:am|pm)\s+on\s+)?(?:(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+)?(\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?),?\s+20\d{2})/i
  );
  if (byMatch) {
    const parsed = parseDateLoose(byMatch[1]);
    if (parsed) return parsed;
  }
  return null;
}

/**
 * Extracts emails, phone numbers, postal/hand-delivery addresses, and application
 * instructions from scraped job text and formats a clean Contact & Apply block.
 */
export function formatJobDetailsWithContacts(fullText: string): {
  description: string;
  requirements: string | null;
} {
  const sectioned = fullText
    .replace(
      /\s+(?=(?:Background|About\s+the\s+Project|Position\s+Overview|Job\s+Summary|Objective\s+of\s+the\s+Assignment|Duties\s+and\s+(?:Key\s+)?Responsibilities|(?<!Duties\s+and\s+)Key\s+Responsibilities|(?<!Duties\s+and\s+)(?<!Key\s+)Responsibilities|Experience\s+and\s+Education\s+Qualification|Minimum\s+Requirements(?:\s*(?:&|and)\s*Qualifications?)?|Qualifications?\s*(?:&|and)\s*Experience|Person\s+Specification|Key\s+Competencies|Deliverables|Reporting|Duration|How\s+to\s+Apply|Method\s+of\s+Application)\b)/gi,
      "\n\n"
    )
    .replace(/For\s+the\s+latest\s+job\s+opportunities[\s\S]*$/i, "")
    .replace(/Applications\s+go\s+directly\s+to\s+the\s+employer,?\s+not\s+to\s+Malawi24\.?/gi, "")
    .trim();

  const split = splitJobDescriptionAndRequirements(sectioned);
  const emails = Array.from(
    new Set((fullText.match(SCRAPER_EMAIL_RE) ?? []).map((e) => e.toLowerCase()))
  );
  const phones = Array.from(
    new Set((fullText.match(SCRAPER_PHONE_RE) ?? []).map((p) => cleanText(p)))
  );
  const postals = Array.from(
    new Set((fullText.match(SCRAPER_POSTAL_RE) ?? []).map((a) => cleanText(a)))
  );

  const contactLines: string[] = [];
  if (emails.length > 0) contactLines.push(`Email: ${emails.join(", ")}`);
  if (phones.length > 0) contactLines.push(`Phone: ${phones.join(", ")}`);
  if (postals.length > 0) contactLines.push(`Postal / Address: ${postals.join(" | ")}`);

  const hasApplyHeading = /\b(?:how\s+to\s+apply|method\s+of\s+application|application\s+procedure)\b/i.test(
    fullText
  );
  let description = split.description;
  if (contactLines.length > 0 && !hasApplyHeading) {
    description = `${description}\n\nHow to Apply / Contact Details:\n${contactLines.join("\n")}`;
  }

  return {
    description: description.slice(0, 12000),
    requirements: split.requirements ? split.requirements.slice(0, 6000) : null,
  };
}

/**
 * Extracts structured scholarship sections (summary, eligibility, funding,
 * required documents, how to apply, country, provider) from a detail page's structured text.
 */
export function extractScholarshipDetails(fullText: string): {
  summary: string | null;
  eligibility: string | null;
  funding: string | null;
  documents: string | null;
  howToApply: string | null;
  country: string | null;
  provider: string | null;
  deadlineText: string | null;
} {
  const cleanedRaw = fullText
    .replace(/\b(?:Find Scholarships|Buy Maps|Track Investments|Enroll in Classes)\b/gi, "")
    .replace(/\bPOSTED BY MVUNGI JOB MASTER\b/gi, "")
    .replace(/^\s*\d+(?:\.\d+)?[KM]?\s+(?:Application|Shares?|Views?)\b\s*/gim, "")
    .replace(/^\s*Brief description:\s*/gim, "")
    .replace(/Applying from your country\?[\s\S]*/i, "")
    .replace(/Browse by category\s*&\s*country[\s\S]*/i, "")
    .replace(/\b(?:Editorial verification note|Frequently asked questions|Guides for this scholarship|Next steps\s*&\s*guides|Explore related programmes|Related hubs|Read next|Get deadlines like this by email|Tell us you['’]re applying|Share this scholarship|Ready to apply\?|Source and checks)\b[\s\S]*/i, "")
    .replace(/This text cannot be safely converted to a countdown\.?/gi, "")
    .replace(/Confirm amounts, exclusions and conditions on the official source\.?/gi, "")
    .replace(/This label does not establish any additional components\.?/gi, "")
    .replace(/Coverage and exclusions are set by the provider; see the full details below and on the official page\.?/gi, "")
    .replace(/Closing time and time zone are not recorded\s*[—–-]\s*check the official page\.?/gi, "")
    .replace(/The funding information below is recorded in this listing; it does not establish additional covered components\.?/gi, "")
    .replace(/Review the recorded eligibility, funding and deadline information below\.?/gi, "")
    .replace(/Confirm the current award conditions on the provider['’]s official source\.?/gi, "")
    .replace(/Always cross-check eligibility against the sponsor['’]s official site before applying(?:\s*[—–-]\s*sponsor rules can change between intakes)?\.?/gi, "")
    .replace(/Always confirm final requirements, admission timing, funding and any visa restrictions with the official provider before applying\.?/gi, "")
    .replace(/The application form is unavailable until opening\.?/gi, "")
    .replace(/No explicit document checklist is recorded here\.\s*(?:If an application is required, prepare only the materials the provider requests\.?)?/gi, "")
    .replace(/Follow the provider['’]s stated process\.[\s\S]*/gi, "")
    .replace(/Consult\s+https?:\/\/\S+\s+to confirm whether consideration is automatic[\s\S]*/gi, "")
    .replace(/Listed (?:eligibility|deadline information):[\s\S]*/gi, "")
    .replace(/Provider deadline information:[\s\S]*/gi, "")
    .trim();

  const normalized = cleanedRaw.replace(
    /\s+(?=(?:Eligibility(?:\s+Criteria)?|Who\s+can\s+apply|Target\s+group|Requirements?|What\s+(?:it|Commonwealth\s+Scholarships)\s+covers?|Scholarship\s+value|Benefits?|Funding|Required\s+Documents?|Supporting\s+Documents?|Documents?|How\s+to\s+Apply|Apply\s+(?:at|through)|Application\s+(?:instructions?|process|procedure)|Brief\s+description|Deadline|Next\s+cycle|Language|Contact|Where\s+you\s+study(?:\s*\(host\s+country\))?|Funder\s*\/\s*provider)\s*:?)/gi,
    "\n"
  );

  const lines = normalized
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const buckets = {
    summary: [] as string[],
    eligibility: [] as string[],
    funding: [] as string[],
    documents: [] as string[],
    howToApply: [] as string[],
  };

  let current: keyof typeof buckets = "summary";
  for (const line of lines) {
    if (/^(?:eligibility(?:\s+criteria)?|who\s+can\s+apply|target\s+group|criteria|requirements?|language)\b[:\s]*/i.test(line)) {
      current = "eligibility";
      const rest = line.replace(/^(?:eligibility(?:\s+criteria)?|who\s+can\s+apply|target\s+group|criteria|requirements?)\b[:\s]*/i, "").trim();
      if (rest) buckets.eligibility.push(rest);
      continue;
    }
    if (/^(?:funding|benefits?|scholarship\s+value|what\s+(?:it|commonwealth\s+scholarships)\s+covers?|award)\b[:\s]*/i.test(line)) {
      current = "funding";
      const rest = line.replace(/^(?:funding|benefits?|scholarship\s+value|what\s+(?:it|commonwealth\s+scholarships)\s+covers?|award)\b[:\s]*/i, "").trim();
      if (rest) buckets.funding.push(rest);
      continue;
    }
    if (/^(?:required\s+documents?|supporting\s+documents?|documents?)\b[:\s]*/i.test(line)) {
      current = "documents";
      const rest = line.replace(/^(?:required\s+documents?|supporting\s+documents?|documents?)\b[:\s]*/i, "").trim();
      if (rest) buckets.documents.push(rest);
      continue;
    }
    if (/^(?:how\s+to\s+apply|apply\s+(?:at|through)|contact|application\s+(?:process|instructions?|procedure))\b[:\s]*/i.test(line)) {
      current = "howToApply";
      const rest = line.replace(/^(?:how\s+to\s+apply|application\s+(?:process|instructions?|procedure))\b[:\s]*/i, "").trim();
      if (rest) buckets.howToApply.push(rest);
      continue;
    }
    if (/^(?:deadline|next\s+cycle)\b[:\s]*/i.test(line)) {
      buckets.howToApply.push(line);
      continue;
    }
    buckets[current].push(line);
  }

  const dedupeBucket = (lines: string[], maxLen: number): string | null => {
    const seenLines = new Set<string>();
    const result: string[] = [];
    for (const l of lines) {
      const cleaned = cleanText(l);
      if (!cleaned || cleaned.length < 3) continue;
      const key = cleaned.toLowerCase();
      if (seenLines.has(key)) continue;
      seenLines.add(key);
      result.push(cleaned);
    }
    const joined = result.join("\n").slice(0, maxLen).trim();
    return joined || null;
  };

  const countryMatch = normalized.match(
    /\b(?:Where\s+you\s+study(?:\s*\(host\s+country\))?|Study\s+in|Host\s+Country|Country|Location)\s*:?\s*([^\n]{2,60})/i
  );
  const rawCountry = countryMatch?.[1]
    ? countryMatch[1].split(/\b(?:Deadline|Closing|Field|Level|Employment|Salary|Provider|Host|Study|Status|Funding)\b/i)[0]
    : null;
  const inferredCountry =
    (rawCountry && rawCountry.trim().length >= 2 ? rawCountry : null) ??
    normalized.match(
      /\b(United Kingdom|UK|United States|USA|Germany|China|Japan|South Africa|Netherlands|Australia|Sweden|Norway|Finland|Belgium|Italy|Spain|Austria|Denmark|Poland|Portugal|Singapore|Malaysia|Canada|Switzerland|France|India|New Zealand|Korea|Hungary|Turkey|Turkiye|Türkiye|Ireland|Malawi)\b/i
    )?.[1] ??
    null;

  const providerMatch = normalized.match(
    /\b(?:Funder\s*\/\s*provider|Host\s+Institution\(s\)|Offered\s+by|Provider|Sponsor|University)\s*:?\s*([^\n]{3,80})/i
  );

  const deadlineMatch = normalized.match(
    /\b(?:Deadline|Next\s+cycle)\s*:\s*([^\n]{3,80})/i
  );

  let fundingText = dedupeBucket(buckets.funding, 1200);
  if (!fundingText) {
    if (/\bfully[\s-]funded\b/i.test(normalized)) fundingText = "Fully Funded";
    else if (/\bfull\s+tuition\b/i.test(normalized)) fundingText = "Full Tuition";
    else if (/\bpartial(?:ly)?\s+funded\b/i.test(normalized)) fundingText = "Partial Funding";
  }

  return {
    summary: dedupeBucket(buckets.summary, 2000),
    eligibility: dedupeBucket(buckets.eligibility, 2000),
    funding: fundingText,
    documents: dedupeBucket(buckets.documents, 1200),
    howToApply: dedupeBucket(buckets.howToApply, 2000),
    country: inferredCountry ? cleanText(inferredCountry) : null,
    provider: providerMatch ? cleanText(providerMatch[1]) : null,
    deadlineText: deadlineMatch ? cleanText(deadlineMatch[1]) : null,
  };
}
