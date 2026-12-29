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
  {
    match: /\bairtel\b|airtel malawi/i,
    src: "/logos/airtel.png",
    shortName: "AIRTEL",
  },
  {
    match: /\btnm\b|telekom networks malawi/i,
    src: "/logos/tnm.png",
    shortName: "TNM",
  },
  {
    match: /\bfdh\b|fdh bank|first discount house/i,
    src: "/logos/fdh.png",
    shortName: "FDH",
  },
  {
    match: /standard bank/i,
    src: "/logos/standardbank.png",
    shortName: "SB",
  },
  {
    match: /\becobank\b/i,
    src: "/logos/ecobank.png",
    shortName: "ECO",
  },
  {
    match: /national bank of malawi|\bntb\b|\bnbm\b/i,
    src: "/logos/natbank.png",
    shortName: "NBM",
  },
  {
    match: /old mutual/i,
    src: "/logos/oldmutual.png",
    shortName: "OM",
  },
  {
    match: /\bnico\b|nico group|nico holdings/i,
    src: "/logos/nico.png",
    shortName: "NICO",
  },
  {
    match: /\bnbs bank\b|\bnbs\b/i,
    src: "/logos/nbs.png",
    shortName: "NBS",
  },
  {
    match: /\bcdh\b|cdh investment bank/i,
    src: "/logos/cdh.png",
    shortName: "CDH",
  },
  {
    match: /\bmaiic\b|malawi agricultural and industrial/i,
    src: "/logos/maiic.png",
    shortName: "MAIIC",
  },
  {
    match: /\bmtl\b|malawi telecommunications/i,
    src: "/logos/mtl.png",
    shortName: "MTL",
  },
  {
    match: /sun king|sunking/i,
    src: "/logos/sunking.png",
    shortName: "SK",
  },
  {
    match: /\bidias\b|idias corporation/i,
    src: "/logos/idias.png",
    shortName: "IDIAS",
  },
  {
    match: /press corporation|\bpcl\b/i,
    src: "/logos/presscorp.png",
    shortName: "PCL",
  },
  {
    match: /\braiply\b/i,
    src: "/logos/raiply.png",
    shortName: "RAIPLY",
  },
  {
    match: /\billovo\b/i,
    src: "/logos/illovo.png",
    shortName: "ILLOVO",
  },
  {
    match: /\bmukuru\b/i,
    src: "/logos/mukuru.png",
    shortName: "MUKURU",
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
