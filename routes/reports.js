import {Router} from 'express';
import {requireAuthentication} from '../middleware.js';
import {reportsData, claimsData, matchesData} from '../data/index.js';
import {MATCH_WEIGHTS} from '../data/matches.js';
import {idCheck, REPORT_CATEGORIES, StatusError} from '../helpers.js';
import {
  sessionUserId,
  isAdminSession,
  clean,
  renderError,
  sendJsonError,
  statusClass,
  formatDateTime,
  readReportForm,
  reportFormView,
  todayString,
  readPhotoUpload,
  checkPhotoFiles,
  savePhotoFiles
} from './routeUtils.js';

const router = Router();

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

router.get('/new', requireAuthentication, async (req, res) => {
  try {
    let type = '';
    if (req.query.type === 'lost' || req.query.type === 'found') {
      type = req.query.type;
    }
    return res.render(
      'reports/new',
      reportFormView({type}, {title: 'Report an item'})
    );
  } catch (e) {
    return renderError(res, e);
  }
});

router.post('/', requireAuthentication, readPhotoUpload, async (req, res) => {
  const {info, errors, values} = readReportForm(req.body || {});
  errors.push(...req.photoErrors, ...checkPhotoFiles(req.files));
  if (errors.length > 0) {
    return res
      .status(400)
      .render('reports/new', reportFormView(values, {title: 'Report an item', errors}));
  }
  let photos = [];
  try {
    photos = await savePhotoFiles(req.files);
    const report = await reportsData.createReport(sessionUserId(req), {...info, photos});
    return res.redirect(`/reports/${report._id}`);
  } catch (e) {
    await reportsData.deletePhotoFiles(photos);
    if (typeof e === 'string') {
      return res
        .status(400)
        .render('reports/new', reportFormView(values, {title: 'Report an item', errors: [e]}));
    }
    return renderError(res, e);
  }
});

// ---------------------------------------------------------------------------
// Map view (pins loaded with AJAX from /reports/map/data)
// ---------------------------------------------------------------------------

router.get('/map', async (req, res) => {
  try {
    return res.render('reports/map', {
      title: 'Map of lost and found items',
      categories: REPORT_CATEGORIES,
      maxDate: todayString()
    });
  } catch (e) {
    return renderError(res, e);
  }
});

// JSON for the map pins. Accepts the same filters as the search list:
// keyword, category, type, dateFrom, dateTo, latitude, longitude, distance
router.get('/map/data', async (req, res) => {
  try {
    const raw = {};
    for (const field of [
      'keyword',
      'category',
      'type',
      'dateFrom',
      'dateTo',
      'latitude',
      'longitude',
      'distance'
    ]) {
      const value = req.query[field];
      if (Array.isArray(value)) {
        throw `${field} can only be given once`;
      }
      if (value !== undefined) {
        raw[field] = clean(value);
      }
    }
    const filters = reportsData.reportFiltersCheck(raw);
    const list = await reportsData.getAllReports(filters);
    const pins = list.map((r) => ({
      _id: r._id,
      type: r.type,
      title: r.title,
      category: r.category,
      status: r.status,
      date: r.dateString,
      latitude: r.latitude,
      longitude: r.longitude,
      locationDescription: r.locationDescription || '',
      distanceMiles: r.distanceMiles
    }));
    return res.json({count: pins.length, reports: pins});
  } catch (e) {
    return sendJsonError(res, e);
  }
});

// ---------------------------------------------------------------------------
// Match list: ranked matches for each of the signed-in user's open reports,
// with distance, days apart, and Message / Claim buttons.
// Defined before /:id so "matches" is not read as a report id.
// ---------------------------------------------------------------------------

const CLAIMABLE_STATUSES = ['Found', 'Claim Pending'];

// "same day" or "3 days apart". daysApart can be -1 when an item was found
// the day before it was lost (matching allows one day for time zones).
const daysApartText = (daysApart) => {
  const days = Math.abs(daysApart);
  if (days === 0) {
    return 'same day';
  }
  return `${days} day${days === 1 ? '' : 's'} apart`;
};

// Turns a match's saved breakdown (each part from 0 to 1) into rows for the
// "Why this matched" list: points earned out of the most each part can add.
const breakdownRows = (match) => {
  const b = match.breakdown;
  if (!b) {
    return [];
  }
  const parts = [
    {
      label: 'Category',
      value: b.category,
      weight: MATCH_WEIGHTS.category,
      detail: b.category === 1 ? 'Same category' : 'Different category'
    },
    {
      label: 'Description',
      value: b.keywords,
      weight: MATCH_WEIGHTS.keywords,
      detail: `${Math.round(b.keywords * 100)}% keyword similarity`
    },
    {
      label: 'Distance',
      value: b.distance,
      weight: MATCH_WEIGHTS.distance,
      detail:
        match.distanceMiles < 0.1
          ? 'Less than 0.1 miles apart'
          : `${Math.round(match.distanceMiles * 10) / 10} miles apart`
    },
    {
      label: 'Date',
      value: b.date,
      weight: MATCH_WEIGHTS.date,
      detail: daysApartText(match.daysApart)
    }
  ];
  return parts.map((part) => ({
    label: part.label,
    detail: part.detail,
    points: Math.round(part.value * part.weight * 100),
    max: Math.round(part.weight * 100)
  }));
};

router.get('/matches', requireAuthentication, async (req, res) => {
  try {
    const userId = sessionUserId(req);
    const myReports = await reportsData.getAllReports({userId});

    const groups = [];
    let totalMatches = 0;
    for (const mine of myReports) {
      const list = await matchesData.getMatchesForReport(mine._id);
      const items = [];
      for (const match of list) {
        const other = match.otherReport;
        const item = {
          _id: match._id,
          score: match.score,
          distanceText:
            match.distanceMiles < 0.1
              ? 'less than 0.1 miles'
              : `${Math.round(match.distanceMiles * 10) / 10} miles`,
          daysApartText: daysApartText(match.daysApart),
          breakdown: breakdownRows(match),
          other: {
            _id: other._id,
            title: other.title,
            category: other.category,
            dateString: other.dateString,
            status: other.status,
            statusClass: statusClass(other.status),
            type: other.type,
            typeLabel: other.type === 'lost' ? 'Lost' : 'Found'
          }
        };

        // Claim button: only when my report is lost and theirs is a found
        // item that can still be claimed. If I already claimed it, show that.
        if (mine.type === 'lost' && other.type === 'found') {
          const myClaim = await claimsData.getUserClaimForReport(other._id, userId);
          if (myClaim && myClaim.status !== 'Cancelled') {
            item.myClaimStatus = myClaim.status;
          } else if (CLAIMABLE_STATUSES.includes(other.status)) {
            item.canClaim = true;
          }
        }
        items.push(item);
      }
      totalMatches += items.length;
      groups.push({
        report: {
          _id: mine._id,
          title: mine.title,
          dateString: mine.dateString,
          status: mine.status,
          statusClass: statusClass(mine.status),
          type: mine.type,
          typeLabel: mine.type === 'lost' ? 'Lost' : 'Found'
        },
        matches: items,
        hasMatches: items.length > 0
      });
    }

    return res.render('reports/matches', {
      title: 'My matches',
      groups,
      hasReports: groups.length > 0,
      totalMatches
    });
  } catch (e) {
    return renderError(res, e);
  }
});

// ---------------------------------------------------------------------------
// View
// ---------------------------------------------------------------------------

router.get('/:id', async (req, res) => {
  try {
    const reportId = idCheck(req.params.id, 'Report id');
    const report = await reportsData.getReportById(reportId);
    const viewerId = sessionUserId(req);
    const isOwner = viewerId === report.userId;
    const isOpen = !['Returned', 'Closed'].includes(report.status);

    const view = {
      title: report.title,
      report: {
        ...report,
        isLost: report.type === 'lost',
        isFound: report.type === 'found',
        typeLabel: report.type === 'lost' ? 'Lost' : 'Found',
        statusClass: statusClass(report.status),
        createdAtText: formatDateTime(report.createdAt),
        hasPhotos: report.photos && report.photos.length > 0
      },
      isLoggedIn: Boolean(viewerId),
      isOwner,
      canEdit: isOwner && isOpen,
      canClose: isOwner && isOpen,
      canDelete: isOwner || isAdminSession(req)
    };

    // claims: count for the finder, claim form for other signed-in users
    if (report.type === 'found' && isOwner) {
      const list = await claimsData.getClaimsForReport(reportId);
      view.pendingClaimCount = list.filter((c) => c.status === 'Pending').length;
      view.canReviewClaims = true;
    }
    if (report.type === 'found' && viewerId && !isOwner) {
      const myClaim = await claimsData.getUserClaimForReport(reportId, viewerId);
      const claimable = ['Found', 'Claim Pending'].includes(report.status);
      view.myClaim = myClaim;
      if (myClaim) {
        view.myClaimPending = myClaim.status === 'Pending';
        view.myClaimApproved = myClaim.status === 'Approved';
        view.myClaimDenied = myClaim.status === 'Denied';
        view.myClaimCancelled = myClaim.status === 'Cancelled';
      }
      view.canClaim =
        claimable && (!myClaim || myClaim.status === 'Cancelled');
      if (view.canClaim) {
        const myLost = await reportsData.getAllReports({type: 'lost', userId: viewerId});
        view.myLostReports = myLost.filter((r) =>
          ['Lost', 'Claim Pending'].includes(r.status)
        );
      }
    }

    // messaging: let other signed-in users link one of their own reports
    if (viewerId && !isOwner) {
      const oppositeType = report.type === 'lost' ? 'found' : 'lost';
      view.myOppositeReports = await reportsData.getAllReports({
        type: oppositeType,
        userId: viewerId
      });
      view.oppositeTypeLabel = oppositeType;
    }

    // return flow for the approved claim, shown to the finder and the claimant
    const approved = await claimsData.getApprovedClaimForReport(reportId);
    if (approved && viewerId) {
      const isFinder = approved.finderId === viewerId;
      const isClaimant = approved.claimantId === viewerId;
      if (isFinder || isClaimant) {
        view.returnFlow = {
          ...approved,
          isFinder,
          isClaimant,
          returned: approved.ownerConfirmed,
          waitingForOwner: approved.handedOver && !approved.ownerConfirmed,
          canMarkHandedOver: isFinder && !approved.handedOver && !approved.ownerConfirmed,
          canCancel: isFinder && !approved.ownerConfirmed,
          canConfirm: isClaimant && approved.handedOver && !approved.ownerConfirmed,
          otherUsername: isFinder ? approved.claimantUsername : approved.finderUsername
        };
      }
    }

    return res.render('reports/show', view);
  } catch (e) {
    return renderError(res, e);
  }
});

// ---------------------------------------------------------------------------
// Edit (creator only)
// ---------------------------------------------------------------------------

const getOwnedReport = async (req) => {
  const reportId = idCheck(req.params.id, 'Report id');
  const report = await reportsData.getReportById(reportId);
  if (report.userId !== sessionUserId(req)) {
    throw new StatusError(403, 'Only the person who created this report can change it');
  }
  return report;
};

// ---------------------------------------------------------------------------
// Claim review: the finder sees every claim on their found report with
// the claimant's answer, and approves or denies pending ones.
// The buttons post to /claims/:id/approve and /claims/:id/deny.
// ---------------------------------------------------------------------------

router.get('/:id/claims', requireAuthentication, async (req, res) => {
  try {
    const report = await getOwnedReport(req);
    if (report.type !== 'found') {
      throw 'Only found reports have claims to review';
    }
    const list = await claimsData.getClaimsForReport(report._id);
    const hasApproved = list.some((c) => c.status === 'Approved');
    const reportOpen = ['Found', 'Claim Pending'].includes(report.status);

    const toView = (c) => ({
      _id: c._id,
      claimantUsername: c.claimantUsername || 'Unknown user',
      answer: c.answer,
      status: c.status,
      statusClass: statusClass(c.status),
      createdAtText: formatDateTime(c.createdAt),
      decidedAtText: c.decidedAt ? formatDateTime(c.decidedAt) : null,
      lostReportId: c.lostReportId,
      canDecide: c.status === 'Pending' && !hasApproved && reportOpen
    });
    const pending = list.filter((c) => c.status === 'Pending').map(toView);
    const decided = list.filter((c) => c.status !== 'Pending').map(toView);

    return res.render('reports/claims', {
      title: `Claims: ${report.title}`,
      report: {
        _id: report._id,
        title: report.title,
        status: report.status,
        statusClass: statusClass(report.status),
        verificationQuestion: report.verificationQuestion
      },
      pending,
      decided,
      hasPending: pending.length > 0,
      hasDecided: decided.length > 0,
      hasApproved,
      reportOpen
    });
  } catch (e) {
    return renderError(res, e);
  }
});

router.get('/:id/edit', requireAuthentication, async (req, res) => {
  try {
    const report = await getOwnedReport(req);
    if (['Returned', 'Closed'].includes(report.status)) {
      throw `A ${report.status.toLowerCase()} report cannot be edited`;
    }
    const values = {
      _id: report._id,
      type: report.type,
      title: report.title,
      description: report.description,
      category: report.category,
      date: report.dateString,
      latitude: report.latitude,
      longitude: report.longitude,
      locationDescription: report.locationDescription,
      verificationQuestion: report.verificationQuestion,
      photos: report.photos
    };
    return res.render(
      'reports/edit',
      reportFormView(values, {title: `Edit: ${report.title}`})
    );
  } catch (e) {
    return renderError(res, e);
  }
});

router.post('/:id/edit', requireAuthentication, readPhotoUpload, async (req, res) => {
  let report;
  try {
    report = await getOwnedReport(req);
  } catch (e) {
    return renderError(res, e);
  }

  const body = req.body || {};
  const {info, errors, values} = readReportForm(body, report.type);
  values._id = report._id;
  const currentPhotos = report.photos || [];
  values.photos = currentPhotos;
  const editTitle = `Edit: ${report.title}`;

  // photos the user ticked to remove must be ones this report has
  let toRemove = body.removePhotos;
  if (toRemove === undefined) {
    toRemove = [];
  } else if (!Array.isArray(toRemove)) {
    toRemove = [toRemove];
  }
  toRemove = toRemove.map(clean);
  if (toRemove.some((p) => !currentPhotos.includes(p))) {
    errors.push('You can only remove photos that belong to this report');
  }
  const keptPhotos = currentPhotos.filter((p) => !toRemove.includes(p));
  errors.push(...req.photoErrors, ...checkPhotoFiles(req.files, keptPhotos.length));

  if (errors.length > 0) {
    return res
      .status(400)
      .render('reports/edit', reportFormView(values, {title: editTitle, errors}));
  }
  let newPhotos = [];
  try {
    newPhotos = await savePhotoFiles(req.files);
    const {type, ...updates} = info;
    await reportsData.updateReport(report._id, {...updates, photos: [...keptPhotos, ...newPhotos]});
    await reportsData.deletePhotoFiles(currentPhotos.filter((p) => toRemove.includes(p)));
    return res.redirect(`/reports/${report._id}`);
  } catch (e) {
    await reportsData.deletePhotoFiles(newPhotos);
    if (typeof e === 'string') {
      return res
        .status(400)
        .render('reports/edit', reportFormView(values, {title: editTitle, errors: [e]}));
    }
    return renderError(res, e);
  }
});

// ---------------------------------------------------------------------------
// Close: the creator closes a report before it is returned.
// updateStatus cancels open claims and removes the report's matches.
// ---------------------------------------------------------------------------
router.post('/:id/close', requireAuthentication, async (req, res) => {
  try {
    const report = await getOwnedReport(req);
    if (['Returned', 'Closed'].includes(report.status)) {
      throw `This report is already ${report.status.toLowerCase()}`;
    }
    await reportsData.updateStatus(report._id, 'Closed');
    return res.redirect(`/reports/${report._id}`);
  } catch (e) {
    return renderError(res, e);
  }
});

// ---------------------------------------------------------------------------
// Delete (creator or admin). Also removes the report's matches and claims.
// ---------------------------------------------------------------------------

router.post('/:id/delete', requireAuthentication, async (req, res) => {
  try {
    const reportId = idCheck(req.params.id, 'Report id');
    const report = await reportsData.getReportById(reportId);
    if (report.userId !== sessionUserId(req) && !isAdminSession(req)) {
      throw new StatusError(403, 'Only the person who created this report can delete it');
    }
    await reportsData.removeReport(reportId);
    return res.render('reports/deleted', {
      title: 'Report deleted',
      reportTitle: report.title
    });
  } catch (e) {
    return renderError(res, e);
  }
});

export default router;
