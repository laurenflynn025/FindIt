import {ObjectId} from 'mongodb';

const US_STATES = [
  'AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA',
  'KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM',
  'NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA',
  'WV','WI','WY'
];

export const nameCheck = (name, fieldName) => {
  if (name === null || name === undefined) {
    throw `${fieldName} must be provided`;
  }
  if (typeof name !== 'string') {
    throw `${fieldName} must be a string`;
  }

  const trimmed = name.trim();
  if (trimmed.length === 0) {
    throw `${fieldName} cannot be empty`;
  }
  if (!/^[A-Za-z'-]+$/.test(trimmed)) {
    throw `${fieldName} can only contain letters, apostrophes and hyphens`;
  }
  if (trimmed.length < 2 || trimmed.length > 25) {
    throw `${fieldName} must be between 2 and 25 characters long`;
  }

  return trimmed;
};

export const usernameCheck = (username) => {
  if (username === null || username === undefined) {
    throw `username must be provided`;
  }
  if (typeof username !== 'string') {
    throw `username must be a string`;
  }

  const trimmed = username.trim();
  if (trimmed.length === 0) {
    throw `username cannot be empty`;
  }
  if (!/^[A-Za-z0-9]+$/.test(trimmed)) {
    throw `username can only contain letters and digits`;
  }
  if (trimmed.length < 5 || trimmed.length > 15) {
    throw `username must be between 5 and 15 characters long`;
  }

  return trimmed.toLowerCase();
};

export const emailCheck = (email) => {
  if (email === null || email === undefined) {
    throw `email must be provided`;
  }
  if (typeof email !== 'string') {
    throw `email must be a string`;
  }

  const trimmed = email.trim().toLowerCase();
  if (trimmed.length === 0) {
    throw `email cannot be empty`;
  }
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(trimmed)) {
    throw `email must be a valid email address`;
  }

  return trimmed;
};

export const passwordCheck = (password) => {
  if (password === null || password === undefined) {
    throw `password must be provided`;
  }
  if (typeof password !== 'string') {
    throw `password must be a string`;
  }
  if (password.length === 0) {
    throw `password cannot be empty`;
  }
  if (/\s/.test(password)) {
    throw `password cannot contain spaces`;
  }
  if (password.length < 8) {
    throw `password must be at least 8 characters long`;
  }
  if (!/[A-Z]/.test(password)) {
    throw `password must contain at least one uppercase letter`;
  }
  if (!/[a-z]/.test(password)) {
    throw `password must contain at least one lowercase letter`;
  }
  if (!/[0-9]/.test(password)) {
    throw `password must contain at least one digit`;
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    throw `password must contain at least one special character`;
  }

  return password;
};

export const signinPasswordCheck = (password) => {
  if (password === null || password === undefined) {
    throw `password must be provided`;
  }
  if (typeof password !== 'string') {
    throw `password must be a string`;
  }
  if (password.length === 0) {
    throw `password cannot be empty`;
  }

  return password;
};

export const roleCheck = (role) => {
  if (role === null || role === undefined) {
    throw `role must be provided`;
  }
  if (typeof role !== 'string') {
    throw `role must be a string`;
  }

  const lower = role.trim().toLowerCase();
  if (lower !== 'user' && lower !== 'admin') {
    throw `role must be user or admin`;
  }

  return lower;
};

export const cityCheck = (city) => {
  if (city === null || city === undefined) {
    throw `city must be provided`;
  }
  if (typeof city !== 'string') {
    throw `city must be a string`;
  }

  const trimmed = city.trim();
  if (trimmed.length === 0) {
    throw `city cannot be empty`;
  }
  if (!/^[A-Za-z .'-]+$/.test(trimmed)) {
    throw `city can only contain letters, spaces, periods, apostrophes and hyphens`;
  }
  if (trimmed.length < 2 || trimmed.length > 50) {
    throw `city must be between 2 and 50 characters long`;
  }

  return trimmed;
};

export const stateCheck = (state) => {
  if (state === null || state === undefined) {
    throw `state must be provided`;
  }
  if (typeof state !== 'string') {
    throw `state must be a string`;
  }

  const upper = state.trim().toUpperCase();
  if (!US_STATES.includes(upper)) {
    throw `state must be a valid two-letter US state code`;
  }

  return upper;
};

//everyone can use this one for _id values from URLs and forms
export const idCheck = (id, fieldName) => {
  if (id === null || id === undefined) {
    throw `${fieldName} must be provided`;
  }
  if (typeof id !== 'string') {
    throw `${fieldName} must be a string`;
  }

  const trimmed = id.trim();
  if (trimmed.length === 0) {
    throw `${fieldName} cannot be empty`;
  }
  if (!ObjectId.isValid(trimmed)) {
    throw `${fieldName} is not a valid id`;
  }

  return trimmed;
};

// ---------------------------------------------------------------------------
// Report, claim and message checks (used by data/reports.js, data/claims.js,
// data/conversations.js and their routes). The same rules are copied into
// public/js/validation.js for the client side.
// ---------------------------------------------------------------------------

export const REPORT_TYPES = ['lost', 'found'];

export const REPORT_CATEGORIES = [
  'Electronics',
  'Clothing',
  'ID Cards',
  'Keys',
  'Bags',
  'Wallets',
  'Jewelry',
  'Books',
  'Water Bottles',
  'Other'
];

export const REPORT_STATUSES = [
  'Lost',
  'Found',
  'Claim Pending',
  'Approved',
  'Returned',
  'Closed'
];

//reports in these statuses still show on the map and are used for matching
export const OPEN_STATUSES = ['Lost', 'Found', 'Claim Pending', 'Approved'];

export const CLAIM_STATUSES = ['Pending', 'Approved', 'Denied', 'Cancelled'];

//report photos: how many, how big, and which image types (with the file extension to save as)
export const MAX_PHOTOS = 5;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif'
};

//error with an HTTP status code, for "not found" and "not allowed" cases.
//plain string errors are treated as 400 (bad input) by the routes.
export class StatusError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

//turns any thrown value into {status, message} for the routes
export const errorInfo = (e) => {
  if (e instanceof StatusError) {
    return {status: e.status, message: e.message};
  }
  if (typeof e === 'string') {
    return {status: 400, message: e};
  }
  console.log(e);
  return {status: 500, message: 'Something went wrong on our end. Please try again.'};
};

export const stringCheck = (str, fieldName, minLength, maxLength) => {
  if (str === null || str === undefined) {
    throw `${fieldName} must be provided`;
  }
  if (typeof str !== 'string') {
    throw `${fieldName} must be a string`;
  }

  const trimmed = str.trim();
  if (trimmed.length === 0) {
    throw `${fieldName} cannot be empty`;
  }
  if (trimmed.length < minLength || trimmed.length > maxLength) {
    throw `${fieldName} must be between ${minLength} and ${maxLength} characters long`;
  }

  return trimmed;
};

export const titleCheck = (title) => stringCheck(title, 'Title', 3, 100);

export const descriptionCheck = (description) =>
  stringCheck(description, 'Description', 10, 1000);

export const categoryCheck = (category) => {
  const trimmed = stringCheck(category, 'Category', 1, 50);
  const found = REPORT_CATEGORIES.find(
    (c) => c.toLowerCase() === trimmed.toLowerCase()
  );
  if (!found) {
    throw `Category must be one of: ${REPORT_CATEGORIES.join(', ')}`;
  }
  return found;
};

export const reportTypeCheck = (type) => {
  const lower = stringCheck(type, 'Report type', 1, 10).toLowerCase();
  if (!REPORT_TYPES.includes(lower)) {
    throw `Report type must be lost or found`;
  }
  return lower;
};

//accepts "YYYY-MM-DD" (what <input type="date"> sends) and returns a Date at
//midnight UTC. The date cannot be in the future or before 2000.
export const reportDateCheck = (date, fieldName = 'Date') => {
  const trimmed = stringCheck(date, fieldName, 10, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw `${fieldName} must be in YYYY-MM-DD format`;
  }

  const [year, month, day] = trimmed.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw `${fieldName} is not a real calendar date`;
  }
  if (year < 2000) {
    throw `${fieldName} cannot be before the year 2000`;
  }

  //allow one extra day so users in any time zone can pick "today"
  const tomorrow = Date.now() + 24 * 60 * 60 * 1000;
  if (parsed.getTime() > tomorrow) {
    throw `${fieldName} cannot be in the future`;
  }

  return parsed;
};

const numberCheck = (value, fieldName, min, max) => {
  if (value === null || value === undefined) {
    throw `${fieldName} must be provided`;
  }
  let num = value;
  if (typeof value === 'string') {
    if (value.trim().length === 0) {
      throw `${fieldName} cannot be empty`;
    }
    num = Number(value.trim());
  }
  if (typeof num !== 'number' || !Number.isFinite(num)) {
    throw `${fieldName} must be a number`;
  }
  if (num < min || num > max) {
    throw `${fieldName} must be between ${min} and ${max}`;
  }
  return num;
};

export const latitudeCheck = (lat) => numberCheck(lat, 'Latitude', -90, 90);

export const longitudeCheck = (lng) => numberCheck(lng, 'Longitude', -180, 180);

//search radius in miles
export const distanceCheck = (miles) => numberCheck(miles, 'Distance', 0.1, 100);

//optional short text such as "2nd floor of the library"
export const locationDescriptionCheck = (text) => {
  if (text === null || text === undefined) {
    return '';
  }
  if (typeof text !== 'string') {
    throw `Location description must be a string`;
  }
  const trimmed = text.trim();
  if (trimmed.length > 100) {
    throw `Location description cannot be longer than 100 characters`;
  }
  return trimmed;
};

export const verificationQuestionCheck = (question) =>
  stringCheck(question, 'Verification question', 5, 200);

export const reportStatusCheck = (status) => {
  const trimmed = stringCheck(status, 'Status', 1, 20);
  const found = REPORT_STATUSES.find(
    (s) => s.toLowerCase() === trimmed.toLowerCase()
  );
  if (!found) {
    throw `Status must be one of: ${REPORT_STATUSES.join(', ')}`;
  }
  return found;
};

export const claimAnswerCheck = (answer) =>
  stringCheck(answer, 'Verification answer', 1, 300);

export const messageTextCheck = (text) => stringCheck(text, 'Message', 1, 1000);

//Flagging

export const FLAG_REASONS = ['Spam', 'Inappropriate', 'Suspected false claim', 'Duplicate', 'Other'];

export const flagTargetTypeCheck = (targetType) => {
  if (typeof targetType !== 'string'){
    throw  `flag type must be provided`;
  }
  const lower = targetType.trim().toLowerCase();
  if(lower !== 'report' && lower !== 'claim'){
    throw `you can only flag a report or a claim`;
  }
  return lower; 
};

export const flagReasonCheck = (reason) => {
  if(typeof reason !== 'string' || reason.trim().length === 0){
    throw `choose a reason for the flag`;
  }
  const trimmed = reason.trim();
  if(!FLAG_REASONS.includes(trimmed)){
    throw `reason must be one of: ${FLAG_REASONS.join(', ')}`;
  }
  return trimmed;
};

export const flagDetailsCheck = (details) => {
  if(details === undefined || details === null){
    return '';
  }
  if(typeof details !== 'string'){
    throw `details must be text`;
  }
  const trimmed = details.trim();
  if(trimmed.length > 500){
    throw `details must be 500 character or fewer`;
  }
  return trimmed;
};