# Aven — Malawi Jobs & Scholarships

Aven is a mobile-first web and Android (Capacitor) platform that aggregates, cleans, deduplicates, and matches verified Malawi job vacancies and local/international scholarships to each user's qualifications, licence class, skills, and district.

## Features

- **Qualification & Keyword Matching**: Matches listings against user qualifications (`JCE`, `MSCE`, `Certificate`, `Diploma`, `Bachelors`, `Masters`, `PhD`), driving licence classes, skills, and preferred districts.
- **Automated Scrapers & Deduplication**: Scheduled and on-demand scrapers across Malawi job boards, government portals, major employers, and international scholarship directories, with pattern-recognition deduplication that prioritizes original employer postings and removes expired deadlines.
- **Authentication & Security**: Powered by Better Auth (`better-auth`) with email/password sign-in, optional Email OTP 2FA, profile picture compression, and role-based admin access.
- **Push Notifications & Saved Alerts**: Web and Capacitor Android push notifications for new matching roles and closing-soon saved listings.
- **Admin Dashboard**: Manage jobs, scholarships, scraper sources, users, reports, audit logs, and cron schedules, with source/level/status filtering and CSV export.

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack) + React + TypeScript + Tailwind CSS
- **Database**: Neon Postgres + Prisma ORM (`@prisma/client` / `@prisma/adapter-neon`)
- **Auth**: Better Auth (`better-auth`) + Nodemailer SMTP
- **Mobile**: Capacitor (`@capacitor/core`, `@capacitor/android`, `@capacitor/push-notifications`) with GitHub Actions APK build

## Getting Started

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   Copy `.env.example` to `.env` and fill in your `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `CRON_SECRET`, and SMTP credentials (`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`).

3. **Push database schema & generate Prisma client**

   ```bash
   npm run db:generate
   npm run db:push
   ```

4. **Run the development server**

   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start the Next.js development server
- `npm run build` — Generate Prisma client and build for production
- `npm run start` — Start the production server
- `npm run lint` — Run ESLint
- `npm run cap:sync` — Sync web build with Capacitor Android project

## License

This project is licensed under the [MIT License](LICENSE).
