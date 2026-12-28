export interface ParsedJobContent {
  metadata: Array<{ label: string; value: string }>;
  overview: string[];
  responsibilities: string[];
  requirements: string[];
  howToApply: string[];
  emails: string[];
  phones: string[];
  postalAddresses: string[];
  links: Array<{ label: string; url: string }>;
}

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_RE = /(?:\+265|0)(?:[\s-]?\d){8,10}/g;
const POSTAL_RE = /\b(?:P\.?\s*O\.?\s*Box|Private\s+Bag)\s+[A-Z0-9\-/]+(?:,\s*[A-Za-z\s]+)?/gi;
const URL_RE = /https?:\/\/[^\s)>\]"']+/gi;

const PURPOSE_HEADING_RE =
  /^(?:job\s+purpose|job\s+summary|position\s+summary|project\s+background|organization\s+overview|organisation\s+overview|program\s+and\s+position\s+overview|programme\s+and\s+position\s+overview|about\s+[a-z\s()]+|purpose|role\s+overview|about\s+the\s+role)\b[:\s]*$/i;
const RESP_HEADING_RE =
  /^(?:key\s+responsibilities|responsibilities(?:\s+and\s+duties)?|requirements\s+and\s+responsibilities|duties(?:\s+and\s+responsibilities)?|main\s+duties|role\s+summary|what\s+you['’]?ll\s+do|scope\s+of\s+work)\b[:\s]*$/i;
const REQ_HEADING_RE =
  /^(?:minimum\s+requirements?|requirements?|qualifications?(?:\s+and\s+experience)?|minimum\s+qualifications?|person\s+specification|skills\s+and\s+experience|required\s+competencies(?:\s+and\s+skills)?|key\s+competencies|competencies|who\s+we['’]?re\s+looking\s+for)\b[:\s]*$/i;
const APPLY_HEADING_RE =
  /^(?:how\s+to\s+apply|mode\s+of\s+application|application\s+(?:procedure|process|instructions)|to\s+apply|method\s+of\s+application|how\s+to\s+apply\s*\/\s*contact\s+details)\b[:\s]*$/i;

const META_LABEL_RE =
  /^(title|position|company|project|duration|organi[sz]ation|organisational\s+unit|organizational\s+unit|department|division|reporting\s+to|reports\s+to|closing\s+date|deadline|grade|salary|contract\s+type|location|duty\s+station|reference|ref(?:\s+no)?)\s*:\s*(.*)$/i;

function cleanDisplayText(text: string): string {
  return text
    .replace(/\s*(?:\[?\.\.\.\]?|…)?\s*The post\s+.+?\s+appeared first on\s+.+?\.\s*$/i, "")
    .replace(
      /^[^\n]{3,100}·\s*[^\n]{2,60}Posted\s+[A-Za-z]+\s+\d{1,2},\s+20\d{2}\s*(?:Listing\s+expires\s+[A-Za-z]+\s+\d{1,2},\s+20\d{2})?\s*/i,
      ""
    )
    .replace(
      /\s+(?=(?:Duration|Organi[sz]ation\s+Overview|Program(?:me)?\s+and\s+Position\s+Overview|Job\s+Description|Job\s+Purpose|Job\s+Summary|Requirements\s+and\s+Responsibilities|Key\s+Responsibilities|Responsibilities|Qualifications?\s*(?:&|and)\s*Experience|Minimum\s+Requirements?|Key\s+Competencies|How\s+to\s+Apply|Application\s+Procedure|Closing\s+date\s+of\s+receiving\s+applications)\b)/gi,
      "\n"
    )
    .trim();
}

const NOISE_LINE_RE =
  /^(?:home\s*»|website|key|back\s+to\s+jobs?|job\s+opportunity|free|share|whatsapp|facebook|x|twitter|linkedin|copy\s+link|copied!?|posted\s+.+|apply\s+by\s+.+|full[\s-]time|part[\s-]time|contract|internship|malawi\s+job\s+board|lilongwe|blantyre|mzuzu|zomba|malawi)$/i;
const DUPE_CONTACT_LINE_RE = /^(?:email|phone|postal\s*\/\s*address)\s*:/i;

function startsWithBullet(line: string): boolean {
  return /^[•\-*▪◦–—]\s+|^\d+[.)]\s+/.test(line);
}

function appendOrPush(list: string[], text: string, isBulletLine: boolean) {
  if (!text) return;
  if (list.length > 0 && !isBulletLine) {
    const prev = list[list.length - 1];
    if (!/[.!?:)]$/.test(prev)) {
      list[list.length - 1] = `${prev} ${text}`;
      return;
    }
  }
  if (!list.includes(text)) {
    list.push(text);
  }
}

function stripBullet(line: string): string {
  return line.replace(/^[•\-*▪◦–—\d.)]+\s*/, "").trim();
}

export function getHostname(url: string | null | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function parseJobContent(params: {
  description: string;
  requirements?: string | null;
  applyUrl?: string | null;
  sourceUrl?: string | null;
  sourceName?: string | null;
}): ParsedJobContent {
  const combinedText = cleanDisplayText(
    [params.description, params.requirements].filter(Boolean).join("\n")
  );

  const lines = combinedText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const metadata: Array<{ label: string; value: string }> = [];
  const seenMeta = new Set<string>();
  const overview: string[] = [];
  const responsibilities: string[] = [];
  const requirements: string[] = [];
  const howToApply: string[] = [];

  let section: "overview" | "resp" | "req" | "apply" = "overview";

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];

    // Check key-value metadata lines like "Organisational Unit:" with value on same or next line
    const metaMatch = rawLine.match(META_LABEL_RE);
    if (metaMatch && section === "overview") {
      const label = metaMatch[1].replace(/\s+/g, " ").trim();
      let val = metaMatch[2].trim();
      if (!val && i + 1 < lines.length && !META_LABEL_RE.test(lines[i + 1])) {
        val = lines[i + 1].trim();
        i += 1;
      }
      const key = label.toLowerCase();
      if (val && !seenMeta.has(key)) {
        seenMeta.add(key);
        metadata.push({ label, value: val });
      }
      continue;
    }

    if (PURPOSE_HEADING_RE.test(rawLine)) {
      section = "overview";
      continue;
    }
    if (RESP_HEADING_RE.test(rawLine)) {
      section = "resp";
      continue;
    }
    if (REQ_HEADING_RE.test(rawLine)) {
      section = "req";
      continue;
    }
    if (APPLY_HEADING_RE.test(rawLine)) {
      section = "apply";
      continue;
    }

    if (/^minimum\s+requirements?\s*:/i.test(rawLine)) {
      section = "req";
      const rest = rawLine.replace(/^minimum\s+requirements?\s*:/i, "").trim();
      if (rest) requirements.push(stripBullet(rest));
      continue;
    }
    if (/^(?:key\s+)?responsibilities\s*:/i.test(rawLine)) {
      section = "resp";
      const rest = rawLine
        .replace(/^(?:key\s+)?responsibilities\s*:/i, "")
        .trim();
      if (rest) responsibilities.push(stripBullet(rest));
      continue;
    }
    if (/^how\s+to\s+apply\s*:/i.test(rawLine)) {
      section = "apply";
      const rest = rawLine.replace(/^how\s+to\s+apply\s*:/i, "").trim();
      if (rest) howToApply.push(stripBullet(rest));
      continue;
    }

    const isBullet = startsWithBullet(rawLine);
    const cleaned = stripBullet(rawLine);
    if (!cleaned) continue;

    if (
      NOISE_LINE_RE.test(cleaned) ||
      DUPE_CONTACT_LINE_RE.test(cleaned) ||
      (section === "overview" &&
        overview.length === 0 &&
        cleaned === cleaned.toUpperCase() &&
        cleaned.length <= 90 &&
        !/\b(?:VACANCY|ANNOUNCEMENT|PURPOSE|SUMMARY)\b/.test(cleaned)) ||
      (section === "overview" &&
        isBullet &&
        /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},\s+20\d{2}/i.test(
          cleaned
        )) ||
      (section === "overview" && isBullet && cleaned.length < 25)
    ) {
      continue;
    }

    if (/^(?:closing\s+date\s+of\s+receiving\s+applications|deadline\s+on)\b/i.test(cleaned)) {
      section = "apply";
    }

    if (section === "resp") {
      appendOrPush(responsibilities, cleaned, isBullet);
    } else if (section === "req") {
      appendOrPush(requirements, cleaned, isBullet);
    } else if (section === "apply") {
      appendOrPush(howToApply, cleaned, isBullet);
    } else {
      appendOrPush(overview, cleaned, isBullet);
    }
  }

  const emailMatches = combinedText.match(EMAIL_RE) ?? [];
  const emails = Array.from(
    new Set(emailMatches.map((e) => e.toLowerCase()))
  );

  const linkMap = new Map<string, string>();
  if (params.applyUrl) {
    linkMap.set(params.applyUrl, "Application Link");
  }
  if (params.sourceUrl && params.sourceUrl !== params.applyUrl) {
    linkMap.set(
      params.sourceUrl,
      params.sourceName
        ? `Original Post on ${params.sourceName}`
        : `Original Post (${getHostname(params.sourceUrl)})`
    );
  } else if (params.sourceUrl && params.sourceName) {
    linkMap.set(params.sourceUrl, `Apply / View on ${params.sourceName}`);
  }

  const textUrls = combinedText.match(URL_RE) ?? [];
  for (const raw of textUrls) {
    const cleanUrl = raw.replace(/[.,;!?]+$/, "");
    if (!linkMap.has(cleanUrl)) {
      const host = getHostname(cleanUrl);
      linkMap.set(cleanUrl, host ? `External Link (${host})` : "Related Link");
    }
  }

  const links = Array.from(linkMap.entries()).map(([url, label]) => ({
    label,
    url,
  }));

  const phoneMatches = combinedText.match(PHONE_RE) ?? [];
  const phones = Array.from(
    new Set(phoneMatches.map((p) => p.replace(/\s+/g, " ").trim()))
  );

  const postalMatches = combinedText.match(POSTAL_RE) ?? [];
  const postalAddresses = Array.from(
    new Set(postalMatches.map((a) => a.replace(/\s+/g, " ").trim()))
  );

  return {
    metadata,
    overview,
    responsibilities,
    requirements,
    howToApply,
    emails,
    phones,
    postalAddresses,
    links,
  };
}
