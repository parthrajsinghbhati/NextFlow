const workflowId = "fa9085bc-c261-43fd-a302-c8d2af516245"; // from db
const data = {
  name: "Updated Name",
  nodes: [{ id: "test", type: "text", position: { x: 0, y: 0 }, data: { text: "hello" } }],
  edges: []
};

// We will test the Prisma update directly just to see if it works
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const res = await prisma.workflow.update({
    where: { id: workflowId },
    data: {
      name: data.name,
      nodes: data.nodes,
      edges: data.edges
    }
  });
  console.log(res);
}

main().catch(console.error).finally(() => prisma.$disconnect());
