import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ExpoPushMessage, sendExpoPushMessages } from "@/lib/notifications";

export const maxDuration = 300;

function daysUntil(target: Date, now: Date): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.ceil((target.getTime() - now.getTime()) / msPerDay);
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const messages: ExpoPushMessage[] = [];

  // 1. Saved item deadline reminders:
  //    Jobs: 7 and 2 days before
  //    Scholarships: 30 and 7 days before
  const savedItems = await prisma.savedItem.findMany({
    where: {
      user: {
        profile: { notificationsEnabled: true },
        pushTokens: { some: { enabled: true } },
      },
    },
    include: {
      user: { include: { pushTokens: { where: { enabled: true } } } },
      job: { select: { id: true, title: true, company: true, deadline: true } },
      scholarship: { select: { id: true, title: true, deadline: true } },
    },
  });

  for (const item of savedItems) {
    const tokens = item.user.pushTokens.map((t) => t.token);
    if (tokens.length === 0) continue;

    if (item.itemType === "job" && item.job?.deadline) {
      const days = daysUntil(item.job.deadline, now);
      if (days === 7 || days === 2) {
        for (const to of tokens) {
          messages.push({
            to,
            title: `Job closes in ${days} days`,
            body: `${item.job.title} at ${item.job.company}`,
            data: { type: "job", id: item.job.id },
          });
        }
      }
    }

    if (item.itemType === "scholarship" && item.scholarship?.deadline) {
      const days = daysUntil(item.scholarship.deadline, now);
      if (days === 30 || days === 7) {
        for (const to of tokens) {
          messages.push({
            to,
            title: `Scholarship closes in ${days} days`,
            body: item.scholarship.title,
            data: { type: "scholarship", id: item.scholarship.id },
          });
        }
      }
    }
  }

  // 2. New match alerts for jobs & scholarships posted in the last 24h
  const [recentJobs, recentScholarships, levelRows, careerFields] =
    await Promise.all([
      prisma.job.findMany({
        where: { status: "approved", isDuplicate: false, createdAt: { gte: yesterday } },
        take: 50,
      }),
      prisma.scholarship.findMany({
        where: { status: "approved", isDuplicate: false, createdAt: { gte: yesterday } },
        take: 50,
      }),
      prisma.qualificationLevel.findMany({ orderBy: { rank: "asc" } }),
      prisma.careerField.findMany({ select: { name: true, relatedFields: true } }),
    ]);

  const rankMap = new Map(levelRows.map((l) => [l.name, l.rank]));
  const relatedMap = new Map(
    careerFields.map((f) => [f.name.toLowerCase(), f.relatedFields.map((r) => r.toLowerCase())])
  );

  if (recentJobs.length > 0 || recentScholarships.length > 0) {
    const users = await prisma.user.findMany({
      where: {
        profile: { notificationsEnabled: true },
        pushTokens: { some: { enabled: true } },
      },
      include: {
        profile: true,
        pushTokens: { where: { enabled: true } },
      },
    });

    for (const user of users) {
      const prof = user.profile;
      if (!prof || (!prof.level && !prof.field && !prof.district)) continue;

      const userRank = prof.level ? (rankMap.get(prof.level) ?? 0) : 0;
      const userFieldLower = prof.field?.toLowerCase() ?? "";
      const relatedSet = new Set(relatedMap.get(userFieldLower) ?? []);

      const jobMatch = recentJobs.find((job) => {
        const levelOk = !prof.level || !job.level || job.level === prof.level;
        const fieldOk =
          !prof.field ||
          !job.field ||
          job.field.toLowerCase() === userFieldLower ||
          relatedSet.has(job.field.toLowerCase());
        const districtOk =
          !prof.district ||
          !job.district ||
          job.district === "Nationwide / Remote" ||
          job.district.toLowerCase() === prof.district.toLowerCase();
        return levelOk && fieldOk && districtOk;
      });

      if (jobMatch) {
        for (const t of user.pushTokens) {
          messages.push({
            to: t.token,
            title: "New matching job in Malawi",
            body: `${jobMatch.title} at ${jobMatch.company}`,
            data: { type: "job", id: jobMatch.id },
          });
        }
      }

      const schMatch = recentScholarships.find((sch) => {
        const levelOk =
          !prof.level ||
          sch.levels.some((lvl) => {
            const lvlRank = rankMap.get(lvl) ?? 0;
            return lvlRank >= userRank && lvlRank <= userRank + 1;
          });
        if (!levelOk) return false;
        if (!prof.field) return true;
        if (!sch.fields || sch.fields.length === 0) return false;
        return sch.fields.some(
          (f) =>
            f.toLowerCase() === userFieldLower ||
            relatedSet.has(f.toLowerCase())
        );
      });

      if (schMatch) {
        for (const t of user.pushTokens) {
          messages.push({
            to: t.token,
            title: `New ${prof.field ?? ""} scholarship`.trim(),
            body: schMatch.title,
            data: { type: "scholarship", id: schMatch.id },
          });
        }
      }
    }
  }

  const result = await sendExpoPushMessages(messages);
  return NextResponse.json({
    queued: messages.length,
    sent: result.sent,
  });
}
