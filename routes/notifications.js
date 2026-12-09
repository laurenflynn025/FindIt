import {Router} from 'express';
import {requireAuthentication} from '../middleware.js';
import {notificationsData} from '../data/index.js';
import {idCheck} from '../helpers.js';
import {sessionUserId, renderError, formatDateTime} from './routeUtils.js';

const router = Router();

router.get('/', requireAuthentication, async (req, res) => {
  try {
    const list = await notificationsData.getNotificationsForUser(sessionUserId(req));
    const typeLabels = {match: 'Match', claim: 'Claim', return: 'Return'};
    return res.render('notifications/index', {
      title: 'Notifications',
      notifications: list.map((n) => ({
        ...n,
        typeLabel: typeLabels[n.type] || 'Update',
        createdAtText: formatDateTime(n.createdAt),
        createdAtIso: new Date(n.createdAt).toISOString()
      })),
      hasNotifications: list.length > 0,
      hasUnread: list.some((n) => !n.read)
    });
  } catch (e) {
    return renderError(res, e);
  }
});

// Marks one notification read and goes to the page it points to
router.post('/:id/open', requireAuthentication, async (req, res) => {
  try {
    const id = idCheck(req.params.id, 'Notification id');
    const notification = await notificationsData.markNotificationRead(id, sessionUserId(req));
    // links are always site paths (checked when the notification is created)
    const link = notification.link.startsWith('/') && !notification.link.startsWith('//')
      ? notification.link
      : '/notifications';
    return res.redirect(link);
  } catch (e) {
    return renderError(res, e);
  }
});

router.post('/read-all', requireAuthentication, async (req, res) => {
  try {
    await notificationsData.markAllRead(sessionUserId(req));
    return res.redirect('/notifications');
  } catch (e) {
    return renderError(res, e);
  }
});

export default router;
