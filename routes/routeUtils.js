import xss from 'xss';
import {
  errorInfo,
  titleCheck,
  descriptionCheck,
  categoryCheck,
  reportTypeCheck,
  reportDateCheck,
  latitudeCheck,
  longitudeCheck,
  locationDescriptionCheck,
  verificationQuestionCheck,
  REPORT_CATEGORIES
} from '../helpers.js';

// Shared helpers for the report, claim, messaging and notification routes.

// The logged-in user's id as a string, or null when signed out.
// Expects req.session.user._id (set at sign in).
export const sessionUserId = (req) => {
  if (!req.session || !req.session.user || !req.session.user._id) {
    return null;
  }
  return req.session.user._id.toString();
};

// Sign in stores the role as req.session.user.role (see data/users.js)
export const isAdminSession = (req) => {
  if (!req.session || !req.session.user) {
    return false;
  }
  const role = req.session.user.role || req.session.user.accountRole;
  return role === 'admin';
};

// Runs a form value through xss. Non-strings are returned as they are.
export const clean = (value) => (typeof value === 'string' ? xss(value) : value);

// True when the request came from fetch() and expects JSON back
export const wantsJson = (req) =>
  req.is('application/json') === 'application/json' ||
  (req.get('Accept') || '').includes('application/json');

export const renderError = (res, e) => {
  const {status, message} = errorInfo(e);
  return res.status(status).render('error', {title: 'Error', error: message});
};

export const sendJsonError = (res, e) => {
  const {status, message} = errorInfo(e);
  return res.status(status).json({error: message});
};

// For AJAX routes: answer 401 with JSON instead of redirecting to sign in
export const requireAuthJson = (req, res, next) => {
  if (!sessionUserId(req)) {
    return res.status(401).json({error: 'Please sign in first'});
  }
  next();
};

export const todayString = () => new Date().toISOString().slice(0, 10);

export const statusClass = (status) =>
  `status-${String(status).toLowerCase().replace(/\s+/g, '-')}`;

export const formatDateTime = (date) =>
  new Date(date).toLocaleString('en-US', {dateStyle: 'medium', timeStyle: 'short'});

export const categoryOptions = (selected) =>
  REPORT_CATEGORIES.map((c) => ({value: c, selected: c === selected}));

// Reads and checks the report form. Collects every error instead of stopping
// at the first one, so the form can show them all.
// type: 'lost' or 'found' when editing (the type cannot change), or null to read it from the form.
// Returns {info, errors, values}; `values` is the cleaned input for refilling the form.
export const readReportForm = (body, type = null) => {
  const values = {
    type: clean(type || body.type),
    title: clean(body.title),
    description: clean(body.description),
    category: clean(body.category),
    date: clean(body.date),
    latitude: clean(body.latitude),
    longitude: clean(body.longitude),
    locationDescription: clean(body.locationDescription),
    verificationQuestion: clean(body.verificationQuestion)
  };
  const info = {};
  const errors = [];
  const run = (field, fn) => {
    try {
      info[field] = fn(values[field]);
    } catch (e) {
      errors.push(typeof e === 'string' ? e : 'Invalid value');
    }
  };

  run('type', reportTypeCheck);
  run('title', titleCheck);
  run('description', descriptionCheck);
  run('category', categoryCheck);
  run('date', (v) => {
    reportDateCheck(v);
    return v.trim();
  });
  const latBefore = errors.length;
  run('latitude', latitudeCheck);
  run('longitude', longitudeCheck);
  if (errors.length > latBefore) {
    // one clear message instead of two technical ones
    errors.splice(latBefore, errors.length - latBefore, 'Choose the location on the map');
  }
  run('locationDescription', locationDescriptionCheck);
  if (info.type === 'found') {
    run('verificationQuestion', verificationQuestionCheck);
  } else {
    info.verificationQuestion = null;
  }

  return {info, errors, values};
};

// The data a report form view needs (used by the create and edit pages)
export const reportFormView = (values, extra = {}) => ({
  report: {
    ...values,
    isLost: values.type === 'lost',
    isFound: values.type === 'found'
  },
  categories: categoryOptions(values.category),
  maxDate: todayString(),
  ...extra
});
