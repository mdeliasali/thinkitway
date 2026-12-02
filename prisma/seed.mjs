/**
 * Idempotent demo seed: safe to run repeatedly.
 *
 *   npm run db:seed
 *
 * Creates the singleton settings row, the seven working-hour rows, a handful
 * of FAQ entries and a small set of sample conversations so a fresh install
 * shows a working dashboard instead of empty screens.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const FAQS = [
  {
    question: "What are your opening hours?",
    answer: "We are open Saturday to Thursday, 9:00 AM to 6:00 PM (Asia/Dhaka).",
    keywords: "hours,open,close,schedule,খোলা,সময়",
  },
  {
    question: "How long does delivery take?",
    answer: "Inside Dhaka we deliver within 24 hours. Outside Dhaka takes 2 to 3 working days.",
    keywords: "delivery,shipping,time,deliver,ডেলিভারি",
  },
  {
    question: "Which payment methods do you accept?",
    answer: "We accept bKash, Nagad, Rocket and cash on delivery.",
    keywords: "payment,pay,bkash,nagad,rocket,cash,বিকাশ,পেমেন্ট",
  },
  {
    question: "Can I return a product?",
    answer: "Unused products can be returned within 3 days of delivery with the original packaging.",
    keywords: "return,refund,exchange,ফেরত",
  },
  {
    question: "How can I talk to a human?",
    answer: "Type the word agent or human at any time and a team member will take over the chat.",
    keywords: "human,agent,staff,মানুষ,এজেন্ট",
  },
];

const CONVERSATIONS = [
  {
    customerPhone: "8801712345678",
    customerName: "Ayesha Rahman",
    status: "AI_ACTIVE",
    unreadCount: 2,
    minutesAgo: 6,
    messages: [
      { senderType: "CUSTOMER", body: "Can you deliver to Chattogram by Friday?", minutesAgo: 8 },
      {
        senderType: "AI",
        body: "Yes - delivery outside Dhaka takes 2 to 3 working days, so an order placed today should arrive by Friday.",
        minutesAgo: 7,
      },
      { senderType: "CUSTOMER", body: "Perfect. Do you take cash on delivery?", minutesAgo: 6 },
      {
        senderType: "AI",
        body: "We do. You can pay with bKash, Nagad, Rocket or cash on delivery.",
        minutesAgo: 6,
      },
    ],
  },
  {
    customerPhone: "8801812345678",
    customerName: "Tanvir Ahmed",
    status: "HUMAN_HANDOFF",
    unreadCount: 1,
    minutesAgo: 24,
    messages: [
      { senderType: "CUSTOMER", body: "I need to change the delivery address on order #1042.", minutesAgo: 27 },
      {
        senderType: "AI",
        body: "I can't edit an order that has already been placed. A team member will take over and help you with the address change.",
        minutesAgo: 26,
      },
      { senderType: "CUSTOMER", body: "Thanks, I'll wait.", minutesAgo: 24 },
    ],
  },
  {
    customerPhone: "8801912345678",
    customerName: "Nusrat Jahan",
    status: "RESOLVED",
    unreadCount: 0,
    minutesAgo: 55,
    messages: [
      { senderType: "CUSTOMER", body: "Can I return an item if the size is wrong?", minutesAgo: 60 },
      {
        senderType: "AI",
        body: "Yes. Unused products can be returned within 3 days of delivery with the original packaging.",
        minutesAgo: 58,
      },
      { senderType: "CUSTOMER", body: "Thanks, that answers it!", minutesAgo: 55 },
      { senderType: "AGENT", body: "You're welcome. Message us any time if you need anything else.", minutesAgo: 54 },
    ],
  },
  {
    customerPhone: "8801700000000",
    customerName: "Sample Customer",
    status: "AI_ACTIVE",
    unreadCount: 1,
    minutesAgo: 12,
    messages: [
      { senderType: "CUSTOMER", body: "Hi, do you deliver outside Dhaka?", minutesAgo: 12 },
      {
        senderType: "AI",
        body: "Yes - outside Dhaka delivery takes 2 to 3 working days.",
        minutesAgo: 11,
      },
    ],
  },
];

function minutesAgo(minutes) {
  return new Date(Date.now() - minutes * 60 * 1000);
}

async function main() {
  // 1. Singleton business settings (never overwrites existing values).
  await prisma.businessSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      businessName: "GreenLeaf Home & Living",
      businessAddress: "House 12, Road 7, Dhanmondi, Dhaka 1205",
      businessInfo:
        "Delivery: inside Dhaka within 24 hours, outside Dhaka 2-3 working days. " +
        "Payment: bKash, Nagad, Rocket or cash on delivery. Returns accepted within 3 days " +
        "of delivery in original packaging.",
      botTone: "Friendly",
      timezone: "Asia/Dhaka",
    },
  });

  // 2. Seven working-hour rows (Mon-Fri 09:00-18:00, weekends closed).
  for (let day = 0; day < 7; day++) {
    const weekend = day === 0 || day === 6;
    await prisma.workingHour.upsert({
      where: { dayOfWeek: day },
      update: {},
      create: {
        dayOfWeek: day,
        isOpen: !weekend,
        openTime: "09:00",
        closeTime: "18:00",
      },
    });
  }

  // 3. Sample FAQ knowledge base (skipped when the table already has rows).
  const faqCount = await prisma.faq.count();
  if (faqCount === 0) {
    await prisma.faq.createMany({ data: FAQS });
    console.log(`Seeded ${FAQS.length} FAQs.`);
  } else {
    console.log(`FAQ table already has ${faqCount} rows - left untouched.`);
  }

  // 4. Sample conversations so the inbox has something to show.
  const conversationCount = await prisma.conversation.count();
  if (conversationCount === 0) {
    for (const sample of CONVERSATIONS) {
      const last = sample.messages[sample.messages.length - 1];
      const conversation = await prisma.conversation.create({
        data: {
          customerPhone: sample.customerPhone,
          customerName: sample.customerName,
          status: sample.status,
          source: "SANDBOX",
          lastMessagePreview: last.body,
          lastMessageAt: minutesAgo(sample.minutesAgo),
          unreadCount: sample.unreadCount,
        },
      });
      await prisma.message.createMany({
        data: sample.messages.map((message) => ({
          conversationId: conversation.id,
          senderType: message.senderType,
          body: message.body,
          deliveryStatus: "SANDBOX",
          createdAt: minutesAgo(message.minutesAgo),
        })),
      });
    }
    console.log(`Seeded ${CONVERSATIONS.length} sample conversations.`);
  } else {
    console.log(`Conversation table already has ${conversationCount} rows - left untouched.`);
  }

  console.log("Database is ready.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
