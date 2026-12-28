export interface OrgLogoInfo {
  src: string;
  shortName: string;
  isDefault?: boolean;
}

const ORG_LOGO_RULES: Array<{ match: RegExp; src: string; shortName: string }> = [
  {
    match: /malawi revenue authority|\bmra\b|careers\.mra\.mw/i,
    src: "/logos/mra.png",
    shortName: "MRA",
  },
  {
    match: /\bescom\b|electricity supply corporation/i,
    src: "/logos/escom.png",
    shortName: "ESCOM",
  },
  {
    match: /\bmacra\b|malawi communications regulatory/i,
    src: "/logos/macra.png",
    shortName: "MACRA",
  },
  {
    match: /reserve bank of malawi|\brbm\b/i,
    src: "/logos/rbm.png",
    shortName: "RBM",
  },
  {
    match: /ministry of labour|ministry of education|government of malawi|\.gov\.mw\b/i,
    src: "/logos/govmw.ico",
    shortName: "GOV",
  },
];

export function getOrganisationLogo(
  company?: string | null,
  sourceUrl?: string | null
): OrgLogoInfo {
  const haystack = `${company ?? ""} ${sourceUrl ?? ""}`;
  for (const rule of ORG_LOGO_RULES) {
    if (rule.match.test(haystack)) {
      return { src: rule.src, shortName: rule.shortName, isDefault: false };
    }
  }
  const words = (company ?? "A")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : (words[0] ?? "AV").slice(0, 2).toUpperCase();
  return {
    src: "/logos/default-org.svg",
    shortName: initials || "AV",
    isDefault: true,
  };
}
