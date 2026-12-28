import { scrapeCareerAdMw } from "./careeradmw";
import { scrapeCareersMw } from "./careersmw";
import { scrapeMinistryOfEducationScholarships } from "./education-scholarships";
import { scrapeEscomVacancies } from "./escom";
import { scrapeJobSearchMalawi } from "./jobsearchmalawi";
import { scrapeMinistryOfLabour } from "./labour";
import { scrapeMacraVacancies } from "./macra";
import { scrapeMraCareers } from "./mra";
import { scrapeMvungi } from "./mvungi";
import { scrapeMyJobo } from "./myjobo";
import { scrapeOpportunitiesForAfricans } from "./opportunitiesforafricans";
import { scrapeRbmVacancies } from "./rbm";
import { scrapeScholars4Dev } from "./scholars4dev";
import { scrapeScholarshipsForAfricans } from "./scholarshipsforafricans";
import { scrapeScholarWing } from "./scholarwing";
import { SiteScraper } from "./utils";

export const SCRAPER_REGISTRY: Record<string, SiteScraper> = {
  "https://careeradmw.com/jobs": scrapeCareerAdMw,
  "https://careersmw.com/": scrapeCareersMw,
  "https://jobsearchmalawi.com/?post_type=job_listing": scrapeJobSearchMalawi,
  "https://www.mvungi.com/": scrapeMvungi,
  "https://www.myjobo.com/": scrapeMyJobo,
  "https://www.labour.gov.mw/": scrapeMinistryOfLabour,
  "https://careers.mra.mw/Home/Index": scrapeMraCareers,
  "https://www.escom.mw/vacancy/vacancies/": scrapeEscomVacancies,
  "https://www.escom.mw/vacancies/": scrapeEscomVacancies,
  "https://www.rbm.mw/MediaCenter/Vacancies": scrapeRbmVacancies,
  "https://macra.mw/available-vacancies/": scrapeMacraVacancies,
  "https://education.gov.mw/opportunities/scholarship?status=all":
    scrapeMinistryOfEducationScholarships,
  "https://www.opportunitiesforafricans.com/category/malawi/":
    scrapeOpportunitiesForAfricans,
  "https://www.scholars4dev.com/tag/scholarships-for-malawians/":
    scrapeScholars4Dev,
  "https://scholarshipsforafricans.com/scholarships/malawi":
    scrapeScholarshipsForAfricans,
  "https://scholarwing.com/fully-funded-scholarships-malawi-students/":
    scrapeScholarWing,
};
