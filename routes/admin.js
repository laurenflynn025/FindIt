import { Router } from "express";
import {getAdminStats, getAllReportsForAdmin} from '../data/admin.js';
import { removeReport } from "../data/reports.js";
import { idCheck } from "../helpers.js";
import { requireAuthentication, requireAdmin } from "../middleware.js";
import {renderError} from './routeUtils.js';

const router = Router();

router.get('/', requireAuthentication, requireAdmin, async (req, res) => {
    try {
        const stats = await getAdminStats();
        const allReports = await getAllReportsForAdmin();

        const message = req.session.adminMessage;
        delete req.session.adminMessage;

        return res.render('admin', {
            title: 'Admin Dashboard',
            stats: stats, 
            reports: allReports,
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
        req.session.adminMessage = `Removed "${result.report.title}" and its matches and claims.`;
        return res.redirect('/admin');
    } catch (e){
        return renderError(res, e);
    }
});

export default router;
