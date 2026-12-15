import authRoutes from './auth_routes.js';
import reportRoutes from './reports.js';
import claimRoutes from './claims.js';
import conversationRoutes from './conversations.js';
import notificationRoutes from './notifications.js';
import searchRoutes from './search.js';
import adminRoutes from './admin.js';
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
};

export default constructorMethod;
