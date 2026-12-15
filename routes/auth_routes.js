import { Router } from 'express';
const router = Router();
import xss from 'xss';
import { createUser, authenticateUser, getUserById, updateUser } from '../data/users.js';
import {getReportsByUser} from '../data/reports.js';
import { getClaimsByClaimant} from '../data/claims.js';
import {
  nameCheck,
  usernameCheck,
  emailCheck,
  passwordCheck,
  signinPasswordCheck,
  cityCheck,
  stateCheck
} from '../helpers.js';

import {
  redirectIfAuthenticated,
  requireAuthentication
} from '../middleware.js';

// GET /
router.route('/').get(async (req, res) => {
  try {
    res.render('home', {
        title: 'Home',
        user: req.session.user
    });
  } catch (e) {
    res.status(500).render('error', {
      title: 'Server Error',
      error: 'Internal Server Error'
    });
  }
});

// GET and POST /register
router
  .route('/register')
  .get(redirectIfAuthenticated, async (req, res) => {
    try {
      res.render('register', { title: 'Register' });
    } catch (e) {
      res.status(500).render('error', {
        title: 'Server Error',
        error: 'Internal Server Error'
      });
    }
  })
  .post(redirectIfAuthenticated, async (req, res) => {
    const body = req.body || {};

    //clean the text fields against XSS
    const formData = {
      firstName: xss(body.firstName || ''),
      lastName: xss(body.lastName || ''),
      username: xss(body.username || ''),
      email: xss(body.email || ''),
      city: xss(body.city || ''),
      state: xss(body.state || '')
    };

    const password = body.password;
    const confirmPassword = body.confirmPassword;

    const errors = [];

    try {
      formData.firstName = nameCheck(formData.firstName, 'first name');
    } catch (e) {
      errors.push(e);
    }

    try {
      formData.lastName = nameCheck(formData.lastName, 'last name');
    } catch (e) {
      errors.push(e);
    }

    try {
      formData.username = usernameCheck(formData.username);
    } catch (e) {
      errors.push(e);
    }

    try {
      formData.email = emailCheck(formData.email);
    } catch (e) {
      errors.push(e);
    }

    try{
        passwordCheck(password);
    } catch (e){
        errors.push(e);
    }
    if(password !== confirmPassword){
        errors.push(`password and confirm password must match`);
    }

    try{
        formData.city = cityCheck(formData.city);
    } catch (e){
        errors.push(e);
    }

    try{
        formData.state = stateCheck(formData.state);
    } catch(e){
        errors.push(e);
    }

    if (errors.length > 0) {
      return res.status(400).render('register', {
        title: 'Register',
        hasErrors: true,
        errors: errors,
        formData: formData
      });
    }

    let result;
    try {
      result = await createUser(
        formData.firstName,
        formData.lastName,
        formData.username,
        formData.email,
        password,
        formData.city,
        formData.state
    );
    if(!result || result.userCreated !== true){
        throw new Error('Could not add user');
    }
    return res.redirect('/signin');
    } catch (e) {
      if (typeof e === 'string') {
        return res.status(400).render('register', {
          title: 'Register',
          hasErrors: true,
          errors: [e],
          formData: formData
        });
      }
      return res.status(500).render('error', {
        title: 'Server Error',
        error: 'Internal Server Error'
      });
    }
});

// GET and POST /signin
router
  .route('/signin')
  .get(redirectIfAuthenticated, async (req, res) => {
    try {
      res.render('signin', { title: 'Sign In' });
    } catch (e) {
      res.status(500).render('error', {
        title: 'Server Error',
        error: 'Internal Server Error'
      });
    }
  })
  .post(redirectIfAuthenticated, async (req, res) => {
    const body = req.body || {};
    let email = xss(body.email || '');
    let password = body.password;

    let errors = [];
    try {
      email = emailCheck(email);
    } catch (e) {
      errors.push(e);
    }

    try {
      password = signinPasswordCheck(password);
    } catch (e) {
      errors.push(e);
    }

    if (errors.length > 0) {
      return res.status(400).render('signin', {
        title: 'Sign In',
        hasErrors: true,
        errors: errors,
        email: email
      });
    }

    let user;
    try {
      user = await authenticateUser(email, password);
      req.session.user = user;
      return res.redirect('/profile');
    } catch (e) {
      if (typeof e === 'string') {
        return res.status(400).render('signin', {
          title: 'Sign In',
          hasErrors: true,
          errors: [e],
          email: email
        });
      }

      return res.status(500).render('error', {
        title: 'Server Error',
        error: 'Internal Server Error'
      });
    }
});

router.route('/signout').get(requireAuthentication, async (req, res) => {
  try {
    req.session.destroy(() => {
        res.clearCookie('FindItSession');
        res.redirect('/');
    });
  } catch (e) {
    res.status(500).render('error', {
      title: 'Server Error',
      error: 'Internal Server Error'
    });
  }
});

// GET /profile 
const renderProfile = async (req, res, status, extra = {}) => {
  const userId = req.session.user._id;
  const user = await getUserById(userId);
  const userReports = await getReportsByUser(userId);
  const userClaims = await getClaimsByClaimant(userId);

    const formData = extra.formData || {
    firstName: user.firstName,
    lastName: user.lastName,
    username: user.username,
    email: user.email,
    city: user.city,
    state: user.state
  };

  return res.status(status).render('profile', {
    title: 'Your profile',
    user: user,
    lostReports: userReports.filter((r) => r.type === 'lost'),
    foundReports: userReports.filter((r) => r.type === 'found'),
    claims: userClaims,
    ...extra,
    formData: formData
  });
};

// GET and POST /profile
router
  .route('/profile')
  .get(requireAuthentication, async (req, res) => {
    try {
      await renderProfile(req, res, 200, {updated: req.query.updated === '1'});
    } catch (e) {
      res.status(500).render('error', {
        title: 'Server Error',
        error: 'Internal Server Error'
      });
    }
  })
  .post(requireAuthentication, async (req, res) => {
    const body = req.body || {};
    const formData = {
      firstName: xss(body.firstName || ''),
      lastName: xss(body.lastName || ''),
      username: xss(body.username || ''),
      email: xss(body.email || ''),
      city: xss(body.city || ''),
      state: xss(body.state || '')
    };

    const errors = [];
    try {
      formData.firstName = nameCheck(formData.firstName, 'first name');
    } catch (e) {
      errors.push(e);
    }
    try {
      formData.lastName = nameCheck(formData.lastName, 'last name');
    } catch (e) {
      errors.push(e);
    }
    try {
      formData.username = usernameCheck(formData.username);
    } catch (e) {
      errors.push(e);
    }
    try {
      formData.email = emailCheck(formData.email);
    } catch (e) {
      errors.push(e);
    }
    try {
      formData.city = cityCheck(formData.city);
    } catch (e) {
      errors.push(e);
    }
    try {
      formData.state = stateCheck(formData.state);
    } catch (e) {
      errors.push(e);
    }

    try {
      if (errors.length > 0) {
        return await renderProfile(req, res, 400, {hasErrors: true, errors: errors, formData: formData});
      }

      const updated = await updateUser(
        req.session.user._id,
        formData.firstName,
        formData.lastName,
        formData.username,
        formData.email,
        formData.city,
        formData.state
      );

      req.session.user = {
        ...req.session.user,
        firstName: updated.firstName,
        lastName: updated.lastName,
        username: updated.username,
        email: updated.email,
        city: updated.city,
        state: updated.state
      };

      return res.redirect('/profile?updated=1');
    } catch (e) {
      if (typeof e === 'string') {
        try {
          return await renderProfile(req, res, 400, {hasErrors: true, errors: [e], formData: formData});
        } catch (err) {
          // falls through to the 500 page below
        }
      }
      return res.status(500).render('error', {
        title: 'Server Error',
        error: 'Internal Server Error'
      });
    }
  });

export default router;