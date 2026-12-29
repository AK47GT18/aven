import { scrapeCareerAdMw } from "./careeradmw";
import { scrapeCareersMw } from "./careersmw";
import { scrapeMinistryOfEducationScholarships } from "./education-scholarships";
import { scrapeEscomVacancies } from "./escom";
import { scrapeJobSearchMalawi } from "./jobsearchmalawi";
import { scrapeMinistryOfLabour } from "./labour";
import { scrapeMacraVacancies } from "./macra";
import { scrapeMaiicVacancies } from "./maiic";
import { scrapeMalawi24Jobs } from "./malawi24";
import {
  scrapeEdfCareers,
  scrapeIdiasCareers,
  scrapeMtlCareers,
  scrapeRaiplyCareers,
} from "./malawi-employers";
import { scrapeMraCareers } from "./mra";
import { scrapeMvungi } from "./mvungi";
import { scrapeMyJobo } from "./myjobo";
import { scrapeOpportunitiesForAfricans } from "./opportunitiesforafricans";
import { scrapeRbmVacancies } from "./rbm";
import { scrapeScholars4Dev } from "./scholars4dev";
import { scrapeScholarshipsForAfricans } from "./scholarshipsforafricans";
import { scrapeScholarWing } from "./scholarwing";
import { scrapeStandardBankMalawi } from "./standardbank";
import { scrapeSunKingMalawi } from "./sunking";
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
  "https://malawi24.com/marketplace/jobs/": scrapeMalawi24Jobs,
  "https://malawi24.com/vacancies/": scrapeMalawi24Jobs,
  "https://api.smartrecruiters.com/v1/companies/StandardBankGroup/postings?q=Malawi&limit=30":
    scrapeStandardBankMalawi,
  "https://sunking.pinpointhq.com/postings.json": scrapeSunKingMalawi,
  "https://maiicjobs.mcidirecthire.com/Vacancy": scrapeMaiicVacancies,
  "https://www.idias.mw/company/careers": scrapeIdiasCareers,
  "https://www.edf.mw/careers/": scrapeEdfCareers,
  "https://www.raiplymalawi.com/careers/": scrapeRaiplyCareers,
  "https://www.mtl.mw/careers/": scrapeMtlCareers,
};
