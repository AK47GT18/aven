export const MALAWI_DISTRICTS = [
  "Balaka",
  "Blantyre",
  "Chikwawa",
  "Chiradzulu",
  "Chitipa",
  "Dedza",
  "Dowa",
  "Karonga",
  "Kasungu",
  "Likoma",
  "Lilongwe",
  "Machinga",
  "Mangochi",
  "Mchinji",
  "Mulanje",
  "Mwanza",
  "Mzimba",
  "Mzuzu",
  "Neno",
  "Nkhata Bay",
  "Nkhotakota",
  "Nsanje",
  "Ntcheu",
  "Ntchisi",
  "Phalombe",
  "Rumphi",
  "Salima",
  "Thyolo",
  "Zomba",
  "Nationwide / Remote",
] as const;

export const JOB_CLOSING_SOON_DAYS = 7;
export const SCHOLARSHIP_CLOSING_SOON_DAYS = 7;

export function isClosingSoon(
  deadline: Date | null | undefined,
  daysThreshold = JOB_CLOSING_SOON_DAYS
): boolean {
  if (!deadline) return false;
  const now = Date.now();
  const diffMs = deadline.getTime() - now;
  return diffMs > 0 && diffMs <= daysThreshold * 24 * 60 * 60 * 1000;
}
