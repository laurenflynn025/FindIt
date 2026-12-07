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