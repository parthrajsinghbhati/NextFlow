const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const workflows = await prisma.workflow.findMany({ orderBy: { updatedAt: 'desc' }, take: 1 });
  console.log(JSON.stringify(workflows[0], null, 2));
}
main().catch(console.error).finally(() => prisma.$disconnect());
