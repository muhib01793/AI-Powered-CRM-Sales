/**
 * Seeds synthetic demo data. Safe to run more than once: it exits early when
 * leads already exist. All names, emails and figures are fictional.
 *
 * Demo accounts (passwords come from env; defaults are for local use only):
 *   admin@example.com   (Admin)
 *   alex@example.com    (Sales rep)
 *   jordan@example.com  (Sales rep)
 */
import { ActivityType, DealStage, LeadPriority, LeadSource, LeadStatus, PrismaClient, Role, TaskStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = (n: number) => new Date(Date.now() + n * DAY);

async function main() {
  if ((await prisma.lead.count()) > 0) {
    console.log('Seed skipped: demo data already present.');
    return;
  }

  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe123!';
  const repPassword = process.env.SEED_REP_PASSWORD ?? 'ChangeMe123!';

  const [adminHash, repHash] = await Promise.all([
    bcrypt.hash(adminPassword, 12),
    bcrypt.hash(repPassword, 12),
  ]);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: { email: 'admin@example.com', name: 'Casey Admin', role: Role.ADMIN, passwordHash: adminHash },
  });
  const alex = await prisma.user.upsert({
    where: { email: 'alex@example.com' },
    update: {},
    create: { email: 'alex@example.com', name: 'Alex Rep', role: Role.SALES_REP, passwordHash: repHash },
  });
  const jordan = await prisma.user.upsert({
    where: { email: 'jordan@example.com' },
    update: {},
    create: { email: 'jordan@example.com', name: 'Jordan Rep', role: Role.SALES_REP, passwordHash: repHash },
  });

  const northwind = await prisma.company.create({
    data: { name: 'Northwind Logistics', website: 'https://northwind.example', industry: 'Logistics' },
  });
  const bluebird = await prisma.company.create({
    data: { name: 'Bluebird Health', website: 'https://bluebird.example', industry: 'Healthcare' },
  });
  const acme = await prisma.company.create({
    data: { name: 'Acme Retail', website: 'https://acme.example', industry: 'Retail' },
  });

  const maya = await prisma.contact.create({
    data: { name: 'Maya Patel', email: 'maya@northwind.example', phone: '+1 555 0101', companyId: northwind.id },
  });
  const omar = await prisma.contact.create({
    data: { name: 'Omar Haddad', email: 'omar@bluebird.example', phone: '+1 555 0102', companyId: bluebird.id },
  });
  await prisma.contact.create({
    data: { name: 'Lena Fischer', email: 'lena@acme.example', companyId: acme.id },
  });

  const leadDefs: {
    name: string;
    email?: string;
    phone?: string;
    source: LeadSource;
    status: LeadStatus;
    priority: LeadPriority;
    notes: string;
    owner: typeof alex;
    company?: typeof northwind;
    contact?: typeof maya;
  }[] = [
    {
      name: 'Maya Patel', email: 'maya@northwind.example', phone: '+1 555 0101', source: LeadSource.REFERRAL,
      status: LeadStatus.QUALIFIED, priority: LeadPriority.HIGH,
      notes: 'Runs three regional warehouses. Asked for a route-optimisation demo. Budget owner is the COO.',
      owner: alex, company: northwind, contact: maya,
    },
    {
      name: 'Omar Haddad', email: 'omar@bluebird.example', source: LeadSource.WEBSITE, status: LeadStatus.CONTACTED,
      priority: LeadPriority.MEDIUM, notes: 'Downloaded the compliance checklist. Wants to compare two packages.',
      owner: alex, company: bluebird, contact: omar,
    },
    {
      name: 'Lena Fischer', email: 'lena@acme.example', source: LeadSource.SOCIAL_MEDIA, status: LeadStatus.NEW,
      priority: LeadPriority.LOW, notes: 'Replied to a LinkedIn post. No call yet.', owner: jordan, company: acme,
    },
    {
      name: 'Samir Khan', phone: '+1 555 0144', source: LeadSource.WEBSITE, status: LeadStatus.NEW,
      priority: LeadPriority.MEDIUM, notes: 'Filled in the contact form. Interested in a small team plan.', owner: jordan,
    },
    {
      name: 'Priya Nair', email: 'priya@example.test', source: LeadSource.REFERRAL, status: LeadStatus.CONVERTED,
      priority: LeadPriority.HIGH, notes: 'Signed the annual contract last quarter.', owner: alex,
    },
    {
      name: 'Tom Brooks', email: 'tom@example.test', source: LeadSource.OTHER, status: LeadStatus.LOST,
      priority: LeadPriority.LOW, notes: 'Chose a competitor on price.', owner: jordan,
    },
  ];

  const leads: Record<string, { id: string }> = {};
  for (const def of leadDefs) {
    const { owner, company, contact, ...data } = def;
    leads[def.name] = await prisma.lead.create({
      data: { ...data, ownerId: owner.id, companyId: company?.id, contactId: contact?.id },
    });
  }

  // Deals: every deal links to a lead, as the brief requires.
  const deal1 = await prisma.deal.create({
    data: {
      title: 'Route optimisation licence',
      value: '48000.00',
      stage: DealStage.PROPOSAL,
      expectedCloseDate: daysFromNow(30),
      leadId: leads['Maya Patel'].id,
      companyId: northwind.id,
      contactId: maya.id,
      ownerId: alex.id,
    },
  });
  const deal2 = await prisma.deal.create({
    data: {
      title: 'Compliance package',
      value: '22000.00',
      stage: DealStage.IN_DISCUSSION,
      expectedCloseDate: daysFromNow(60),
      leadId: leads['Omar Haddad'].id,
      companyId: bluebird.id,
      contactId: omar.id,
      ownerId: alex.id,
    },
  });
  const deal3 = await prisma.deal.create({
    data: {
      title: 'Annual support contract',
      value: '15000.00',
      stage: DealStage.WON,
      closedAt: daysFromNow(-5),
      leadId: leads['Priya Nair'].id,
      ownerId: alex.id,
    },
  });
  await prisma.dealStageHistory.createMany({
    data: [
      { dealId: deal1.id, fromStage: null, toStage: DealStage.NEW_OPPORTUNITY, changedById: alex.id },
      { dealId: deal1.id, fromStage: DealStage.NEW_OPPORTUNITY, toStage: DealStage.PROPOSAL, changedById: alex.id },
      { dealId: deal2.id, fromStage: null, toStage: DealStage.IN_DISCUSSION, changedById: alex.id },
      { dealId: deal3.id, fromStage: null, toStage: DealStage.NEW_OPPORTUNITY, changedById: alex.id },
      { dealId: deal3.id, fromStage: DealStage.NEW_OPPORTUNITY, toStage: DealStage.WON, changedById: alex.id },
    ],
  });

  await prisma.activity.createMany({
    data: [
      {
        type: ActivityType.CALL, body: 'Discovery call. Main pain point is late deliveries in the north region.',
        leadId: leads['Maya Patel'].id, authorId: alex.id,
      },
      {
        type: ActivityType.EMAIL, body: 'Sent the pricing overview. Awaiting feedback from the COO.',
        leadId: leads['Maya Patel'].id, dealId: deal1.id, authorId: alex.id,
      },
      {
        type: ActivityType.MEETING, body: 'Compliance walkthrough scheduled; agenda shared.',
        leadId: leads['Omar Haddad'].id, dealId: deal2.id, authorId: alex.id,
      },
    ],
  });

  await prisma.task.createMany({
    data: [
      {
        title: 'Send demo invite to Maya Patel', dueDate: daysFromNow(-1), status: TaskStatus.PENDING,
        assigneeId: alex.id, leadId: leads['Maya Patel'].id,
      },
      {
        title: 'Follow up on compliance package', dueDate: daysFromNow(3), status: TaskStatus.PENDING,
        assigneeId: alex.id, dealId: deal2.id,
      },
      {
        title: 'First call with Samir Khan', dueDate: daysFromNow(1), status: TaskStatus.PENDING,
        assigneeId: jordan.id, leadId: leads['Samir Khan'].id,
      },
    ],
  });

  console.log('Seeded demo data:');
  console.log(`  admin: admin@example.com  (${admin.name})`);
  console.log(`  reps:  alex@example.com, jordan@example.com`);
  console.log('  passwords: SEED_ADMIN_PASSWORD / SEED_REP_PASSWORD (default ChangeMe123!)');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
