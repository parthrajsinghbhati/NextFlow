const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const runs = await prisma.workflowRun.findMany({ include: { executions: true }, orderBy: { createdAt: 'desc' }, take: 2 });
  runs.forEach(r => console.log(r.createdAt, r.snapshotEdges ? r.snapshotEdges.length : 'null'));
}
main().catch(console.error).finally(() => prisma.$disconnect());
