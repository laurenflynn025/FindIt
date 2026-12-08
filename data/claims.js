import {ObjectId} from 'mongodb';
import {claims, matches, reports} from '../config/mongoCollections.js';
import {idCheck, claimAnswerCheck, StatusError} from '../helpers.js';
import {formatReport} from './reportFormat.js';
import {removeMatchesForReport} from './matches.js';
import {createNotification} from './notifications.js';
import {getUsernames} from './userNames.js';

// Claim document:
// {
//   _id,
//   foundReportId (ObjectId)  - the found report being claimed
//   lostReportId (ObjectId or null) - the claimant's matching lost report, if any
//   claimantId (ObjectId)     - the person who says they own the item
//   finderId (ObjectId)       - creator of the found report
//   answer                    - answer to the finder's verification question
//   status: 'Pending' | 'Approved' | 'Denied' | 'Cancelled'
//   handedOver (boolean)      - finder says they handed the item over
//   ownerConfirmed (boolean)  - claimant confirmed they got it back
//   createdAt, updatedAt, decidedAt, handedOverAt, returnedAt
// }
//
// Report statuses are worked out from the claims (see syncFoundReportStatus and
// syncLostReportStatus), so the found report and the linked lost report always
// move together: Found/Lost -> Claim Pending -> Approved -> Returned.

const formatClaim = (claim) => ({
  ...claim,
  _id: claim._id.toString(),
  foundReportId: claim.foundReportId.toString(),
  lostReportId: claim.lostReportId ? claim.lostReportId.toString() : null,
  claimantId: claim.claimantId.toString(),
  finderId: claim.finderId.toString()
});

const notify = async (userId, type, message, link) => {
  try {
    await createNotification(userId.toString(), type, message, link);
  } catch (e) {
    // a failed notification should not undo the claim change
    console.log(`Could not send notification: ${e}`);
  }
};

export const ensureClaimIndexes = async () => {
  const col = await claims();
  await col.createIndex({foundReportId: 1, status: 1});
  await col.createIndex({lostReportId: 1});
  await col.createIndex({claimantId: 1});
};

// ---------------------------------------------------------------------------
// Status sync
// ---------------------------------------------------------------------------

const setReportStatus = async (report, status) => {
  if (report.status === status) {
    return status;
  }
  const reportCol = await reports();
  await reportCol.updateOne(
    {_id: report._id},
    {$set: {status, updatedAt: new Date()}}
  );
  if (status === 'Returned') {
    await removeMatchesForReport(report._id.toString());
  }
  return status;
};

// Works out a found report's status from its claims. Closed reports are left alone.
export const syncFoundReportStatus = async (foundReportId) => {
  const reportCol = await reports();
  const claimCol = await claims();
  const report = await reportCol.findOne({_id: new ObjectId(foundReportId.toString())});
  if (!report || report.type !== 'found' || report.status === 'Closed') {
    return report ? report.status : null;
  }

  const list = await claimCol.find({foundReportId: report._id}).toArray();
  let status = 'Found';
  if (list.some((c) => c.status === 'Approved' && c.ownerConfirmed)) {
    status = 'Returned';
  } else if (list.some((c) => c.status === 'Approved')) {
    status = 'Approved';
  } else if (list.some((c) => c.status === 'Pending')) {
    status = 'Claim Pending';
  }
  return setReportStatus(report, status);
};

// Works out a lost report's status from the claims it is linked to.
export const syncLostReportStatus = async (lostReportId) => {
  const reportCol = await reports();
  const claimCol = await claims();
  const report = await reportCol.findOne({_id: new ObjectId(lostReportId.toString())});
  if (!report || report.type !== 'lost' || report.status === 'Closed') {
    return report ? report.status : null;
  }

  const list = await claimCol.find({lostReportId: report._id}).toArray();
  let status = 'Lost';
  if (list.some((c) => c.status === 'Approved' && c.ownerConfirmed)) {
    status = 'Returned';
  } else if (list.some((c) => c.status === 'Approved')) {
    status = 'Approved';
  } else if (list.some((c) => c.status === 'Pending')) {
    status = 'Claim Pending';
  }
  return setReportStatus(report, status);
};

const syncClaimReports = async (claim) => {
  await syncFoundReportStatus(claim.foundReportId);
  if (claim.lostReportId) {
    await syncLostReportStatus(claim.lostReportId);
  }
};

// ---------------------------------------------------------------------------
// Reading claims
// ---------------------------------------------------------------------------

export const getClaimById = async (claimId) => {
  claimId = idCheck(claimId, 'Claim id');
  const col = await claims();
  const claim = await col.findOne({_id: new ObjectId(claimId)});
  if (!claim) {
    throw new StatusError(404, 'Claim not found');
  }
  return formatClaim(claim);
};

// All claims on a found report, oldest first, with claimantUsername.
// Used by the finder's claim review page.
export const getClaimsForReport = async (foundReportId) => {
  foundReportId = idCheck(foundReportId, 'Report id');
  const col = await claims();
  const list = await col
    .find({foundReportId: new ObjectId(foundReportId)})
    .sort({createdAt: 1})
    .toArray();
  const names = await getUsernames(list.map((c) => c.claimantId));
  return list.map((c) => ({
    ...formatClaim(c),
    claimantUsername: names.get(c.claimantId.toString())
  }));
};

// Claims a user has made, newest first, with the found report attached.
// Used by the profile page.
export const getClaimsByClaimant = async (userId) => {
  userId = idCheck(userId, 'User id');
  const col = await claims();
  const reportCol = await reports();
  const list = await col
    .find({claimantId: new ObjectId(userId)})
    .sort({createdAt: -1})
    .toArray();
  const foundReports = await reportCol
    .find({_id: {$in: list.map((c) => c.foundReportId)}})
    .toArray();
  const byId = new Map(foundReports.map((r) => [r._id.toString(), r]));
  return list.map((c) => ({
    ...formatClaim(c),
    foundReport: formatReport(byId.get(c.foundReportId.toString()))
  }));
};

// The most recent claim this user made on a found report, or null
export const getUserClaimForReport = async (foundReportId, userId) => {
  foundReportId = idCheck(foundReportId, 'Report id');
  userId = idCheck(userId, 'User id');
  const col = await claims();
  const list = await col
    .find({
      foundReportId: new ObjectId(foundReportId),
      claimantId: new ObjectId(userId)
    })
    .sort({createdAt: -1})
    .limit(1)
    .toArray();
  return list.length > 0 ? formatClaim(list[0]) : null;
};

// The approved claim (in progress or returned) for a found or lost report, or
// null. Includes finderUsername and claimantUsername. Used for the return flow.
export const getApprovedClaimForReport = async (reportId) => {
  reportId = idCheck(reportId, 'Report id');
  const id = new ObjectId(reportId);
  const col = await claims();
  const list = await col
    .find({status: 'Approved', $or: [{foundReportId: id}, {lostReportId: id}]})
    .sort({decidedAt: -1})
    .limit(1)
    .toArray();
  if (list.length === 0) {
    return null;
  }
  const claim = list[0];
  const names = await getUsernames([claim.finderId, claim.claimantId]);
  return {
    ...formatClaim(claim),
    finderUsername: names.get(claim.finderId.toString()),
    claimantUsername: names.get(claim.claimantId.toString())
  };
};

// ---------------------------------------------------------------------------
// Claim actions
// ---------------------------------------------------------------------------

// Claimant answers the finder's verification question.
// lostReportId is optional: the claimant's own open lost report for this item.
// If it is not given and the claimant has a lost report that matched this
// found report, the best match is linked automatically.
export const createClaim = async (foundReportId, claimantId, answer, lostReportId = null) => {
  foundReportId = idCheck(foundReportId, 'Found report id');
  claimantId = idCheck(claimantId, 'User id');
  answer = claimAnswerCheck(answer);
  if (lostReportId !== null && lostReportId !== undefined && lostReportId !== '') {
    lostReportId = idCheck(lostReportId, 'Lost report id');
  } else {
    lostReportId = null;
  }

  const reportCol = await reports();
  const claimCol = await claims();

  const foundReport = await reportCol.findOne({_id: new ObjectId(foundReportId)});
  if (!foundReport) {
    throw new StatusError(404, 'Report not found');
  }
  if (foundReport.type !== 'found') {
    throw 'Only found reports can be claimed';
  }
  if (foundReport.userId.toString() === claimantId) {
    throw 'You cannot claim an item you reported as found';
  }
  if (!['Found', 'Claim Pending'].includes(foundReport.status)) {
    throw `This item cannot be claimed right now (status: ${foundReport.status})`;
  }

  const previous = await claimCol.findOne({
    foundReportId: foundReport._id,
    claimantId: new ObjectId(claimantId),
    status: {$in: ['Pending', 'Approved', 'Denied']}
  });
  if (previous) {
    if (previous.status === 'Denied') {
      throw 'Your earlier claim on this item was denied, so you cannot claim it again';
    }
    throw 'You already have a claim on this item';
  }

  let lostReport = null;
  if (lostReportId) {
    lostReport = await reportCol.findOne({_id: new ObjectId(lostReportId)});
    if (!lostReport) {
      throw new StatusError(404, 'Lost report not found');
    }
    if (lostReport.type !== 'lost' || lostReport.userId.toString() !== claimantId) {
      throw 'The linked report must be one of your own lost reports';
    }
    if (!['Lost', 'Claim Pending'].includes(lostReport.status)) {
      throw `Your lost report cannot be linked right now (status: ${lostReport.status})`;
    }
  } else {
    // link the claimant's best matching open lost report, if there is one
    const matchCol = await matches();
    const candidates = await matchCol
      .find({foundReportId: foundReport._id, lostUserId: new ObjectId(claimantId)})
      .sort({score: -1})
      .toArray();
    for (const m of candidates) {
      const r = await reportCol.findOne({_id: m.lostReportId});
      if (r && ['Lost', 'Claim Pending'].includes(r.status)) {
        lostReport = r;
        break;
      }
    }
  }

  const now = new Date();
  const doc = {
    foundReportId: foundReport._id,
    lostReportId: lostReport ? lostReport._id : null,
    claimantId: new ObjectId(claimantId),
    finderId: foundReport.userId,
    answer,
    status: 'Pending',
    handedOver: false,
    ownerConfirmed: false,
    createdAt: now,
    updatedAt: now,
    decidedAt: null,
    handedOverAt: null,
    returnedAt: null
  };
  const result = await claimCol.insertOne(doc);
  if (!result.acknowledged) {
    throw new StatusError(500, 'Could not save the claim');
  }
  doc._id = result.insertedId;

  await syncClaimReports(doc);

  await notify(
    foundReport.userId,
    'claim',
    `Someone submitted a claim on your found report "${foundReport.title}". Review it and approve or deny.`,
    `/reports/${foundReport._id.toString()}`
  );

  return formatClaim(doc);
};

const getClaimForFinder = async (claimId, finderId) => {
  claimId = idCheck(claimId, 'Claim id');
  finderId = idCheck(finderId, 'User id');
  const col = await claims();
  const claim = await col.findOne({_id: new ObjectId(claimId)});
  if (!claim) {
    throw new StatusError(404, 'Claim not found');
  }
  if (claim.finderId.toString() !== finderId) {
    throw new StatusError(403, 'Only the person who found the item can do this');
  }
  return claim;
};

const reportTitle = async (reportId) => {
  const reportCol = await reports();
  const report = await reportCol.findOne({_id: reportId});
  return report ? report.title : 'your item';
};

// Finder approves one claim. All other pending claims on the item are denied.
export const approveClaim = async (claimId, finderId) => {
  const claim = await getClaimForFinder(claimId, finderId);
  if (claim.status !== 'Pending') {
    throw `Only pending claims can be approved (this claim is ${claim.status})`;
  }

  const col = await claims();
  const alreadyApproved = await col.findOne({
    foundReportId: claim.foundReportId,
    status: 'Approved'
  });
  if (alreadyApproved) {
    throw 'Another claim on this item is already approved';
  }

  const now = new Date();
  // the status filter makes sure two approvals cannot both go through
  const approved = await col.findOneAndUpdate(
    {_id: claim._id, status: 'Pending'},
    {$set: {status: 'Approved', decidedAt: now, updatedAt: now}},
    {returnDocument: 'after'}
  );
  if (!approved) {
    throw 'This claim was changed by someone else. Please reload the page.';
  }

  const others = await col
    .find({foundReportId: claim.foundReportId, status: 'Pending', _id: {$ne: claim._id}})
    .toArray();
  if (others.length > 0) {
    await col.updateMany(
      {_id: {$in: others.map((c) => c._id)}},
      {$set: {status: 'Denied', decidedAt: now, updatedAt: now}}
    );
  }

  await syncClaimReports(approved);
  for (const other of others) {
    if (other.lostReportId) {
      await syncLostReportStatus(other.lostReportId);
    }
  }

  const title = await reportTitle(claim.foundReportId);
  const link = `/reports/${claim.foundReportId.toString()}`;
  await notify(
    claim.claimantId,
    'claim',
    `Your claim on "${title}" was approved. Message the finder to arrange the return.`,
    link
  );
  for (const other of others) {
    await notify(other.claimantId, 'claim', `Your claim on "${title}" was denied.`, link);
  }

  return formatClaim(approved);
};

export const denyClaim = async (claimId, finderId) => {
  const claim = await getClaimForFinder(claimId, finderId);
  if (claim.status !== 'Pending') {
    throw `Only pending claims can be denied (this claim is ${claim.status})`;
  }

  const col = await claims();
  const now = new Date();
  const denied = await col.findOneAndUpdate(
    {_id: claim._id, status: 'Pending'},
    {$set: {status: 'Denied', decidedAt: now, updatedAt: now}},
    {returnDocument: 'after'}
  );
  if (!denied) {
    throw 'This claim was changed by someone else. Please reload the page.';
  }

  await syncClaimReports(denied);

  const title = await reportTitle(claim.foundReportId);
  await notify(
    claim.claimantId,
    'claim',
    `Your claim on "${title}" was denied.`,
    `/reports/${claim.foundReportId.toString()}`
  );

  return formatClaim(denied);
};

// Finder cancels an approval when the return falls through.
// The item goes back to Found (and the linked lost report back to Lost).
export const cancelApproval = async (claimId, finderId) => {
  const claim = await getClaimForFinder(claimId, finderId);
  if (claim.status !== 'Approved') {
    throw 'Only an approved claim can be cancelled';
  }
  if (claim.ownerConfirmed) {
    throw 'This item has already been returned';
  }

  const col = await claims();
  const now = new Date();
  const cancelled = await col.findOneAndUpdate(
    {_id: claim._id, status: 'Approved', ownerConfirmed: false},
    {$set: {status: 'Cancelled', handedOver: false, handedOverAt: null, updatedAt: now}},
    {returnDocument: 'after'}
  );
  if (!cancelled) {
    throw 'This claim was changed by someone else. Please reload the page.';
  }

  await syncClaimReports(cancelled);

  const title = await reportTitle(claim.foundReportId);
  await notify(
    claim.claimantId,
    'claim',
    `The finder cancelled the approval of your claim on "${title}".`,
    `/reports/${claim.foundReportId.toString()}`
  );

  return formatClaim(cancelled);
};

// Finder says they gave the item to the claimant
export const markHandedOver = async (claimId, finderId) => {
  const claim = await getClaimForFinder(claimId, finderId);
  if (claim.status !== 'Approved') {
    throw 'Only an approved claim can be marked as handed over';
  }
  if (claim.handedOver) {
    throw 'This item is already marked as handed over';
  }

  const col = await claims();
  const now = new Date();
  const updated = await col.findOneAndUpdate(
    {_id: claim._id, status: 'Approved', handedOver: false},
    {$set: {handedOver: true, handedOverAt: now, updatedAt: now}},
    {returnDocument: 'after'}
  );
  if (!updated) {
    throw 'This claim was changed by someone else. Please reload the page.';
  }

  const title = await reportTitle(claim.foundReportId);
  await notify(
    claim.claimantId,
    'return',
    `The finder marked "${title}" as handed over. Please confirm you got it back.`,
    `/reports/${claim.foundReportId.toString()}`
  );

  return formatClaim(updated);
};

// Claimant confirms they got the item back. Both reports become Returned.
export const confirmReturn = async (claimId, claimantId) => {
  claimId = idCheck(claimId, 'Claim id');
  claimantId = idCheck(claimantId, 'User id');

  const col = await claims();
  const claim = await col.findOne({_id: new ObjectId(claimId)});
  if (!claim) {
    throw new StatusError(404, 'Claim not found');
  }
  if (claim.claimantId.toString() !== claimantId) {
    throw new StatusError(403, 'Only the person who made the claim can confirm the return');
  }
  if (claim.status !== 'Approved') {
    throw 'Only an approved claim can be confirmed';
  }
  if (!claim.handedOver) {
    throw 'The finder has not marked this item as handed over yet';
  }
  if (claim.ownerConfirmed) {
    throw 'You already confirmed this return';
  }

  const now = new Date();
  const updated = await col.findOneAndUpdate(
    {_id: claim._id, status: 'Approved', handedOver: true, ownerConfirmed: false},
    {$set: {ownerConfirmed: true, returnedAt: now, updatedAt: now}},
    {returnDocument: 'after'}
  );
  if (!updated) {
    throw 'This claim was changed by someone else. Please reload the page.';
  }

  await syncClaimReports(updated);

  const title = await reportTitle(claim.foundReportId);
  const link = `/reports/${claim.foundReportId.toString()}`;
  await notify(claim.finderId, 'return', `The owner confirmed they got "${title}" back.`, link);
  await notify(claim.claimantId, 'return', `Return of "${title}" is complete.`, link);

  return formatClaim(updated);
};

// ---------------------------------------------------------------------------
// Called by data/reports.js when a report is closed or deleted
// ---------------------------------------------------------------------------

// Cancels every pending or approved (not yet returned) claim that involves the
// report, then updates the status of the other reports involved.
export const cancelClaimsForReport = async (reportId) => {
  reportId = idCheck(reportId, 'Report id');
  const id = new ObjectId(reportId);
  const col = await claims();

  const active = await col
    .find({
      $or: [{foundReportId: id}, {lostReportId: id}],
      status: {$in: ['Pending', 'Approved']},
      ownerConfirmed: false
    })
    .toArray();
  if (active.length === 0) {
    return 0;
  }

  const now = new Date();
  await col.updateMany(
    {_id: {$in: active.map((c) => c._id)}},
    {$set: {status: 'Cancelled', handedOver: false, handedOverAt: null, updatedAt: now}}
  );

  for (const claim of active) {
    await syncClaimReports(claim);
    const title = await reportTitle(claim.foundReportId);
    const link = `/reports/${claim.foundReportId.toString()}`;
    // tell whoever did not close or delete the report
    const closedByFinder = claim.foundReportId.equals(id);
    await notify(
      closedByFinder ? claim.claimantId : claim.finderId,
      'claim',
      `A claim on "${title}" was cancelled because a report was closed or removed.`,
      link
    );
  }

  return active.length;
};

// Cleans up claims after a report is deleted: claims on a deleted found report
// are removed, and a deleted lost report is unlinked from its claims.
export const detachClaimsFromReport = async (reportId) => {
  reportId = idCheck(reportId, 'Report id');
  const id = new ObjectId(reportId);
  const col = await claims();
  await col.deleteMany({foundReportId: id});
  await col.updateMany({lostReportId: id}, {$set: {lostReportId: null}});
};
