import {Router} from 'express';
import {requireAuthentication} from '../middleware.js';
import {claimsData} from '../data/index.js';
import {idCheck, claimAnswerCheck} from '../helpers.js';
import {
  sessionUserId,
  clean,
  wantsJson,
  renderError,
  sendJsonError,
  requireAuthJson
} from './routeUtils.js';

const router = Router();

// Submit a claim on a found report. Sent with fetch() from the report page
// (JSON in, JSON out). Without JavaScript the plain form post still works and
// redirects back to the report.
router.post('/', (req, res, next) => {
  if (wantsJson(req)) {
    return requireAuthJson(req, res, next);
  }
  return requireAuthentication(req, res, next);
}, async (req, res) => {
  const body = req.body || {};
  const json = wantsJson(req);
  let reportId;
  try {
    reportId = idCheck(clean(body.reportId), 'Report id');
    const answer = claimAnswerCheck(clean(body.answer));
    let lostReportId = clean(body.lostReportId);
    if (lostReportId === undefined || lostReportId === null || String(lostReportId).trim() === '') {
      lostReportId = null;
    } else {
      lostReportId = idCheck(lostReportId, 'Lost report id');
    }

    const claim = await claimsData.createClaim(
      reportId,
      sessionUserId(req),
      answer,
      lostReportId
    );

    if (json) {
      return res.status(201).json({
        success: true,
        claim: {_id: claim._id, status: claim.status},
        message: 'Your claim was sent. The finder will review your answer and you will get a notification.'
      });
    }
    return res.redirect(`/reports/${reportId}`);
  } catch (e) {
    if (json) {
      return sendJsonError(res, e);
    }
    return renderError(res, e);
  }
});

// Return flow buttons on the report page. Each one redirects back to the
// report the user was looking at (reportId in the form) or the found report.
const returnAction = (action) => async (req, res) => {
  try {
    const claimId = idCheck(req.params.id, 'Claim id');
    const userId = sessionUserId(req);
    const claim = await action(claimId, userId);

    let backTo = claim.foundReportId;
    const formReportId = clean((req.body || {}).reportId);
    if (formReportId) {
      backTo = idCheck(formReportId, 'Report id');
    }
    return res.redirect(`/reports/${backTo}`);
  } catch (e) {
    return renderError(res, e);
  }
};

router.post('/:id/handed-over', requireAuthentication, returnAction(claimsData.markHandedOver));
router.post('/:id/confirm-return', requireAuthentication, returnAction(claimsData.confirmReturn));
router.post('/:id/cancel-approval', requireAuthentication, returnAction(claimsData.cancelApproval));

// Claim review page buttons. Redirect back to the review page.
const decideAction = (action) => async (req, res) => {
  try {
    const claimId = idCheck(req.params.id, 'Claim id');
    const claim = await action(claimId, sessionUserId(req));
    return res.redirect(`/reports/${claim.foundReportId}/claims`);
  } catch (e) {
    return renderError(res, e);
  }
};

router.post('/:id/approve', requireAuthentication, decideAction(claimsData.approveClaim));
router.post('/:id/deny', requireAuthentication, decideAction(claimsData.denyClaim));

export default router;
