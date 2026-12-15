// Seeds the FindIt database with sample data. Run with: npm run seed
// Fixed ObjectIds are used so the same data (and links) come back every run.
// Sign in with any sample email below and the password: Password123!
import {ObjectId} from 'mongodb';
import bcrypt from 'bcrypt';
import {dbConnection, closeConnection} from '../config/mongoConnection.js';
import {
  users,
  reports,
  claims,
  matches,
  conversations,
  notifications
} from '../config/mongoCollections.js';
import {ensureIndexes} from '../data/index.js';
import {calculateMatchScore} from '../data/matches.js';

const id = (hex) => new ObjectId(hex);
const day = (yyyyMmDd) => new Date(`${yyyyMmDd}T00:00:00.000Z`);
const at = (iso) => new Date(iso);
const point = (latitude, longitude) => ({type: 'Point', coordinates: [longitude, latitude]});

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------
const USER_IDS = {
  alex: id('650000000000000000000001'),
  priya: id('650000000000000000000002'),
  marcus: id('650000000000000000000003'),
  admin: id('650000000000000000000004')
};

const buildUsers = async () => {
  const hashedPassword = await bcrypt.hash('Password123!', 10);
  const base = {hashedPassword, city: 'Hoboken', state: 'NJ', createdAt: at('2026-11-01T12:00:00Z')};
  return [
    {_id: USER_IDS.alex, firstName: 'Alex', lastName: 'Kim', username: 'alexkim', email: 'alex.kim@example.com', role: 'user', ...base},
    {_id: USER_IDS.priya, firstName: 'Priya', lastName: 'Patel', username: 'priyapatel', email: 'priya.patel@example.com', role: 'user', ...base},
    {_id: USER_IDS.marcus, firstName: 'Marcus', lastName: 'Lee', username: 'marcuslee', email: 'marcus.lee@example.com', role: 'user', ...base},
    {_id: USER_IDS.admin, firstName: 'Admin', lastName: 'User', username: 'adminuser', email: 'admin@example.com', role: 'admin', ...base}
  ];
};

// ---------------------------------------------------------------------------
// Reports (around the Stevens campus in Hoboken)
// ---------------------------------------------------------------------------
const REPORT_IDS = {
  lostPhone: id('651000000000000000000001'),
  foundPhone: id('651000000000000000000002'),
  lostKeys: id('651000000000000000000003'),
  foundKeys: id('651000000000000000000004'),
  foundIdCard: id('651000000000000000000005'),
  lostBottle: id('651000000000000000000006'),
  foundJacket: id('651000000000000000000007'),
  lostJacket: id('651000000000000000000008'),
  lostUmbrella: id('651000000000000000000009'),
  foundWallet: id('651000000000000000000010'),
  foundBottle: id('651000000000000000000011'),
  lostWallet: id('651000000000000000000012')
};

const report = (fields) => ({
  locationDescription: '',
  photos: [],
  verificationQuestion: null,
  createdAt: at(`${fields.date.toISOString().slice(0, 10)}T18:00:00Z`),
  updatedAt: at(`${fields.date.toISOString().slice(0, 10)}T18:00:00Z`),
  ...fields
});

const buildReports = () => [
  // Phone: claim approved, finder marked it handed over, waiting for owner
  report({
    _id: REPORT_IDS.lostPhone, userId: USER_IDS.alex, type: 'lost',
    title: 'Black iPhone 13 in a blue case',
    description: 'Black iPhone 13 with a blue silicone case and a cracked screen protector. Lock screen is a photo of my dog.',
    category: 'Electronics', date: day('2026-11-20'),
    location: point(40.74503, -74.02567), locationDescription: 'Samuel C. Williams Library, 2nd floor',
    status: 'Approved'
  }),
  report({
    _id: REPORT_IDS.foundPhone, userId: USER_IDS.priya, type: 'found',
    title: 'iPhone with blue case',
    description: 'Found a black iPhone in a blue case on a study table in the library.',
    category: 'Electronics', date: day('2026-11-21'),
    location: point(40.74521, -74.02551), locationDescription: 'Library study tables',
    verificationQuestion: 'What is the picture on the lock screen?',
    status: 'Approved'
  }),
  // Keys: one pending claim (linked to the lost report) and one denied claim
  report({
    _id: REPORT_IDS.lostKeys, userId: USER_IDS.marcus, type: 'lost',
    title: 'Silver keys on a red keychain',
    description: 'Three silver keys on a red keychain with a small bottle opener.',
    category: 'Keys', date: day('2026-11-25'),
    location: point(40.74245, -74.02686), locationDescription: 'Babbio Center lobby',
    status: 'Claim Pending'
  }),
  report({
    _id: REPORT_IDS.foundKeys, userId: USER_IDS.alex, type: 'found',
    title: 'Keys on red keychain',
    description: 'Silver keys on a red keychain with a bottle opener, found near the Babbio entrance.',
    category: 'Keys', date: day('2026-11-26'),
    location: point(40.74261, -74.02701), locationDescription: 'Outside Babbio Center',
    verificationQuestion: 'What else is attached to the keychain?',
    status: 'Claim Pending'
  }),
  // ID card: found, no claims yet
  report({
    _id: REPORT_IDS.foundIdCard, userId: USER_IDS.marcus, type: 'found',
    title: 'Stevens student ID card',
    description: 'Student ID card found on a bench outside the University Center.',
    category: 'ID Cards', date: day('2026-12-01'),
    location: point(40.74431, -74.02436), locationDescription: 'Bench outside the UCC',
    verificationQuestion: 'What is the first name on the card?',
    status: 'Found'
  }),
  // Water bottle: lost, still looking
  report({
    _id: REPORT_IDS.lostBottle, userId: USER_IDS.priya, type: 'lost',
    title: 'Blue Hydro Flask water bottle',
    description: '32 oz blue Hydro Flask covered in national park stickers.',
    category: 'Water Bottles', date: day('2026-11-28'),
    location: point(40.74386, -74.02491), locationDescription: 'Schaefer Athletic Center',
    status: 'Lost'
  }),
  // Jacket: fully returned
  report({
    _id: REPORT_IDS.foundJacket, userId: USER_IDS.priya, type: 'found',
    title: 'Grey North Face jacket',
    description: 'Grey North Face fleece jacket left on a bench at Pier A Park.',
    category: 'Clothing', date: day('2026-11-15'),
    location: point(40.73748, -74.02787), locationDescription: 'Pier A Park',
    verificationQuestion: 'What is in the left pocket?',
    status: 'Returned'
  }),
  report({
    _id: REPORT_IDS.lostJacket, userId: USER_IDS.marcus, type: 'lost',
    title: 'Grey fleece jacket',
    description: 'Grey North Face fleece jacket, size M, with a metro card in the left pocket.',
    category: 'Clothing', date: day('2026-11-14'),
    location: point(40.73771, -74.02812), locationDescription: 'Pier A Park',
    status: 'Returned'
  }),
  // Umbrella: closed by the owner
  report({
    _id: REPORT_IDS.lostUmbrella, userId: USER_IDS.alex, type: 'lost',
    title: 'Black folding umbrella',
    description: 'Small black folding umbrella with a wooden handle.',
    category: 'Other', date: day('2026-11-10'),
    location: point(40.74466, -74.02604), locationDescription: 'Edwin A. Stevens Hall',
    status: 'Closed'
  }),
  // Wallet: found, no claims yet
  report({
    _id: REPORT_IDS.foundWallet, userId: USER_IDS.priya, type: 'found',
    title: 'Brown leather wallet',
    description: 'Brown leather bifold wallet found on Washington Street near 5th Street.',
    category: 'Wallets', date: day('2026-12-03'),
    location: point(40.74119, -74.02963), locationDescription: 'Washington St and 5th St',
    verificationQuestion: 'What cards are inside?',
    status: 'Found'
  }),
  // Water bottle: found, matches Priya's lost bottle and can still be claimed
  report({
    _id: REPORT_IDS.foundBottle, userId: USER_IDS.marcus, type: 'found',
    title: 'Blue water bottle with stickers',
    description: 'Blue Hydro Flask bottle with national park stickers, left on the bleachers.',
    category: 'Water Bottles', date: day('2026-11-29'),
    location: point(40.74402, -74.02478), locationDescription: 'Schaefer Athletic Center bleachers',
    verificationQuestion: 'Which national park is on the biggest sticker?',
    status: 'Found'
  }),
  // Wallet: lost, matches the found wallet above
  report({
    _id: REPORT_IDS.lostWallet, userId: USER_IDS.alex, type: 'lost',
    title: 'Brown leather wallet',
    description: 'Brown leather bifold wallet with my Stevens ID and a Chase debit card.',
    category: 'Wallets', date: day('2026-12-02'),
    location: point(40.74102, -74.02941), locationDescription: 'Washington St near 5th St',
    status: 'Lost'
  })
];

// ---------------------------------------------------------------------------
// Matches (scored with the same function the app uses)
// ---------------------------------------------------------------------------
const MATCH_PAIRS = [
  {_id: id('656000000000000000000001'), lost: REPORT_IDS.lostPhone, found: REPORT_IDS.foundPhone},
  {_id: id('656000000000000000000002'), lost: REPORT_IDS.lostKeys, found: REPORT_IDS.foundKeys},
  {_id: id('656000000000000000000003'), lost: REPORT_IDS.lostBottle, found: REPORT_IDS.foundBottle},
  {_id: id('656000000000000000000004'), lost: REPORT_IDS.lostWallet, found: REPORT_IDS.foundWallet}
];

const buildMatches = (reportDocs) => {
  const byId = new Map(reportDocs.map((r) => [r._id.toString(), r]));
  return MATCH_PAIRS.map((pair) => {
    const lostReport = byId.get(pair.lost.toString());
    const foundReport = byId.get(pair.found.toString());
    const result = calculateMatchScore(lostReport, foundReport);
    const later = lostReport.createdAt > foundReport.createdAt ? lostReport.createdAt : foundReport.createdAt;
    return {
      _id: pair._id,
      lostReportId: lostReport._id,
      foundReportId: foundReport._id,
      lostUserId: lostReport.userId,
      foundUserId: foundReport.userId,
      score: result.score,
      distanceMiles: result.distanceMiles,
      daysApart: result.daysApart,
      breakdown: result.breakdown,
      createdAt: later
    };
  });
};

// Two notifications per match, one for each owner, like the app sends
const buildMatchNotifications = (matchDocs, reportDocs) => {
  const byId = new Map(reportDocs.map((r) => [r._id.toString(), r]));
  const list = [];
  let next = 7;
  for (const m of matchDocs) {
    const lostReport = byId.get(m.lostReportId.toString());
    const foundReport = byId.get(m.foundReportId.toString());
    const read = ['Approved', 'Returned'].includes(foundReport.status);
    for (const [mine, other] of [[lostReport, foundReport], [foundReport, lostReport]]) {
      list.push({
        _id: id(`6550000000000000000000${String(next).padStart(2, '0')}`),
        userId: mine.userId, type: 'match',
        message: `Possible match (${m.score}%) for your report "${mine.title}": "${other.title}"`,
        link: `/reports/${other._id}`, read, createdAt: m.createdAt
      });
      next += 1;
    }
  }
  return list;
};

// ---------------------------------------------------------------------------
// Claims
// ---------------------------------------------------------------------------
const CLAIM_IDS = {
  phone: id('652000000000000000000001'),
  keysPending: id('652000000000000000000002'),
  keysDenied: id('652000000000000000000003'),
  jacket: id('652000000000000000000004')
};

const buildClaims = () => [
  {
    _id: CLAIM_IDS.phone,
    foundReportId: REPORT_IDS.foundPhone, lostReportId: REPORT_IDS.lostPhone,
    claimantId: USER_IDS.alex, finderId: USER_IDS.priya,
    answer: 'A photo of my golden retriever',
    status: 'Approved', handedOver: true, ownerConfirmed: false,
    createdAt: at('2026-11-21T20:00:00Z'), updatedAt: at('2026-11-22T16:00:00Z'),
    decidedAt: at('2026-11-21T22:00:00Z'), handedOverAt: at('2026-11-22T16:00:00Z'), returnedAt: null
  },
  {
    _id: CLAIM_IDS.keysPending,
    foundReportId: REPORT_IDS.foundKeys, lostReportId: REPORT_IDS.lostKeys,
    claimantId: USER_IDS.marcus, finderId: USER_IDS.alex,
    answer: 'A small bottle opener',
    status: 'Pending', handedOver: false, ownerConfirmed: false,
    createdAt: at('2026-11-27T15:00:00Z'), updatedAt: at('2026-11-27T15:00:00Z'),
    decidedAt: null, handedOverAt: null, returnedAt: null
  },
  {
    _id: CLAIM_IDS.keysDenied,
    foundReportId: REPORT_IDS.foundKeys, lostReportId: null,
    claimantId: USER_IDS.priya, finderId: USER_IDS.alex,
    answer: 'A gym membership tag',
    status: 'Denied', handedOver: false, ownerConfirmed: false,
    createdAt: at('2026-11-26T21:00:00Z'), updatedAt: at('2026-11-27T10:00:00Z'),
    decidedAt: at('2026-11-27T10:00:00Z'), handedOverAt: null, returnedAt: null
  },
  {
    _id: CLAIM_IDS.jacket,
    foundReportId: REPORT_IDS.foundJacket, lostReportId: REPORT_IDS.lostJacket,
    claimantId: USER_IDS.marcus, finderId: USER_IDS.priya,
    answer: 'A PATH metro card',
    status: 'Approved', handedOver: true, ownerConfirmed: true,
    createdAt: at('2026-11-15T19:00:00Z'), updatedAt: at('2026-11-17T14:00:00Z'),
    decidedAt: at('2026-11-15T21:00:00Z'), handedOverAt: at('2026-11-17T13:00:00Z'),
    returnedAt: at('2026-11-17T14:00:00Z')
  }
];

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------
const pairKey = (lostId, foundId, a, b) => {
  const sorted = [a.toString(), b.toString()].sort();
  return `${lostId ? lostId.toString() : 'none'}:${foundId ? foundId.toString() : 'none'}:${sorted[0]}:${sorted[1]}`;
};
const participants = (a, b) => [a.toString(), b.toString()].sort().map((x) => new ObjectId(x));

const conversation = ({_id, lostReportId, foundReportId, userA, userB, messages}) => {
  const last = messages[messages.length - 1];
  const lastReadAt = {};
  for (const m of messages) {
    lastReadAt[m.senderId.toString()] = m.sentAt;
  }
  return {
    _id, lostReportId, foundReportId,
    participants: participants(userA, userB),
    pairKey: pairKey(lostReportId, foundReportId, userA, userB),
    messages,
    lastMessageAt: last.sentAt,
    lastSenderId: last.senderId,
    lastReadAt,
    createdAt: messages[0].sentAt
  };
};

const buildConversations = () => [
  conversation({
    _id: id('653000000000000000000001'),
    lostReportId: REPORT_IDS.lostPhone, foundReportId: REPORT_IDS.foundPhone,
    userA: USER_IDS.alex, userB: USER_IDS.priya,
    messages: [
      {_id: id('654000000000000000000001'), senderId: USER_IDS.alex, text: 'Hi! I think that is my phone. The lock screen is my golden retriever.', sentAt: at('2026-11-21T20:05:00Z')},
      {_id: id('654000000000000000000002'), senderId: USER_IDS.priya, text: 'That matches. I approved your claim. Can you meet at the library entrance tomorrow at noon?', sentAt: at('2026-11-21T22:05:00Z')},
      {_id: id('654000000000000000000003'), senderId: USER_IDS.alex, text: 'Noon works. Thank you so much!', sentAt: at('2026-11-21T22:20:00Z')},
      {_id: id('654000000000000000000004'), senderId: USER_IDS.priya, text: 'Just handed it over. Please confirm on the report page when you get a chance.', sentAt: at('2026-11-22T16:01:00Z')}
    ]
  }),
  conversation({
    _id: id('653000000000000000000002'),
    lostReportId: REPORT_IDS.lostKeys, foundReportId: REPORT_IDS.foundKeys,
    userA: USER_IDS.marcus, userB: USER_IDS.alex,
    messages: [
      {_id: id('654000000000000000000005'), senderId: USER_IDS.marcus, text: 'Hey, I sent a claim for the keys. They have a bottle opener on the keychain.', sentAt: at('2026-11-27T15:02:00Z')}
    ]
  }),
  conversation({
    _id: id('653000000000000000000003'),
    lostReportId: REPORT_IDS.lostJacket, foundReportId: REPORT_IDS.foundJacket,
    userA: USER_IDS.marcus, userB: USER_IDS.priya,
    messages: [
      {_id: id('654000000000000000000006'), senderId: USER_IDS.priya, text: 'Your answer matches. Want to pick it up at Pier A on Monday?', sentAt: at('2026-11-15T21:05:00Z')},
      {_id: id('654000000000000000000007'), senderId: USER_IDS.marcus, text: 'Got it back, thanks a lot!', sentAt: at('2026-11-17T14:01:00Z')}
    ]
  })
];

// ---------------------------------------------------------------------------
// Notifications (match notifications are added from buildMatchNotifications)
// ---------------------------------------------------------------------------
const buildNotifications = () => [
  {
    _id: id('655000000000000000000001'), userId: USER_IDS.alex, type: 'claim',
    message: 'Your claim on "iPhone with blue case" was approved. Message the finder to arrange the return.',
    link: `/reports/${REPORT_IDS.foundPhone}`, read: true, createdAt: at('2026-11-21T22:00:00Z')
  },
  {
    _id: id('655000000000000000000002'), userId: USER_IDS.alex, type: 'return',
    message: 'The finder marked "iPhone with blue case" as handed over. Please confirm you got it back.',
    link: `/reports/${REPORT_IDS.foundPhone}`, read: false, createdAt: at('2026-11-22T16:00:00Z')
  },
  {
    _id: id('655000000000000000000003'), userId: USER_IDS.alex, type: 'claim',
    message: 'Someone submitted a claim on your found report "Keys on red keychain". Review it and approve or deny.',
    link: `/reports/${REPORT_IDS.foundKeys}`, read: false, createdAt: at('2026-11-27T15:00:00Z')
  },
  {
    _id: id('655000000000000000000004'), userId: USER_IDS.priya, type: 'claim',
    message: 'Your claim on "Keys on red keychain" was denied.',
    link: `/reports/${REPORT_IDS.foundKeys}`, read: false, createdAt: at('2026-11-27T10:00:00Z')
  },
  {
    _id: id('655000000000000000000005'), userId: USER_IDS.priya, type: 'return',
    message: 'The owner confirmed they got "Grey North Face jacket" back.',
    link: `/reports/${REPORT_IDS.foundJacket}`, read: true, createdAt: at('2026-11-17T14:00:00Z')
  },
  {
    _id: id('655000000000000000000006'), userId: USER_IDS.marcus, type: 'return',
    message: 'Return of "Grey North Face jacket" is complete.',
    link: `/reports/${REPORT_IDS.foundJacket}`, read: true, createdAt: at('2026-11-17T14:00:00Z')
  }
];

// ---------------------------------------------------------------------------

const main = async () => {
  const db = await dbConnection();
  await db.dropDatabase();
  await ensureIndexes();

  const userCol = await users();
  await userCol.insertMany(await buildUsers());

  const reportCol = await reports();
  const reportDocs = buildReports();
  await reportCol.insertMany(reportDocs);

  const claimCol = await claims();
  await claimCol.insertMany(buildClaims());

  const conversationCol = await conversations();
  await conversationCol.insertMany(buildConversations());

  const matchCol = await matches();
  const matchDocs = buildMatches(reportDocs);
  await matchCol.insertMany(matchDocs);

  const notificationCol = await notifications();
  const notificationDocs = [...buildNotifications(), ...buildMatchNotifications(matchDocs, reportDocs)];
  await notificationCol.insertMany(notificationDocs);

  console.log(
    `Seeded ${reportDocs.length} reports, 4 claims, ${matchDocs.length} matches, 3 conversations and ${notificationDocs.length} notifications.`
  );
  console.log('Sample sign-ins (password Password123!): alex.kim@example.com, priya.patel@example.com, marcus.lee@example.com, admin@example.com');
};

try {
  await main();
} catch (e) {
  console.log('Seeding failed:');
  console.log(e);
  process.exitCode = 1;
} finally {
  try {
    await closeConnection();
  } catch (e) {
    // the connection was never opened
  }
}
