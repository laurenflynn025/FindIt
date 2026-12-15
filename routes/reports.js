import {Router} from 'express';
import {requireAuthentication} from '../middleware.js';
import {reportsData, claimsData} from '../data/index.js';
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
  todayString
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

router.post('/', requireAuthentication, async (req, res) => {
  const {info, errors, values} = readReportForm(req.body || {});
  if (errors.length > 0) {
    return res
      .status(400)
      .render('reports/new', reportFormView(values, {title: 'Report an item', errors}));
  }
  try {
    const report = await reportsData.createReport(sessionUserId(req), info);
    return res.redirect(`/reports/${report._id}`);
  } catch (e) {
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
      verificationQuestion: report.verificationQuestion
    };
    return res.render(
      'reports/edit',
      reportFormView(values, {title: `Edit: ${report.title}`})
    );
  } catch (e) {
    return renderError(res, e);
  }
});

router.post('/:id/edit', requireAuthentication, async (req, res) => {
  let report;
  try {
    report = await getOwnedReport(req);
  } catch (e) {
    return renderError(res, e);
  }

  const {info, errors, values} = readReportForm(req.body || {}, report.type);
  values._id = report._id;
  const editTitle = `Edit: ${report.title}`;
  if (errors.length > 0) {
    return res
      .status(400)
      .render('reports/edit', reportFormView(values, {title: editTitle, errors}));
  }
  try {
    const {type, ...updates} = info;
    await reportsData.updateReport(report._id, updates);
    return res.redirect(`/reports/${report._id}`);
  } catch (e) {
    if (typeof e === 'string') {
      return res
        .status(400)
        .render('reports/edit', reportFormView(values, {title: editTitle, errors: [e]}));
    }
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
