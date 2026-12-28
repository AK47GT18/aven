import "dotenv/config";
import { prisma } from "../lib/prisma";

async function main() {
  const result = await prisma.source.updateMany({
    data: {
      isApproved: true,
      enabled: true,
    },
  });
  console.log(`Approved and enabled ${result.count} sources.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
