import { Router } from "express";
import xss from 'xss';                                                                   
import {getAdminStats, getAllReportsForAdmin} from '../data/admin.js';
import { removeReport } from "../data/reports.js";
import {getOpenFlags, reviewFlag, resolveFlagsForReport} from '../data/flags.js';       
import { idCheck } from "../helpers.js";
import { requireAuthentication, requireAdmin } from "../middleware.js";
import {renderError} from './routeUtils.js';

const router = Router();

router.get('/', requireAuthentication, requireAdmin, async (req, res) => {
    try {
        const stats = await getAdminStats();
        const allReports = await getAllReportsForAdmin();
        const flagList = await getOpenFlags();                                           

        const message = req.session.adminMessage;
        delete req.session.adminMessage;

        return res.render('admin', {
            title: 'Admin Dashboard',
            stats: stats,
            reports: allReports,
            flags: flagList,                                                             
            message: message
        });
    } catch (e) {
        return renderError(res, e);
    }
});

router.post('/reports/:id/delete', requireAuthentication, requireAdmin, async (req, res) => {
    try {
        const reportId = idCheck(req.params.id, 'Report id');
        const result = await removeReport(reportId);
        await resolveFlagsForReport(reportId, req.session.user._id);                    
        req.session.adminMessage = `Removed "${result.report.title}" and its matches and claims.`;
        return res.redirect('/admin');
    } catch (e){
        return renderError(res, e);
    }
});

router.post('/flags/:id/review', requireAuthentication, requireAdmin, async (req, res) => {
    try {
        const flagId = idCheck(req.params.id, 'Flag id');
        const body = req.body || {};
        const decision = xss(String(body.decision || ''));
        if (decision !== 'Resolved' && decision !== 'Dismissed') {
            throw 'Choose Resolve or Dismiss';
        }
        const adminNote = xss(String(body.adminNote || ''));

        await reviewFlag(flagId, req.session.user._id, decision, adminNote);
        req.session.adminMessage = decision === 'Resolved' ? 'Flag marked as resolved.' : 'Flag dismissed.';
        return res.redirect('/admin');
    } catch (e) {
        return renderError(res, e);
    }
});

export default router;