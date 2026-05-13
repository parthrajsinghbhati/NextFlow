const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const user = await prisma.user.findFirst();
  const wf = await prisma.workflow.findFirst({ where: { userId: user.id } });
  
  const nodes = [{ id: 'n1', type: 'text', position: { x: 0, y: 0 }, data: { output: 'hello' } }];
  const edges = [{ id: 'e1', source: 'n1', target: 'n2' }];
  
  const run = await prisma.workflowRun.create({
    data: {
      workflowId: wf.id,
      status: 'completed',
      snapshotNodes: nodes,
      snapshotEdges: edges,
    }
  });
  console.log('Created run with edges:', run.id);
}
main().catch(console.error).finally(() => prisma.$disconnect());
