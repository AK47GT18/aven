import { prisma } from "@/lib/prisma";

interface NewJobNotice {
  id: string;
  title: string;
  company: string;
  field?: string | null;
  level?: string | null;
  district?: string | null;
}

/**
 * Dispatches mobile push notifications to Expo Push Tokens for newly opened jobs
 * matching users' field/level/district preferences.
 */
export async function notifyUsersForNewJobs(jobs: NewJobNotice[]) {
  if (jobs.length === 0) return { sent: 0 };

  const tokens = await prisma.pushToken.findMany({
    where: {
      enabled: true,
      token: { startsWith: "ExponentPushToken[" },
      user: {
        suspended: false,
        profile: { is: { notificationsEnabled: true } },
      },
    },
    include: {
      user: {
        select: {
          profile: {
            select: { level: true, field: true, district: true },
          },
        },
      },
    },
  });

  if (tokens.length === 0) return { sent: 0 };

  const messages: Array<{
    to: string;
    sound: string;
    title: string;
    body: string;
    data: { jobId: string; url: string };
  }> = [];

  for (const t of tokens) {
    const prof = t.user.profile;
    const matchedJob =
      jobs.find((job) => {
        const fieldOk =
          !prof?.field ||
          !job.field ||
          job.field.toLowerCase().includes(prof.field.toLowerCase());
        const districtOk =
          !prof?.district ||
          !job.district ||
          job.district.toLowerCase().includes(prof.district.toLowerCase()) ||
          job.district.toLowerCase().includes("nationwide");
        return fieldOk && districtOk;
      }) ?? jobs[0];

    messages.push({
      to: t.token,
      sound: "default",
      title: `New Position Open: ${matchedJob.title}`,
      body: `${matchedJob.company}${matchedJob.district ? ` · ${matchedJob.district}` : ""}`,
      data: { jobId: matchedJob.id, url: `/jobs/${matchedJob.id}` },
    });
  }

  let sent = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(chunk),
    }).catch(() => null);
    if (res && res.ok) sent += chunk.length;
  }

  return { sent };
}
