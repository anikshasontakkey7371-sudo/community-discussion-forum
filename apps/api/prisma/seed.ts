import {
  PrismaClient,
  Role,
  UserStatus,
  RoomType,
  RoomRole,
  NotificationType,
  FlagReason,
  FlagTargetType,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding NexusForum database...');

  const passwordHash = await bcrypt.hash('Password123!', 10);

  // 1. Users (Admin, Moderator, and Members)
  const admin = await prisma.user.upsert({
    where: { email: 'admin@nexusforum.dev' },
    update: {},
    create: {
      email: 'admin@nexusforum.dev',
      username: 'elena_admin',
      displayName: 'Elena Vance',
      passwordHash,
      bio: 'Platform Architect & Community Lead. Building open spaces for thoughtful engineering and design discussions.',
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
      reputation: 1840,
      onboarded: true,
    },
  });

  const moderator = await prisma.user.upsert({
    where: { email: 'mod@nexusforum.dev' },
    update: {},
    create: {
      email: 'mod@nexusforum.dev',
      username: 'marcus_mod',
      displayName: 'Marcus Chen',
      passwordHash,
      bio: 'Staff Systems Engineer & Community Moderator. Focused on distributed systems, PostgreSQL internals, and helpful reviews.',
      role: Role.MODERATOR,
      status: UserStatus.ACTIVE,
      reputation: 1290,
      onboarded: true,
    },
  });

  const alice = await prisma.user.upsert({
    where: { email: 'alice@nexusforum.dev' },
    update: {},
    create: {
      email: 'alice@nexusforum.dev',
      username: 'alice_dev',
      displayName: 'Alice Rivera',
      passwordHash,
      bio: 'Full-stack TypeScript engineer obsessed with Next.js App Router, design systems, and crisp UX.',
      role: Role.MEMBER,
      status: UserStatus.ACTIVE,
      reputation: 740,
      onboarded: true,
    },
  });

  const devon = await prisma.user.upsert({
    where: { email: 'devon@nexusforum.dev' },
    update: {},
    create: {
      email: 'devon@nexusforum.dev',
      username: 'devon_k',
      displayName: 'Devon Kapoor',
      passwordHash,
      bio: 'Realtime infrastructure nerd. Socket.IO, Redis Streams, WebRTC, and low-latency APIs.',
      role: Role.MEMBER,
      status: UserStatus.ACTIVE,
      reputation: 520,
      onboarded: true,
    },
  });

  const priya = await prisma.user.upsert({
    where: { email: 'priya@nexusforum.dev' },
    update: {},
    create: {
      email: 'priya@nexusforum.dev',
      username: 'priya_ux',
      displayName: 'Priya Nair',
      passwordHash,
      bio: 'Product Designer crafting accessible interfaces, typography scales, and dark-mode palettes.',
      role: Role.MEMBER,
      status: UserStatus.ACTIVE,
      reputation: 615,
      onboarded: true,
    },
  });

  // 2. Categories
  const categoryData = [
    {
      name: 'Engineering & Architecture',
      slug: 'engineering',
      description: 'Deep dives on backend architecture, databases, distributed systems, and performance.',
      icon: 'Cpu',
      color: '#6366f1',
    },
    {
      name: 'Frontend & UI/UX',
      slug: 'design-ui',
      description: 'Next.js, React, Tailwind CSS, accessibility, and modern product design discussions.',
      icon: 'Palette',
      color: '#ec4899',
    },
    {
      name: 'Show & Tell',
      slug: 'show-and-tell',
      description: 'Share side projects, open-source releases, demos, and get constructive community feedback.',
      icon: 'Rocket',
      color: '#10b981',
    },
    {
      name: 'DevOps & Infrastructure',
      slug: 'devops',
      description: 'Docker, Kubernetes, CI/CD, observability, Redis, and cloud deployment workflows.',
      icon: 'Server',
      color: '#f59e0b',
    },
    {
      name: 'Meta & Announcements',
      slug: 'announcements',
      description: 'Official NexusForum updates, roadmap discussions, and community guidelines.',
      icon: 'Megaphone',
      color: '#3b82f6',
    },
  ];

  const categories = await Promise.all(
    categoryData.map((cat) =>
      prisma.category.upsert({
        where: { slug: cat.slug },
        update: {},
        create: cat,
      }),
    ),
  );

  // 3. Tags
  const tagNames = [
    'nextjs',
    'nestjs',
    'postgresql',
    'prisma',
    'socketio',
    'redis',
    'typescript',
    'ui-ux',
    'docker',
    'meilisearch',
  ];

  const tags = await Promise.all(
    tagNames.map((name) =>
      prisma.tag.upsert({
        where: { slug: name },
        update: {},
        create: { name, slug: name },
      }),
    ),
  );

  const tagBySlug = Object.fromEntries(tags.map((t) => [t.slug, t]));
  const catBySlug = Object.fromEntries(categories.map((c) => [c.slug, c]));

  // 4. Posts
  const seedPosts = [
    {
      slug: 'welcome-to-nexusforum-roadmap-and-guidelines',
      title: 'Welcome to NexusForum: Community Guidelines & 2026 Roadmap',
      content: `Welcome to **NexusForum**, our combined long-form discussion forum and real-time community hub.\n\n### What makes this community thrive?\n- **Thoughtful long-form threads**: Use Markdown, code blocks, and clear titles so knowledge stays searchable.\n- **Real-time channels**: Jump into \`#general\` or \`#engineering\` when you want live feedback.\n- **Constructive reviews**: Critique ideas, never people.\n\nLet us know what channels or features you'd like to see next in the replies below!`,
      authorId: admin.id,
      categoryId: catBySlug['announcements'].id,
      isPinned: true,
      score: 42,
      trendingScore: 95.5,
      viewCount: 640,
      tagSlugs: ['typescript', 'nextjs', 'nestjs'],
    },
    {
      slug: 'scaling-socketio-with-redis-adapter-in-nestjs',
      title: 'Lessons from scaling Socket.IO presence & chat across multiple NestJS nodes with Redis',
      content: `When you move beyond a single NestJS instance, in-memory Socket.IO rooms break immediately unless you wire up \`@socket.io/redis-adapter\`.\n\nHere is the pattern we adopted:\n\n\`\`\`ts\nconst pubClient = new Redis(redisUrl);\nconst subClient = pubClient.duplicate();\nio.adapter(createAdapter(pubClient, subClient));\n\`\`\`\n\n### Presence Tracking\nInstead of storing a single boolean \`isOnline\`, we keep a Redis hash/set of active \`socketId\`s per user so closing one browser tab doesn't mark a user offline while another tab is still open.\n\nHappy to answer questions from @devon_k or anyone building real-time systems!`,
      authorId: moderator.id,
      categoryId: catBySlug['engineering'].id,
      isPinned: false,
      score: 36,
      trendingScore: 88.2,
      viewCount: 418,
      tagSlugs: ['socketio', 'redis', 'nestjs', 'typescript'],
    },
    {
      slug: 'designing-calm-dark-mode-interfaces-inspired-by-linear',
      title: 'Designing calm dark-mode interfaces: contrast ratios, surface elevation, and subtle borders',
      content: `Pure \`#000000\` backgrounds with pure \`#FFFFFF\` text often cause halation and eye strain during long reading sessions.\n\nA few practical rules we follow:\n1. **Use layered slate surfaces** (\`#0b0f17\` base, \`#111827\` cards, \`#1f2937\` elevated popovers).\n2. **Prefer 1px hairlines** over heavy drop shadows in dark mode.\n3. **Keep body copy around 85% lightness** and reserve crisp white for headings and active states.\n\nWhat are your favorite Tailwind CSS surface tokens?`,
      authorId: priya.id,
      categoryId: catBySlug['design-ui'].id,
      isPinned: false,
      score: 29,
      trendingScore: 76.4,
      viewCount: 312,
      tagSlugs: ['ui-ux', 'nextjs', 'typescript'],
    },
    {
      slug: 'instant-search-architecture-prisma-bullmq-meilisearch',
      title: 'How we keep PostgreSQL and Meilisearch in sync using BullMQ background workers',
      content: `Running \`ILIKE '%query%'\` across posts, comments, and users quickly hits limits once your forum grows.\n\nBy dispatching lightweight jobs to **BullMQ** whenever a post, comment, or user profile changes, API requests stay sub-50ms while **Meilisearch** updates typo-tolerant indexes asynchronously.\n\nBonus: if Meilisearch restarts, a single re-index job rebuilds all collections cleanly from Prisma.`,
      authorId: alice.id,
      categoryId: catBySlug['engineering'].id,
      isPinned: false,
      score: 24,
      trendingScore: 71.0,
      viewCount: 255,
      tagSlugs: ['postgresql', 'prisma', 'meilisearch', 'redis'],
    },
    {
      slug: 'docker-compose-local-dev-checklist-postgres-redis-minio',
      title: 'Show & Tell: Zero-friction Docker Compose setup for Postgres, Redis, Meilisearch, and MinIO',
      content: `We put together a single \`docker-compose.yml\` with healthchecks and automatic MinIO bucket provisioning so new contributors can boot the entire infrastructure stack in under 30 seconds.\n\nRun:\n\`\`\`bash\ndocker compose up -d postgres redis meilisearch minio minio-init\n\`\`\`\n\nIncludes S3-compatible local uploads and a web console on port \`9001\`.`,
      authorId: devon.id,
      categoryId: catBySlug['show-and-tell'].id,
      isPinned: false,
      score: 19,
      trendingScore: 63.5,
      viewCount: 190,
      tagSlugs: ['docker', 'postgresql', 'redis'],
    },
  ];

  const createdPosts = [];
  for (const p of seedPosts) {
    const existing = await prisma.post.findUnique({ where: { slug: p.slug } });
    if (existing) {
      createdPosts.push(existing);
      continue;
    }
    const post = await prisma.post.create({
      data: {
        slug: p.slug,
        title: p.title,
        content: p.content,
        authorId: p.authorId,
        categoryId: p.categoryId,
        isPinned: p.isPinned,
        score: p.score,
        trendingScore: p.trendingScore,
        viewCount: p.viewCount,
        tags: {
          create: p.tagSlugs.map((slug) => ({
            tag: { connect: { id: tagBySlug[slug].id } },
          })),
        },
      },
    });
    createdPosts.push(post);
  }

  // 5. Comments (Threaded)
  const existingComments = await prisma.comment.count();
  if (existingComments === 0 && createdPosts.length >= 2) {
    const post1 = createdPosts[0];
    const post2 = createdPosts[1];

    const c1 = await prisma.comment.create({
      data: {
        content: 'Excited to be here! Love how clean the Markdown formatting and sidebar navigation feel.',
        authorId: alice.id,
        postId: post1.id,
        score: 8,
      },
    });

    await prisma.comment.create({
      data: {
        content: 'Agreed @alice_dev — having real-time chat right alongside threaded forum posts solves the constant context switching between Discourse and Discord.',
        authorId: devon.id,
        postId: post1.id,
        parentId: c1.id,
        score: 5,
      },
    });

    const c3 = await prisma.comment.create({
      data: {
        content: 'Great breakdown @marcus_mod! Do you expire stale Redis socket keys with a TTL heartbeat in case a worker crashes abruptly?',
        authorId: devon.id,
        postId: post2.id,
        score: 11,
      },
    });

    await prisma.comment.create({
      data: {
        content: 'Yes! On top of `handleDisconnect`, we store per-node socket sets and clean them up on graceful shutdown plus a periodic TTL refresh.',
        authorId: moderator.id,
        postId: post2.id,
        parentId: c3.id,
        score: 9,
      },
    });

    await prisma.post.update({ where: { id: post1.id }, data: { commentCount: 2 } });
    await prisma.post.update({ where: { id: post2.id }, data: { commentCount: 2 } });

    // Seed a sample pending flag for Moderation Demo
    await prisma.flag.create({
      data: {
        reason: FlagReason.OFF_TOPIC,
        details: 'Sample report for moderation queue verification.',
        targetType: FlagTargetType.COMMENT,
        reporterId: priya.id,
        commentId: c1.id,
      },
    });
  }

  // 6. Bookmarks & Votes
  if (createdPosts.length >= 2) {
    await prisma.bookmark.upsert({
      where: { userId_postId: { userId: alice.id, postId: createdPosts[1].id } },
      update: {},
      create: { userId: alice.id, postId: createdPosts[1].id },
    });

    await prisma.vote.upsert({
      where: { userId_postId: { userId: alice.id, postId: createdPosts[0].id } },
      update: {},
      create: { userId: alice.id, postId: createdPosts[0].id, value: 1 },
    });
  }

  // 7. Chat Rooms & Messages
  const roomSpecs = [
    {
      slug: 'general',
      name: 'general',
      description: 'Community watercooler, introductions, and everyday chatter.',
      type: RoomType.PUBLIC,
      createdById: admin.id,
    },
    {
      slug: 'engineering-lounge',
      name: 'engineering-lounge',
      description: 'Live architecture Q&A, debugging help, and code reviews.',
      type: RoomType.PUBLIC,
      createdById: moderator.id,
    },
    {
      slug: 'design-critique',
      name: 'design-critique',
      description: 'Share UI screenshots, Tailwind snippets, and UX flows.',
      type: RoomType.PUBLIC,
      createdById: priya.id,
    },
  ];

  const allUsers = [admin, moderator, alice, devon, priya];

  for (const r of roomSpecs) {
    const room = await prisma.room.upsert({
      where: { slug: r.slug },
      update: {},
      create: r,
    });

    for (const u of allUsers) {
      await prisma.roomMember.upsert({
        where: { roomId_userId: { roomId: room.id, userId: u.id } },
        update: {},
        create: {
          roomId: room.id,
          userId: u.id,
          role: u.id === r.createdById ? RoomRole.OWNER : RoomRole.MEMBER,
        },
      });
    }

    const msgCount = await prisma.message.count({ where: { roomId: room.id } });
    if (msgCount === 0) {
      await prisma.message.createMany({
        data: [
          {
            roomId: room.id,
            senderId: admin.id,
            content: `Welcome to #${r.name}! Feel free to jump in and say hello.`,
          },
          {
            roomId: room.id,
            senderId: alice.id,
            content: `Hey everyone! Glad to see #${r.name} live and synced with Socket.IO.`,
          },
        ],
      });
    }
  }

  // Direct Message room between Alice and Marcus
  const dmPair = [alice.id, moderator.id].sort().join(':');
  const dmRoom = await prisma.room.upsert({
    where: { directKey: dmPair },
    update: {},
    create: {
      name: 'Direct Message',
      type: RoomType.DIRECT,
      directKey: dmPair,
      createdById: alice.id,
    },
  });

  for (const u of [alice, moderator]) {
    await prisma.roomMember.upsert({
      where: { roomId_userId: { roomId: dmRoom.id, userId: u.id } },
      update: {},
      create: { roomId: dmRoom.id, userId: u.id, role: RoomRole.MEMBER },
    });
  }

  const dmMsgCount = await prisma.message.count({ where: { roomId: dmRoom.id } });
  if (dmMsgCount === 0) {
    await prisma.message.create({
      data: {
        roomId: dmRoom.id,
        senderId: moderator.id,
        content: 'Hey Alice, thanks for testing out the Meilisearch BullMQ worker!',
      },
    });
  }

  // 8. Sample Notifications
  const notifCount = await prisma.notification.count();
  if (notifCount === 0) {
    await prisma.notification.createMany({
      data: [
        {
          type: NotificationType.MENTION,
          title: 'Devon mentioned you',
          body: 'devon_k mentioned you in a reply on "Welcome to NexusForum"',
          link: createdPosts[0] ? `/posts/${createdPosts[0].id}` : '/feed',
          recipientId: alice.id,
          actorId: devon.id,
        },
        {
          type: NotificationType.SYSTEM,
          title: 'Welcome to NexusForum!',
          body: 'Your account is set up. Explore channels, vote on discussions, or start a new thread.',
          link: '/feed',
          recipientId: alice.id,
        },
      ],
    });
  }

  console.log('Seed complete! Demo accounts (password: Password123!):');
  console.log('- Admin:     admin@nexusforum.dev');
  console.log('- Moderator: mod@nexusforum.dev');
  console.log('- Member:    alice@nexusforum.dev');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
