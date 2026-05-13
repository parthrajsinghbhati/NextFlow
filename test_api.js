const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const workflows = await prisma.workflow.findMany();
  console.log("Workflows:", JSON.stringify(workflows, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
