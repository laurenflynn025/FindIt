import * as reportsData from './reports.js';
import * as matchesData from './matches.js';
import * as claimsData from './claims.js';
import * as conversationsData from './conversations.js';
import * as notificationsData from './notifications.js';

export {reportsData, matchesData, claimsData, conversationsData, notificationsData};

// Creates the indexes the app relies on (2dsphere and text indexes for
// reports, unique pair keys for matches and conversations, and so on).
// Safe to call every time the server starts.
export const ensureIndexes = async () => {
  await reportsData.ensureReportIndexes();
  await matchesData.ensureMatchIndexes();
  await claimsData.ensureClaimIndexes();
  await conversationsData.ensureConversationIndexes();
  await notificationsData.ensureNotificationIndexes();
};
