import {ObjectId} from 'mongodb';
import {matches, reports} from '../config/mongoCollections.js';
import {idCheck, OPEN_STATUSES, StatusError} from '../helpers.js';
import {formatReport} from './reportFormat.js';
import {createNotification} from './notifications.js';

// Match document:
// {
//   _id, lostReportId, foundReportId, lostUserId, foundUserId (all ObjectId),
//   score (0-100), distanceMiles, daysApart,
//   breakdown: {category, keywords, distance, date}  (each 0-1),
//   createdAt
// }
//
// One match per lost/found pair. Matches are rebuilt whenever a report is
// created or edited, and removed when a report is closed, returned or deleted.

// How much each part counts toward the final score (adds up to 1)
export const MATCH_WEIGHTS = {
  category: 0.35,
  keywords: 0.3,
  distance: 0.2,
  date: 0.15
};

// Only pairs with a score at or above this are saved
export const MATCH_THRESHOLD = 50;

// Distance score drops to 0 at this many miles
const MAX_SCORE_DISTANCE_MILES = 5;
// Date score drops to 0 at this many days apart
const MAX_SCORE_DAYS = 30;
// Reports further apart than this are not compared at all
const CANDIDATE_RADIUS_MILES = 25;

const EARTH_RADIUS_MILES = 3958.8;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'for', 'from', 'has',
  'have', 'i', 'in', 'is', 'it', 'its', 'my', 'of', 'on', 'or', 'our', 'that',
  'the', 'this', 'to', 'was', 'were', 'with', 'near', 'left', 'lost', 'found',
  'item', 'someone', 'there', 'some', 'very', 'just', 'one', 'me', 'we', 'you'
]);

// Great-circle distance between two points, in miles
export const distanceInMiles = (lat1, lng1, lat2, lng2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(a));
};

// Lowercase words from the title and description, without common words.
// A trailing "s" is dropped so "keys" and "key" count as the same word.
export const keywordSet = (report) => {
  const text = `${report.title} ${report.description}`.toLowerCase();
  const words = text.split(/[^a-z0-9]+/);
  const set = new Set();
  for (let word of words) {
    if (word.length < 2 || STOP_WORDS.has(word)) {
      continue;
    }
    if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) {
      word = word.slice(0, -1);
    }
    set.add(word);
  }
  return set;
};

// Dice coefficient: 2 * shared words / (words in A + words in B)
const keywordSimilarity = (setA, setB) => {
  if (setA.size === 0 || setB.size === 0) {
    return 0;
  }
  let shared = 0;
  for (const word of setA) {
    if (setB.has(word)) {
      shared++;
    }
  }
  return (2 * shared) / (setA.size + setB.size);
};

const round = (num, places) => {
  const factor = 10 ** places;
  return Math.round(num * factor) / factor;
};

// Scores one lost report against one found report.
// Both arguments are report documents (raw or formatted).
// Returns {score, distanceMiles, daysApart, breakdown}.
export const calculateMatchScore = (lostReport, foundReport) => {
  if (!lostReport || !foundReport) {
    throw 'Two reports are needed to calculate a match score';
  }
  if (lostReport.type !== 'lost' || foundReport.type !== 'found') {
    throw 'Match score needs one lost report and one found report';
  }

  const category = lostReport.category === foundReport.category ? 1 : 0;

  const keywords = keywordSimilarity(
    keywordSet(lostReport),
    keywordSet(foundReport)
  );

  const [lostLng, lostLat] = lostReport.location.coordinates;
  const [foundLng, foundLat] = foundReport.location.coordinates;
  const distanceMiles = distanceInMiles(lostLat, lostLng, foundLat, foundLng);
  const distance = Math.max(0, 1 - distanceMiles / MAX_SCORE_DISTANCE_MILES);

  // positive when the item was found after it was lost
  const daysApart = Math.round(
    (new Date(foundReport.date).getTime() - new Date(lostReport.date).getTime()) /
      MS_PER_DAY
  );
  let date = 0;
  // an item cannot be found before it was lost (one day of slack for time zones)
  if (daysApart >= -1) {
    date = Math.max(0, 1 - Math.abs(daysApart) / MAX_SCORE_DAYS);
  }

  const total =
    category * MATCH_WEIGHTS.category +
    keywords * MATCH_WEIGHTS.keywords +
    distance * MATCH_WEIGHTS.distance +
    date * MATCH_WEIGHTS.date;

  return {
    score: Math.round(total * 100),
    distanceMiles: round(distanceMiles, 2),
    daysApart,
    breakdown: {
      category,
      keywords: round(keywords, 3),
      distance: round(distance, 3),
      date: round(date, 3)
    }
  };
};

export const ensureMatchIndexes = async () => {
  const col = await matches();
  await col.createIndex({lostReportId: 1, foundReportId: 1}, {unique: true});
  await col.createIndex({foundReportId: 1});
};

// Deletes every match that involves this report
export const removeMatchesForReport = async (reportId) => {
  reportId = idCheck(reportId, 'Report id');
  const id = new ObjectId(reportId);
  const col = await matches();
  const result = await col.deleteMany({
    $or: [{lostReportId: id}, {foundReportId: id}]
  });
  return result.deletedCount;
};

// Compares a report against all open reports of the opposite type and saves
// the pairs that score at or above MATCH_THRESHOLD. Old matches for the report
// are replaced. Users are notified only about pairs that are new.
// Returns the saved matches, highest score first.
export const runMatchingForReport = async (reportId) => {
  reportId = idCheck(reportId, 'Report id');
  const reportCol = await reports();
  const matchCol = await matches();

  const report = await reportCol.findOne({_id: new ObjectId(reportId)});
  if (!report) {
    throw new StatusError(404, 'Report not found');
  }

  const idField = report.type === 'lost' ? 'lostReportId' : 'foundReportId';
  const otherIdField = report.type === 'lost' ? 'foundReportId' : 'lostReportId';

  // remember which pairs already existed so we only notify about new ones
  const previous = await matchCol.find({[idField]: report._id}).toArray();
  const previousOtherIds = new Set(previous.map((m) => m[otherIdField].toString()));

  await matchCol.deleteMany({[idField]: report._id});

  if (!OPEN_STATUSES.includes(report.status)) {
    return [];
  }

  const candidates = await reportCol
    .find({
      type: report.type === 'lost' ? 'found' : 'lost',
      status: {$in: OPEN_STATUSES},
      userId: {$ne: report.userId},
      location: {
        $geoWithin: {
          $centerSphere: [
            report.location.coordinates,
            CANDIDATE_RADIUS_MILES / EARTH_RADIUS_MILES
          ]
        }
      }
    })
    .toArray();

  const newMatches = [];
  for (const other of candidates) {
    const lost = report.type === 'lost' ? report : other;
    const found = report.type === 'found' ? report : other;
    const result = calculateMatchScore(lost, found);
    if (result.score < MATCH_THRESHOLD) {
      continue;
    }
    newMatches.push({
      _id: new ObjectId(),
      lostReportId: lost._id,
      foundReportId: found._id,
      lostUserId: lost.userId,
      foundUserId: found.userId,
      score: result.score,
      distanceMiles: result.distanceMiles,
      daysApart: result.daysApart,
      breakdown: result.breakdown,
      createdAt: new Date(),
      // used only below to build notifications, not saved
      _other: other
    });
  }

  if (newMatches.length > 0) {
    await matchCol.insertMany(
      newMatches.map(({_other, ...match}) => match)
    );
  }

  for (const match of newMatches) {
    const other = match._other;
    if (previousOtherIds.has(other._id.toString())) {
      continue;
    }
    try {
      await createNotification(
        report.userId.toString(),
        'match',
        `Possible match (${match.score}%) for your report "${report.title}": "${other.title}"`,
        `/reports/${other._id.toString()}`
      );
      await createNotification(
        other.userId.toString(),
        'match',
        `Possible match (${match.score}%) for your report "${other.title}": "${report.title}"`,
        `/reports/${report._id.toString()}`
      );
    } catch (e) {
      // a failed notification should not undo the match
      console.log(`Could not send match notification: ${e}`);
    }
  }

  return newMatches
    .map(({_other, ...match}) => ({
      ...match,
      _id: match._id.toString(),
      lostReportId: match.lostReportId.toString(),
      foundReportId: match.foundReportId.toString(),
      lostUserId: match.lostUserId.toString(),
      foundUserId: match.foundUserId.toString()
    }))
    .sort((a, b) => b.score - a.score);
};

const formatMatch = (match) => ({
  ...match,
  _id: match._id.toString(),
  lostReportId: match.lostReportId.toString(),
  foundReportId: match.foundReportId.toString(),
  lostUserId: match.lostUserId.toString(),
  foundUserId: match.foundUserId.toString()
});

// Ranked matches for one report (highest score first). Each item has the
// match fields plus `otherReport`, the formatted report on the other side.
// Used by the match list page.
export const getMatchesForReport = async (reportId) => {
  reportId = idCheck(reportId, 'Report id');
  const reportCol = await reports();
  const matchCol = await matches();

  const report = await reportCol.findOne({_id: new ObjectId(reportId)});
  if (!report) {
    throw new StatusError(404, 'Report not found');
  }

  const idField = report.type === 'lost' ? 'lostReportId' : 'foundReportId';
  const otherIdField = report.type === 'lost' ? 'foundReportId' : 'lostReportId';

  const list = await matchCol
    .find({[idField]: report._id})
    .sort({score: -1})
    .toArray();
  if (list.length === 0) {
    return [];
  }

  const otherReports = await reportCol
    .find({_id: {$in: list.map((m) => m[otherIdField])}})
    .toArray();
  const byId = new Map(otherReports.map((r) => [r._id.toString(), r]));

  return list
    .filter((m) => byId.has(m[otherIdField].toString()))
    .map((m) => ({
      ...formatMatch(m),
      otherReport: formatReport(byId.get(m[otherIdField].toString()))
    }));
};

export const getMatchById = async (matchId) => {
  matchId = idCheck(matchId, 'Match id');
  const col = await matches();
  const match = await col.findOne({_id: new ObjectId(matchId)});
  if (!match) {
    throw new StatusError(404, 'Match not found');
  }
  return formatMatch(match);
};

// Returns the match for a lost/found pair, or null if they do not match
export const getMatchBetween = async (lostReportId, foundReportId) => {
  lostReportId = idCheck(lostReportId, 'Lost report id');
  foundReportId = idCheck(foundReportId, 'Found report id');
  const col = await matches();
  const match = await col.findOne({
    lostReportId: new ObjectId(lostReportId),
    foundReportId: new ObjectId(foundReportId)
  });
  return match ? formatMatch(match) : null;
};
