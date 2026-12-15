import {flags, reports, claims} from '../config/mongoCollections.js';
import {ObjectId} from 'mongodb';
import {idCheck, flagTargetTypeCheck, flagReasonCheck, flagDetailsCheck} from '../helpers.js';
import {formatDate} from './admin.js';

export const createFlag = async (userId, targetType, targetId, reason, details) => {
  userId = idCheck(userId, 'User id');
  targetType = flagTargetTypeCheck(targetType);
  targetId = idCheck(targetId, `${targetType} id`);
  reason = flagReasonCheck(reason);
  details = flagDetailsCheck(details);

  const targetCol = targetType === 'report' ? await reports() : await claims();
  const target = await targetCol.findOne({_id: new ObjectId(targetId)});
  if (!target) {
    throw `that ${targetType} no longer exists`;
  }

  const ownerId = targetType === 'report' ? target.userId : target.claimantId;
  if (ownerId && ownerId.toString() === userId) {
    throw `you cannot flag your own ${targetType}`;
  }

  const flagCol = await flags();
  const alreadyFlagged = await flagCol.findOne({
    flaggedBy: new ObjectId(userId),
    targetType: targetType,
    targetId: new ObjectId(targetId),
    status: 'Open'
  });
  if (alreadyFlagged) {
    throw `you already flagged this ${targetType}, and an admin will review it`;
  }

  const newFlag = {
    flaggedBy: new ObjectId(userId),
    targetType: targetType,
    targetId: new ObjectId(targetId),
    reason: reason,
    details: details,
    status: 'Open',
    reviewedBy: null,
    adminNote: null,
    createdAt: new Date(),
    resolvedAt: null
  };

  const insertInfo = await flagCol.insertOne(newFlag);
  if (!insertInfo.acknowledged || !insertInfo.insertedId) {
    throw new Error('Could not save the flag');
  }
  return {flagCreated: true};
};

export const getOpenFlags = async () => {
  const flagCol = await flags();
  const list = await flagCol
    .aggregate([
      {$match: {status: 'Open'}},
      {$sort: {createdAt: 1}},
      {$lookup: {from: 'users', localField: 'flaggedBy', foreignField: '_id', as: 'flagger'}},
      {$lookup: {from: 'reports', localField: 'targetId', foreignField: '_id', as: 'report'}},
      {$lookup: {from: 'claims', localField: 'targetId', foreignField: '_id', as: 'claim'}}
    ])
    .toArray();

  const reportCol = await reports();
  const claimedReportIds = list
    .filter((f) => f.claim[0])
    .map((f) => f.claim[0].foundReportId);
  const claimedReports = await reportCol.find({_id: {$in: claimedReportIds}}).toArray();
  const titleById = new Map(claimedReports.map((r) => [r._id.toString(), r.title]));

  return list.map((f) => {
    let targetTitle = `Removed ${f.targetType}`;
    let link = null;

    if (f.targetType === 'report' && f.report[0]) {
      targetTitle = f.report[0].title;
      link = `/reports/${f.report[0]._id.toString()}`;
    }
    if (f.targetType === 'claim' && f.claim[0]) {
      const reportId = f.claim[0].foundReportId.toString();
      targetTitle = `Claim on "${titleById.get(reportId) || 'a removed report'}"`;
      link = `/reports/${reportId}`;
    }

    return {
      _id: f._id.toString(),
      targetType: f.targetType,
      targetId: f.targetId.toString(),
      targetTitle: targetTitle,
      link: link,
      canRemoveReport: f.targetType === 'report' && !!f.report[0],
      reason: f.reason,
      details: f.details,
      flaggedBy: f.flagger[0] ? f.flagger[0].username : 'deleted user',
      flaggedDate: formatDate(f.createdAt)
    };
  });
};

export const reviewFlag = async (flagId, adminId, status, adminNote) => {
  flagId = idCheck(flagId, 'Flag id');
  adminId = idCheck(adminId, 'Admin id');
  if (status !== 'Resolved' && status !== 'Dismissed') {
    throw `status must be Resolved or Dismissed`;
  }
  adminNote = flagDetailsCheck(adminNote);

  const flagCol = await flags();
  const result = await flagCol.updateOne(
    {_id: new ObjectId(flagId), status: 'Open'},
    {
      $set: {
        status: status,
        reviewedBy: new ObjectId(adminId),
        adminNote: adminNote,
        resolvedAt: new Date()
      }
    }
  );
  if (result.matchedCount === 0) {
    throw `that flag was not found or was already reviewed`;
  }
  return {reviewed: true};
};

export const resolveFlagsForReport = async (reportId, adminId) => {
  reportId = idCheck(reportId, 'Report id');
  adminId = idCheck(adminId, 'Admin id');

  const flagCol = await flags();
  await flagCol.updateMany(
    {targetType: 'report', targetId: new ObjectId(reportId), status: 'Open'},
    {
      $set: {
        status: 'Resolved',
        reviewedBy: new ObjectId(adminId),
        adminNote: 'Report removed by an admin',
        resolvedAt: new Date()
      }
    }
  );
};