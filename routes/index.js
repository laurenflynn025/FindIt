import authRoutes from './auth_routes.js';
import reportRoutes from './reports.js';
import claimRoutes from './claims.js';
import conversationRoutes from './conversations.js';
import notificationRoutes from './notifications.js';
import searchRoutes from './search.js';
import adminRoutes from './admin.js';
import {wantsJson} from './routeUtils.js';
import flagRoutes from './flags.js';

const constructorMethod = (app) => {
  app.use('/', authRoutes);
  app.use('/reports', reportRoutes);
  app.use('/claims', claimRoutes);
  app.use('/conversations', conversationRoutes);
  app.use('/notifications', notificationRoutes);
  app.use('/search', searchRoutes)
  app.use('/admin', adminRoutes);
  app.use('/flags', flagRoutes);

  app.use((req, res) => {
    return res.status(404).render('error', {
      title: 'Error',
      error: 'Page not found',
    });
  });

  // Errors that never reach a route's try/catch, like a broken JSON body
  app.use((err, req, res, next) => {
    if (res.headersSent) {
      return next(err);
    }
    let status = 500;
    let message = 'Something went wrong on our end. Please try again.';
    if (err.status >= 400 && err.status < 500) {
      status = err.status;
      message = 'The request could not be read. Please check what you sent and try again.';
    } else {
      console.log(err);
    }
    if (wantsJson(req)) {
      return res.status(status).json({error: message});
    }
    return res.status(status).render('error', {title: 'Error', error: message});
  });
};

export default constructorMethod;
