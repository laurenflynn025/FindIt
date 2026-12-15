import {getUnreadCount} from './data/notifications.js';
import {getUnreadConversationCount} from './data/conversations.js';

export const requestLogger = (req, res, next) => {
  const timestamp = new Date().toUTCString();

  let authStatus = 'Non-Authenticated';
  if(req.session.user){
    if(req.session.user.role === 'admin'){
      authStatus = 'Authenticated Admin';
    } 
    else{
      authStatus = 'Authenticated User'
    }
  }

  console.log(`[${timestamp}]: ${req.method} ${req.path} (${authStatus})`);
  next();
};

export const redirectIfAuthenticated = (req, res, next) => {
  if(!req.session.user){
    return next();
  }
  return res.redirect('/profile');
};

export const requireAuthentication = (req, res, next) => {
  if(!req.session.user){
    return res.redirect('/signin');
  }
  next();
};

export const requireAdmin = (req, res, next) => {
  if (req.session.user.role !== 'admin') {
    return res.status(403).render('error', {
      title: 'Forbidden',
      error: 'You do not have permission to view this page because you are not an admin.',
    });
  }

  next();
};


// Makes the nav bar data available to every view (res.locals):
// isLoggedIn, unreadNotificationCount, unreadMessageCount
export const attachNavData = async (req, res, next) => {
  res.locals.isLoggedIn = false;
  res.locals.unreadNotificationCount = 0;
  res.locals.unreadMessageCount = 0;
  res.locals.isAdmin = false;
  if (!req.session.user || !req.session.user._id) {
    return next();
  }
  res.locals.isLoggedIn = true;
  res.locals.isAdmin = req.session.user.role === 'admin';
  try {
    const userId = req.session.user._id.toString();
    res.locals.unreadNotificationCount = await getUnreadCount(userId);
    res.locals.unreadMessageCount = await getUnreadConversationCount(userId);
  } catch (e) {
    // the counts are not essential; never block a page because of them
    console.log(`Could not load nav counts: ${e}`);
  }
  next();
};
