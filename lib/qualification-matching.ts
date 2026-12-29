export interface QualificationLinkRule {
  pattern: RegExp;
  relatedFields: string[];
  keywords: string[];
}

/**
 * Maps user qualifications, programmes, and career fields to related job fields
 * and role keywords so job matching and search find all relevant openings.
 */
export const QUALIFICATION_LINK_RULES: QualificationLinkRule[] = [
  {
    pattern: /\b(?:ict|it\b|computer|software|tech|stem|data|network|cyber|information\s+system|information\s+tech)/i,
    relatedFields: [
      "ICT and Computer Science",
      "Engineering",
      "Computer Engineering",
      "Information Technology",
      "Mathematics and Statistics",
    ],
    keywords: [
      "software",
      "developer",
      "programmer",
      "ict",
      "computer",
      "systems administrator",
      "systems engineer",
      "network",
      "cyber",
      "devops",
      "it officer",
      "it support",
      "data entry",
      "data analyst",
      "data analysis",
      "data engineer",
      "data science",
      "data management",
      "database",
      "web developer",
      "business analyst",
      "monitoring and evaluation",
      "helpdesk",
      "technical support",
      "techops",
      "echannels",
      "coremis",
    ],
  },
  {
    pattern: /\b(?:business\s+admin|commerce|bba|mba|management|entrepreneur|economics|public\s+admin)/i,
    relatedFields: [
      "Business and Management",
      "Business Administration",
      "General and Support",
      "Accounting and Finance",
      "Banking and Insurance",
      "Marketing and Communications",
      "Human Resource Management",
      "Procurement and Logistics",
    ],
    keywords: [
      "business administration",
      "administration",
      "administrative",
      "administrator",
      "business development",
      "operations manager",
      "office manager",
      "project coordinator",
      "program officer",
      "bba",
      "mba",
      "management",
      "operations",
      "executive",
    ],
  },
  {
    pattern: /\b(?:account|finance|acca|cima|cpa|audit|tax|bank|economics)/i,
    relatedFields: [
      "Accounting and Finance",
      "Business Administration",
      "Law",
    ],
    keywords: [
      "accountant",
      "accounting",
      "finance",
      "financial",
      "auditor",
      "audit",
      "tax",
      "payroll",
      "budget",
      "treasury",
      "credit",
      "loan officer",
      "debt recovery",
      "acca",
      "cima",
    ],
  },
  {
    pattern: /\b(?:human\s+resources?|hr\b|industrial\s+relations|people\s+operations)/i,
    relatedFields: [
      "Human Resource Management",
      "General and Support",
      "Business Administration",
    ],
    keywords: [
      "human resource",
      "human resources",
      "hr",
      "recruitment",
      "talent",
      "people operations",
      "training",
      "payroll",
      "industrial relations",
    ],
  },
  {
    pattern: /\b(?:procure|supply\s+chain|logistic|cips|stores|warehous)/i,
    relatedFields: [
      "Procurement and Logistics",
      "Transport and Logistics",
      "Business Administration",
    ],
    keywords: [
      "procurement",
      "supply chain",
      "logistics",
      "purchasing",
      "stores",
      "warehouse",
      "inventory",
      "cips",
    ],
  },
  {
    pattern: /\b(?:market|sales|comm|public\s+relations|journalism|media|brand)/i,
    relatedFields: [
      "Marketing and Communications",
      "Business Administration",
    ],
    keywords: [
      "marketing",
      "sales",
      "communications",
      "brand",
      "digital",
      "social media",
      "public relations",
      "business development",
      "commercial",
      "merchandiser",
    ],
  },
  {
    pattern: /\b(?:nurs|medic|health|clinic|pharmac|lab|public\s+health|nutrition|mbbs|doctor)/i,
    relatedFields: [
      "Medicine and Health",
      "Nursing and Midwifery",
      "Medicine and Clinical Sciences",
      "Pharmacy and Laboratory",
      "Public Health",
      "Food Security and Nutrition (FSN)",
    ],
    keywords: [
      "nurse",
      "midwife",
      "clinical officer",
      "medical",
      "doctor",
      "pharmacy",
      "pharmacist",
      "laboratory",
      "public health",
      "nutrition",
      "caregiver",
      "monitoring and evaluation",
    ],
  },
  {
    pattern: /\b(?:engineer|civil|electrical|mechanical|architect|quantity\s+survey|land\s+survey|land\s+admin|land\s+economy|real\s+estate|built\s+environment|construction|artisan|trade|technic)/i,
    relatedFields: [
      "Engineering",
      "Civil Engineering",
      "Electrical Engineering",
      "Mechanical Engineering",
      "Construction and Built Environment",
      "Trades and Technical",
      "ICT and Computer Science",
    ],
    keywords: [
      "engineer",
      "engineering",
      "civil",
      "electrical",
      "mechanical",
      "quantity surveyor",
      "land surveyor",
      "land administration",
      "land economy",
      "land registrar",
      "real estate",
      "architect",
      "technician",
      "maintenance",
      "electrician",
      "plumber",
      "mechanic",
    ],
  },
  {
    pattern: /\b(?:law|legal|llb|advocate|compliance|paralegal)/i,
    relatedFields: ["Law", "Accounting and Finance"],
    keywords: [
      "lawyer",
      "legal",
      "advocate",
      "paralegal",
      "compliance",
      "governance",
      "risk",
      "company secretary",
    ],
  },
  {
    pattern: /\b(?:educat|teach|lectur|pedagog|curriculum)/i,
    relatedFields: ["Education"],
    keywords: [
      "teacher",
      "lecturer",
      "education",
      "tutor",
      "headteacher",
      "professor",
      "trainer",
    ],
  },
  {
    pattern: /\b(?:agric|agronom|livestock|veterinar|forest|fisheries|environ|natural\s+resources|food\s+security|livelihood|humanitarian|social\s+science|development\s+studies)/i,
    relatedFields: [
      "Agriculture and Natural Resources",
      "Agriculture",
      "Food Security and Nutrition (FSN)",
      "Social Sciences and Development",
      "Environmental Management",
      "Veterinary and Fisheries",
      "Water and Sanitation",
    ],
    keywords: [
      "agriculture",
      "agricultural",
      "agronomy",
      "agronomist",
      "livestock",
      "veterinary",
      "forestry",
      "irrigation",
      "field officer",
      "food security",
      "livelihoods",
      "humanitarian",
      "resilience",
      "monitoring and evaluation",
      "program officer",
    ],
  },
  {
    pattern: /\b(?:driv|psv|hgv|code\s*[a-z0-9]+|transport|courier|fleet|chauffeur|forklift)/i,
    relatedFields: ["Transport and Logistics", "Procurement and Logistics", "General and Support"],
    keywords: [
      "driver",
      "chauffeur",
      "transport",
      "courier",
      "rider",
      "delivery",
      "truck",
      "fleet",
      "forklift",
      "logistics",
    ],
  },
];

export function resolveQualificationLinks(inputs: Array<string | null | undefined>): {
  relatedFields: Set<string>;
  keywords: Set<string>;
} {
  const relatedFields = new Set<string>();
  const keywords = new Set<string>();
  const combined = inputs.filter(Boolean).join(" ").trim();
  if (!combined) return { relatedFields, keywords };

  for (const rule of QUALIFICATION_LINK_RULES) {
    if (rule.pattern.test(combined)) {
      for (const f of rule.relatedFields) relatedFields.add(f);
      for (const k of rule.keywords) keywords.add(k);
    }
  }
  return { relatedFields, keywords };
}
