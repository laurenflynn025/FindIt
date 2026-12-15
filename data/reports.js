import {ObjectId} from 'mongodb';
import fs from 'fs/promises';
import path from 'path';
import {reports} from '../config/mongoCollections.js';
import {
  idCheck,
  stringCheck,
  titleCheck,
  descriptionCheck,
  categoryCheck,
  reportTypeCheck,
  reportDateCheck,
  latitudeCheck,
  longitudeCheck,
  distanceCheck,
  locationDescriptionCheck,
  verificationQuestionCheck,
  reportStatusCheck,
  OPEN_STATUSES,
  MAX_PHOTOS,
  StatusError
} from '../helpers.js';
import {formatReport} from './reportFormat.js';
import {
  runMatchingForReport,
  removeMatchesForReport,
  distanceInMiles
} from './matches.js';
import {cancelClaimsForReport, detachClaimsFromReport} from './claims.js';

// Report document:
// {
//   _id,
//   userId (ObjectId)            - creator
//   type: 'lost' | 'found'
//   title, description, category
//   date (Date, midnight UTC)    - when the item was lost or found
//   location: {type: 'Point', coordinates: [longitude, latitude]}  (GeoJSON)
//   locationDescription          - optional, e.g. "2nd floor of the library"
//   photos: [paths under /public/uploads]
//   verificationQuestion         - found reports only (null for lost reports)
//   status: Lost | Found | Claim Pending | Approved | Returned | Closed
//   createdAt, updatedAt
// }
//
// Functions return reports with string ids plus latitude, longitude and
// dateString (YYYY-MM-DD) for convenience (see data/reportFormat.js).

const EARTH_RADIUS_MILES = 3958.8;

export const ensureReportIndexes = async () => {
  const col = await reports();
  await col.createIndex({location: '2dsphere'});
  await col.createIndex(
    {title: 'text', description: 'text'},
    {weights: {title: 3, description: 1}, name: 'report_text_index'}
  );
  await col.createIndex({userId: 1});
  await col.createIndex({type: 1, status: 1});
};

const photosCheck = (photos) => {
  if (photos === undefined || photos === null) {
    return [];
  }
  if (!Array.isArray(photos)) {
    throw 'Photos must be an array of paths';
  }
  if (photos.length > MAX_PHOTOS) {
    throw `A report can have at most ${MAX_PHOTOS} photos`;
  }
  return photos.map((p) => {
    const photoPath = stringCheck(p, 'Photo path', 1, 200);
    if (!/^\/public\/uploads\/[A-Za-z0-9._-]+$/.test(photoPath) || photoPath.includes('..')) {
      throw 'Photo paths must be inside /public/uploads/';
    }
    return photoPath;
  });
};

// Deletes uploaded photo files from public/uploads. Files that are already gone are skipped.
export const deletePhotoFiles = async (photos) => {
  if (!Array.isArray(photos)) {
    return;
  }
  for (const p of photos) {
    if (typeof p !== 'string' || !p.startsWith('/public/uploads/')) {
      continue;
    }
    try {
      await fs.unlink(path.join('public', 'uploads', path.basename(p)));
    } catch (e) {
      // the file was already removed
    }
  }
};

// Checks every field of a report form. Used by createReport and updateReport.
// `type` decides whether the verification question is required.
const reportFieldsCheck = (info, type) => {
  if (!info || typeof info !== 'object') {
    throw 'Report details must be provided';
  }
  const fields = {
    title: titleCheck(info.title),
    description: descriptionCheck(info.description),
    category: categoryCheck(info.category),
    date: reportDateCheck(info.date),
    location: {
      type: 'Point',
      coordinates: [longitudeCheck(info.longitude), latitudeCheck(info.latitude)]
    },
    locationDescription: locationDescriptionCheck(info.locationDescription)
  };
  fields.verificationQuestion =
    type === 'found' ? verificationQuestionCheck(info.verificationQuestion) : null;
  return fields;
};

// reportInfo: {type, title, description, category, date (YYYY-MM-DD),
//              latitude, longitude, locationDescription?, verificationQuestion?
//              (required for found reports), photos?}
export const createReport = async (userId, reportInfo) => {
  userId = idCheck(userId, 'User id');
  if (!reportInfo || typeof reportInfo !== 'object') {
    throw 'Report details must be provided';
  }
  const type = reportTypeCheck(reportInfo.type);
  const fields = reportFieldsCheck(reportInfo, type);
  const photos = photosCheck(reportInfo.photos);

  const now = new Date();
  const doc = {
    userId: new ObjectId(userId),
    type,
    ...fields,
    photos,
    status: type === 'lost' ? 'Lost' : 'Found',
    createdAt: now,
    updatedAt: now
  };

  const col = await reports();
  const result = await col.insertOne(doc);
  if (!result.acknowledged || !result.insertedId) {
    throw new StatusError(500, 'Could not create the report');
  }

  const id = result.insertedId.toString();
  await runMatchingForReport(id);
  return getReportById(id);
};

export const getReportById = async (reportId) => {
  reportId = idCheck(reportId, 'Report id');
  const col = await reports();
  const report = await col.findOne({_id: new ObjectId(reportId)});
  if (!report) {
    throw new StatusError(404, 'Report not found');
  }
  return formatReport(report);
};

// Checks search/map filters. Every filter is optional.
// raw: {keyword, category, type, dateFrom, dateTo, latitude, longitude,
//       distance (miles), userId, includeClosed}
// Returns only the filters that were given, cleaned up.
export const reportFiltersCheck = (raw = {}) => {
  if (!raw || typeof raw !== 'object') {
    throw 'Filters must be an object';
  }
  const isGiven = (v) =>
    v !== undefined && v !== null && !(typeof v === 'string' && v.trim() === '');
  const filters = {};

  if (isGiven(raw.keyword)) {
    filters.keyword = stringCheck(raw.keyword, 'Keyword', 1, 100);
  }
  if (isGiven(raw.category)) {
    filters.category = categoryCheck(raw.category);
  }
  if (isGiven(raw.type)) {
    filters.type = reportTypeCheck(raw.type);
  }
  if (isGiven(raw.dateFrom)) {
    filters.dateFrom = reportDateCheck(raw.dateFrom, 'Start date');
  }
  if (isGiven(raw.dateTo)) {
    filters.dateTo = reportDateCheck(raw.dateTo, 'End date');
  }
  if (filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo) {
    throw 'Start date must be on or before the end date';
  }

  const hasLat = isGiven(raw.latitude);
  const hasLng = isGiven(raw.longitude);
  const hasDistance = isGiven(raw.distance);
  if (hasDistance || hasLat || hasLng) {
    if (!(hasDistance && hasLat && hasLng)) {
      throw 'To filter by distance, choose a location and a distance';
    }
    filters.latitude = latitudeCheck(raw.latitude);
    filters.longitude = longitudeCheck(raw.longitude);
    filters.distance = distanceCheck(raw.distance);
  }

  if (isGiven(raw.userId)) {
    filters.userId = idCheck(raw.userId, 'User id');
  }
  if (raw.includeClosed === true || raw.includeClosed === 'true') {
    filters.includeClosed = true;
  }
  return filters;
};

// Returns reports that pass the filters (see reportFiltersCheck).
// By default only open reports are returned (not Returned or Closed).
// With a keyword, results are sorted by text relevance; otherwise newest first.
// With a location filter, each result also has distanceMiles.
export const getAllReports = async (rawFilters = {}) => {
  const filters = reportFiltersCheck(rawFilters);
  const query = {};

  if (!filters.includeClosed) {
    query.status = {$in: OPEN_STATUSES};
  }
  if (filters.keyword) {
    query.$text = {$search: filters.keyword};
  }
  if (filters.category) {
    query.category = filters.category;
  }
  if (filters.type) {
    query.type = filters.type;
  }
  if (filters.dateFrom || filters.dateTo) {
    query.date = {};
    if (filters.dateFrom) {
      query.date.$gte = filters.dateFrom;
    }
    if (filters.dateTo) {
      query.date.$lte = filters.dateTo;
    }
  }
  if (filters.distance !== undefined) {
    query.location = {
      $geoWithin: {
        $centerSphere: [
          [filters.longitude, filters.latitude],
          filters.distance / EARTH_RADIUS_MILES
        ]
      }
    };
  }
  if (filters.userId) {
    query.userId = new ObjectId(filters.userId);
  }

  const col = await reports();
  let cursor;
  if (filters.keyword) {
    cursor = col
      .find(query, {projection: {score: {$meta: 'textScore'}}})
      .sort({score: {$meta: 'textScore'}, date: -1});
  } else {
    cursor = col.find(query).sort({date: -1, createdAt: -1});
  }
  const list = (await cursor.limit(500).toArray()).map(formatReport);

  if (filters.distance !== undefined) {
    for (const report of list) {
      report.distanceMiles =
        Math.round(
          distanceInMiles(
            filters.latitude,
            filters.longitude,
            report.latitude,
            report.longitude
          ) * 100
        ) / 100;
    }
  }
  return list;
};

// All of a user's reports (any status), newest first. Used by the profile page.
export const getReportsByUser = async (userId) => {
  userId = idCheck(userId, 'User id');
  const col = await reports();
  const list = await col
    .find({userId: new ObjectId(userId)})
    .sort({createdAt: -1})
    .toArray();
  return list.map(formatReport);
};

// updates: same fields as createReport except type and photos are optional.
// The report type cannot be changed. Matches are recalculated afterwards.
// Ownership is checked in the route.
export const updateReport = async (reportId, updates) => {
  reportId = idCheck(reportId, 'Report id');
  const col = await reports();
  const existing = await col.findOne({_id: new ObjectId(reportId)});
  if (!existing) {
    throw new StatusError(404, 'Report not found');
  }
  if (['Returned', 'Closed'].includes(existing.status)) {
    throw `A ${existing.status.toLowerCase()} report cannot be edited`;
  }
  if (updates && updates.type !== undefined && updates.type !== existing.type) {
    throw 'The report type cannot be changed. Delete the report and create a new one instead.';
  }

  const fields = reportFieldsCheck(updates, existing.type);
  if (updates.photos !== undefined) {
    fields.photos = photosCheck(updates.photos);
  }

  await col.updateOne(
    {_id: existing._id},
    {$set: {...fields, updatedAt: new Date()}}
  );

  await runMatchingForReport(reportId);
  return getReportById(reportId);
};

// Changes a report's status.
// Closed: cancels open claims on the report and removes its matches.
// Returned: removes its matches.
// (Claim-related statuses are normally set by data/claims.js.)
export const updateStatus = async (reportId, status) => {
  reportId = idCheck(reportId, 'Report id');
  status = reportStatusCheck(status);

  const col = await reports();
  const existing = await col.findOne({_id: new ObjectId(reportId)});
  if (!existing) {
    throw new StatusError(404, 'Report not found');
  }
  if (['Returned', 'Closed'].includes(existing.status)) {
    throw `This report is already ${existing.status.toLowerCase()}`;
  }
  if (existing.type === 'lost' && status === 'Found') {
    throw 'A lost report cannot have the status Found';
  }
  if (existing.type === 'found' && status === 'Lost') {
    throw 'A found report cannot have the status Lost';
  }

  await col.updateOne(
    {_id: existing._id},
    {$set: {status, updatedAt: new Date()}}
  );

  if (status === 'Closed') {
    await cancelClaimsForReport(reportId);
  }
  if (status === 'Closed' || status === 'Returned') {
    await removeMatchesForReport(reportId);
  }

  return getReportById(reportId);
};

// Deletes a report, its matches and its claims (a deleted lost report is just
// unlinked from claims). Ownership/admin rights are checked in the route.
// Conversations are kept so users do not lose their messages.
export const removeReport = async (reportId) => {
  reportId = idCheck(reportId, 'Report id');
  const col = await reports();
  const existing = await col.findOne({_id: new ObjectId(reportId)});
  if (!existing) {
    throw new StatusError(404, 'Report not found');
  }

  await cancelClaimsForReport(reportId);
  await detachClaimsFromReport(reportId);
  await removeMatchesForReport(reportId);

  const result = await col.deleteOne({_id: existing._id});
  if (result.deletedCount !== 1) {
    throw new StatusError(500, 'Could not delete the report');
  }
  await deletePhotoFiles(existing.photos);
  return {deleted: true, report: formatReport(existing)};
};
