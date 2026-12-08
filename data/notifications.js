import {ObjectId} from 'mongodb';
import {notifications} from '../config/mongoCollections.js';
import {idCheck, stringCheck, StatusError} from '../helpers.js';

// Notification document:
// {
//   _id, userId (ObjectId), type: 'match' | 'claim' | 'return',
//   message, link, read (boolean), createdAt (Date)
// }

const NOTIFICATION_TYPES = ['match', 'claim', 'return'];

const formatNotification = (n) => ({
  ...n,
  _id: n._id.toString(),
  userId: n.userId.toString()
});

export const ensureNotificationIndexes = async () => {
  const col = await notifications();
  await col.createIndex({userId: 1, read: 1, createdAt: -1});
};

export const createNotification = async (userId, type, message, link) => {
  userId = idCheck(userId, 'User id');
  if (!NOTIFICATION_TYPES.includes(type)) {
    throw `Notification type must be one of: ${NOTIFICATION_TYPES.join(', ')}`;
  }
  message = stringCheck(message, 'Notification message', 1, 300);
  link = stringCheck(link, 'Notification link', 1, 200);
  if (!link.startsWith('/') || link.startsWith('//')) {
    throw `Notification link must be a path inside the site`;
  }

  const col = await notifications();
  const doc = {
    userId: new ObjectId(userId),
    type,
    message,
    link,
    read: false,
    createdAt: new Date()
  };
  const result = await col.insertOne(doc);
  if (!result.acknowledged) {
    throw new StatusError(500, 'Could not create notification');
  }
  return formatNotification({...doc, _id: result.insertedId});
};

export const getNotificationsForUser = async (userId) => {
  userId = idCheck(userId, 'User id');
  const col = await notifications();
  const list = await col
    .find({userId: new ObjectId(userId)})
    .sort({createdAt: -1})
    .limit(100)
    .toArray();
  return list.map(formatNotification);
};

export const getUnreadCount = async (userId) => {
  userId = idCheck(userId, 'User id');
  const col = await notifications();
  return col.countDocuments({userId: new ObjectId(userId), read: false});
};

export const markNotificationRead = async (notificationId, userId) => {
  notificationId = idCheck(notificationId, 'Notification id');
  userId = idCheck(userId, 'User id');

  const col = await notifications();
  const existing = await col.findOne({_id: new ObjectId(notificationId)});
  if (!existing) {
    throw new StatusError(404, 'Notification not found');
  }
  if (existing.userId.toString() !== userId) {
    throw new StatusError(403, 'You can only update your own notifications');
  }

  await col.updateOne({_id: existing._id}, {$set: {read: true}});
  return formatNotification({...existing, read: true});
};

export const markAllRead = async (userId) => {
  userId = idCheck(userId, 'User id');
  const col = await notifications();
  const result = await col.updateMany(
    {userId: new ObjectId(userId), read: false},
    {$set: {read: true}}
  );
  return result.modifiedCount;
};
