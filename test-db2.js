const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const runs = await prisma.workflowRun.findMany({ include: { executions: true }, orderBy: { createdAt: 'desc' }, take: 1 });
  console.log(JSON.stringify(runs[0].executions.filter(e => e.nodeType === 'cropImage'), null, 2));
}
main().catch(console.error).finally(() => prisma.$disconnect());
