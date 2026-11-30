export const requestLogger = (req, res, next) => {
  const timestamp = new Date().toUTCString();

  let authStatus = 'Non-Authenticated';
  if(req.session.user){
    if(req.session.user.accountRole === 'admin'){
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
    return res.redirect('/sigin');
  }
  next();
};

export const requireAdmin = (req, res, next) => {
  if (req.session.user.accountRole !== 'admin') {
    return res.status(403).render('error', {
      title: 'Forbidden',
      error: 'You do not have permission to view this page because you are not an admin.',
    });
  }

  next();
};
