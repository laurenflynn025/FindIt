import {Router} from 'express';
import xss from 'xss';
import {createFlag} from '../data/flags.js';
import { idCheck, flagDetailsCheck, flagTargetTypeCheck, flagReasonCheck } from '../helpers.js';

const router = Router();

const wantsJson = (req) => (req.get('Accept') || '').includes('application/json');

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const sendError = (req, res, status, message) => {
    if(wantsJson(req)) {
        return res.status(status).json({error: message});
    }
    return res.status(status).render('error', {title: 'Could not send the flag', error: message});
};

router.post('/', async (req, res) => {
    if(!req.session.user) {
        if(wantsJson(req)){
            return res.status(401).json({error: 'Sign in to flag items'});
        }
        return res.redirect('/signin');
    }

    const body = req.body || {};
    const errors = [];
    let targetType;
    let targetId;
    let reason;
    let details;

    try{
        targetType = flagTargetTypeCheck(xss(String(body.targetType || '')));
    } catch (e) {
        errors.push(e);
    }
    try {
        targetId = idCheck(xss(String(body.targetId || '')), 'item id');
    } catch (e) {
        errors.push(e);
    }
    try {
        reason = flagReasonCheck(xss(String(body.reason || '')));
    } catch (e) {
        errors.push(e);
    }
    try {
        details = flagDetailsCheck(xss(String(body.details || '')));
    } catch (e) {
        errors.push(e);
    }

    if(errors.length > 0){
        return sendError(req, res, 400, capitalize(errors.join('. ')));
    }

    const returnTo = /^\/reports\/[0-9a-fA-F]{24}(\/claims)?$/.test(body.returnTo || '')
        ? body.returnTo
        : '/';

    try {
        await createFlag(req.session.user._id, targetType, targetId, reason, details);
        if(wantsJson(req)){
            return res.json({message: 'Thanks. An admin will review this.'});
        }
        return res.redirect(returnTo);
    } catch (e) {
        if (typeof e === 'string'){
            return sendError(req, res, 400, capitalize(e));
        }
        return sendError(req, res, 500, 'Internal Server Error');
    }
});

export default router;