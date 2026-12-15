import xss from 'xss';
import multer from 'multer';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import {
  MAX_PHOTOS,
  MAX_PHOTO_BYTES,
  PHOTO_TYPES,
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

// ---------------------------------------------------------------------------
// Report photos. The report forms are multipart, so multer reads the text
// fields into req.body and keeps the photos in memory (req.files) until the
// whole form is valid. Only then are they written to public/uploads.
// ---------------------------------------------------------------------------

const PHOTO_COUNT_ERROR = `A report can have at most ${MAX_PHOTOS} photos`;
const PHOTO_SIZE_ERROR = `Each photo must be ${MAX_PHOTO_BYTES / (1024 * 1024)} MB or smaller`;
const PHOTO_TYPE_ERROR = 'Each photo must be a JPG, PNG, WebP or GIF image';

const photoParser = multer({
  storage: multer.memoryStorage(),
  limits: {fileSize: MAX_PHOTO_BYTES, files: MAX_PHOTOS}
}).array('photos', MAX_PHOTOS);

// Upload problems go into req.photoErrors so the form can show them with the
// other errors instead of failing the whole request.
export const readPhotoUpload = (req, res, next) => {
  photoParser(req, res, (err) => {
    req.photoErrors = [];
    if (err instanceof multer.MulterError) {
      req.files = [];
      if (err.code === 'LIMIT_FILE_SIZE') {
        req.photoErrors.push(PHOTO_SIZE_ERROR);
      } else if (err.code === 'LIMIT_FILE_COUNT' || (err.code === 'LIMIT_UNEXPECTED_FILE' && err.field === 'photos')) {
        req.photoErrors.push(PHOTO_COUNT_ERROR);
      } else {
        req.photoErrors.push('The photos could not be read. Please choose them again.');
      }
      return next();
    }
    return next(err);
  });
};

// The browser's file type can be faked, so the first bytes of the file are checked too
const matchesImageType = (buffer, mimetype) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return false;
  }
  if (mimetype === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimetype === 'image/png') {
    return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mimetype === 'image/gif') {
    const start = buffer.subarray(0, 6).toString('ascii');
    return start === 'GIF87a' || start === 'GIF89a';
  }
  if (mimetype === 'image/webp') {
    return buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
};

// keptCount: photos the report already has and keeps (edit form)
export const checkPhotoFiles = (files, keptCount = 0) => {
  const list = Array.isArray(files) ? files : [];
  const errors = [];
  if (list.length + keptCount > MAX_PHOTOS) {
    errors.push(PHOTO_COUNT_ERROR);
  }
  for (const file of list) {
    if (!PHOTO_TYPES[file.mimetype] || !matchesImageType(file.buffer, file.mimetype)) {
      errors.push(PHOTO_TYPE_ERROR);
    }
    if (file.size > MAX_PHOTO_BYTES) {
      errors.push(PHOTO_SIZE_ERROR);
    }
  }
  return [...new Set(errors)];
};

// Writes checked photos to public/uploads with new random names and returns
// their paths (e.g. /public/uploads/1765812345678-9f2c4a1b.jpg)
export const savePhotoFiles = async (files) => {
  const list = Array.isArray(files) ? files : [];
  const saved = [];
  try {
    await fs.mkdir(path.join('public', 'uploads'), {recursive: true});
    for (const file of list) {
      const name = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${PHOTO_TYPES[file.mimetype]}`;
      await fs.writeFile(path.join('public', 'uploads', name), file.buffer);
      saved.push(`/public/uploads/${name}`);
    }
  } catch (e) {
    for (const p of saved) {
      await fs.unlink(path.join('public', 'uploads', path.basename(p))).catch(() => {});
    }
    throw e;
  }
  return saved;
};
