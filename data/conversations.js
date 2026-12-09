import {ObjectId} from 'mongodb';
import {conversations, reports, claims} from '../config/mongoCollections.js';
import {idCheck, messageTextCheck, StatusError} from '../helpers.js';
import {getUsernames} from './userNames.js';

// Conversation document:
// {
//   _id,
//   lostReportId (ObjectId or null), foundReportId (ObjectId or null)
//   participants: [ObjectId, ObjectId]   - always exactly two users
//   pairKey: string                      - unique; one conversation per report pair and users
//   messages: [{_id, senderId, text, sentAt}]
//   lastMessageAt (Date), lastSenderId (ObjectId or null)
//   lastReadAt: {<userId string>: Date}
//   createdAt
// }
//
// A conversation is normally tied to a lost/found pair. When one side has no
// report (for example, a claimant without a lost report), that side is null.

const makePairKey = (lostId, foundId, userA, userB) => {
  const users = [userA.toString(), userB.toString()].sort();
  return `${lostId ? lostId.toString() : 'none'}:${foundId ? foundId.toString() : 'none'}:${users[0]}:${users[1]}`;
};

export const ensureConversationIndexes = async () => {
  const col = await conversations();
  await col.createIndex({pairKey: 1}, {unique: true});
  await col.createIndex({participants: 1, lastMessageAt: -1});
};

const isParticipant = (conversation, userId) =>
  conversation.participants.some((p) => p.toString() === userId);

const getForParticipant = async (conversationId, userId) => {
  conversationId = idCheck(conversationId, 'Conversation id');
  userId = idCheck(userId, 'User id');
  const col = await conversations();
  const conversation = await col.findOne({_id: new ObjectId(conversationId)});
  if (!conversation) {
    throw new StatusError(404, 'Conversation not found');
  }
  if (!isParticipant(conversation, userId)) {
    throw new StatusError(403, 'You are not part of this conversation');
  }
  return conversation;
};

const findOrCreate = async (lostReportId, foundReportId, userA, userB) => {
  const col = await conversations();
  const pairKey = makePairKey(lostReportId, foundReportId, userA, userB);
  const existing = await col.findOne({pairKey});
  if (existing) {
    return existing._id.toString();
  }

  const now = new Date();
  const doc = {
    lostReportId: lostReportId || null,
    foundReportId: foundReportId || null,
    participants: [userA, userB]
      .map((id) => id.toString())
      .sort()
      .map((id) => new ObjectId(id)),
    pairKey,
    messages: [],
    lastMessageAt: now,
    lastSenderId: null,
    lastReadAt: {},
    createdAt: now
  };
  try {
    const result = await col.insertOne(doc);
    return result.insertedId.toString();
  } catch (e) {
    // another request created it at the same moment
    if (e && e.code === 11000) {
      const again = await col.findOne({pairKey});
      if (again) {
        return again._id.toString();
      }
    }
    throw e;
  }
};

// Starts (or reopens) a conversation about a report.
// reportId: the other user's report the conversation is about.
// myReportId (optional): one of the user's own reports of the opposite type,
// so the conversation is tied to that lost/found pair.
// Returns the conversation id.
export const startConversation = async (userId, reportId, myReportId = null) => {
  userId = idCheck(userId, 'User id');
  reportId = idCheck(reportId, 'Report id');
  if (myReportId !== null && myReportId !== undefined && myReportId !== '') {
    myReportId = idCheck(myReportId, 'Your report id');
  } else {
    myReportId = null;
  }

  const reportCol = await reports();
  const theirReport = await reportCol.findOne({_id: new ObjectId(reportId)});
  if (!theirReport) {
    throw new StatusError(404, 'Report not found');
  }
  if (theirReport.userId.toString() === userId) {
    throw 'You cannot start a conversation with yourself';
  }

  let myReport = null;
  if (myReportId) {
    myReport = await reportCol.findOne({_id: new ObjectId(myReportId)});
    if (!myReport) {
      throw new StatusError(404, 'Your report was not found');
    }
    if (myReport.userId.toString() !== userId) {
      throw 'The second report must be one of your own reports';
    }
    if (myReport.type === theirReport.type) {
      throw 'A conversation links one lost report and one found report';
    }
  }

  const lost = theirReport.type === 'lost' ? theirReport : myReport;
  const found = theirReport.type === 'found' ? theirReport : myReport;

  return findOrCreate(
    lost ? lost._id : null,
    found ? found._id : null,
    new ObjectId(userId),
    theirReport.userId
  );
};

// Starts (or reopens) the conversation between the finder and claimant of a
// claim, tied to the claim's found report and linked lost report.
export const startConversationForClaim = async (userId, claimId) => {
  userId = idCheck(userId, 'User id');
  claimId = idCheck(claimId, 'Claim id');
  const claimCol = await claims();
  const claim = await claimCol.findOne({_id: new ObjectId(claimId)});
  if (!claim) {
    throw new StatusError(404, 'Claim not found');
  }
  if (claim.finderId.toString() !== userId && claim.claimantId.toString() !== userId) {
    throw new StatusError(403, 'Only the finder and the claimant can message about this claim');
  }
  return findOrCreate(
    claim.lostReportId,
    claim.foundReportId,
    claim.finderId,
    claim.claimantId
  );
};

const formatMessage = (message, names, userId) => ({
  _id: message._id.toString(),
  senderId: message.senderId.toString(),
  senderUsername: names.get(message.senderId.toString()),
  text: message.text,
  sentAt: message.sentAt.toISOString(),
  isMine: message.senderId.toString() === userId
});

// Adds a message. Only the two participants can send. Returns the message.
export const sendMessage = async (conversationId, senderId, text) => {
  const conversation = await getForParticipant(conversationId, senderId);
  senderId = senderId.trim();
  text = messageTextCheck(text);

  const now = new Date();
  const message = {
    _id: new ObjectId(),
    senderId: new ObjectId(senderId),
    text,
    sentAt: now
  };

  const col = await conversations();
  await col.updateOne(
    {_id: conversation._id},
    {
      $push: {messages: message},
      $set: {
        lastMessageAt: now,
        lastSenderId: message.senderId,
        [`lastReadAt.${senderId}`]: now
      }
    }
  );

  const names = await getUsernames([senderId]);
  return formatMessage(message, names, senderId);
};

const isUnreadFor = (conversation, userId) => {
  if (!conversation.lastSenderId || conversation.lastSenderId.toString() === userId) {
    return false;
  }
  const readAt = conversation.lastReadAt ? conversation.lastReadAt[userId] : null;
  return !readAt || readAt < conversation.lastMessageAt;
};

const reportTitles = async (list) => {
  const ids = [];
  for (const c of list) {
    if (c.lostReportId) ids.push(c.lostReportId);
    if (c.foundReportId) ids.push(c.foundReportId);
  }
  const reportCol = await reports();
  const found = await reportCol
    .find({_id: {$in: ids}}, {projection: {title: 1, type: 1, status: 1}})
    .toArray();
  return new Map(found.map((r) => [r._id.toString(), r]));
};

const reportSummary = (id, byId) => {
  if (!id) {
    return null;
  }
  const report = byId.get(id.toString());
  if (!report) {
    return {_id: id.toString(), title: 'Deleted report', deleted: true};
  }
  return {_id: id.toString(), title: report.title, status: report.status, deleted: false};
};

// The user's conversations, most recent message first. Messages are not
// included, only a short preview of the last one.
export const getUserConversations = async (userId) => {
  userId = idCheck(userId, 'User id');
  const col = await conversations();
  const list = await col
    .find({participants: new ObjectId(userId)})
    .sort({lastMessageAt: -1})
    .toArray();

  const otherIds = list.map((c) => c.participants.find((p) => p.toString() !== userId));
  const names = await getUsernames(otherIds.filter(Boolean));
  const titles = await reportTitles(list);

  return list.map((c, i) => {
    const last = c.messages.length > 0 ? c.messages[c.messages.length - 1] : null;
    let preview = last ? last.text : 'No messages yet';
    if (preview.length > 80) {
      preview = `${preview.slice(0, 77)}...`;
    }
    return {
      _id: c._id.toString(),
      otherUserId: otherIds[i] ? otherIds[i].toString() : null,
      otherUsername: otherIds[i] ? names.get(otherIds[i].toString()) : 'Unknown user',
      lostReport: reportSummary(c.lostReportId, titles),
      foundReport: reportSummary(c.foundReportId, titles),
      lastMessagePreview: preview,
      lastMessageFromMe: last ? last.senderId.toString() === userId : false,
      lastMessageAt: c.lastMessageAt.toISOString(),
      messageCount: c.messages.length,
      unread: isUnreadFor(c, userId)
    };
  });
};

// Number of conversations with a message the user has not read yet
export const getUnreadConversationCount = async (userId) => {
  userId = idCheck(userId, 'User id');
  const col = await conversations();
  const list = await col
    .find(
      {participants: new ObjectId(userId), lastSenderId: {$ne: null}},
      {projection: {lastSenderId: 1, lastMessageAt: 1, lastReadAt: 1}}
    )
    .toArray();
  return list.filter((c) => isUnreadFor(c, userId)).length;
};

// One conversation with all its messages. Only participants can see it.
export const getConversationById = async (conversationId, userId) => {
  const conversation = await getForParticipant(conversationId, userId);
  userId = userId.trim();
  const otherId = conversation.participants.find((p) => p.toString() !== userId);
  const names = await getUsernames(conversation.participants);
  const titles = await reportTitles([conversation]);

  return {
    _id: conversation._id.toString(),
    otherUserId: otherId ? otherId.toString() : null,
    otherUsername: otherId ? names.get(otherId.toString()) : 'Unknown user',
    lostReport: reportSummary(conversation.lostReportId, titles),
    foundReport: reportSummary(conversation.foundReportId, titles),
    messages: conversation.messages.map((m) => formatMessage(m, names, userId)),
    createdAt: conversation.createdAt.toISOString()
  };
};

// Messages sent after `after` (an ISO date string), for refreshing the page
// without reloading. With no `after`, returns every message.
export const getMessagesAfter = async (conversationId, userId, after = null) => {
  const conversation = await getForParticipant(conversationId, userId);
  userId = userId.trim();
  let afterDate = null;
  if (after !== null && after !== undefined && after !== '') {
    if (typeof after !== 'string' || Number.isNaN(Date.parse(after))) {
      throw 'after must be a valid date';
    }
    afterDate = new Date(after);
  }
  const names = await getUsernames(conversation.participants);
  return conversation.messages
    .filter((m) => !afterDate || m.sentAt > afterDate)
    .map((m) => formatMessage(m, names, userId));
};

export const markRead = async (conversationId, userId) => {
  const conversation = await getForParticipant(conversationId, userId);
  userId = userId.trim();
  const col = await conversations();
  await col.updateOne(
    {_id: conversation._id},
    {$set: {[`lastReadAt.${userId}`]: new Date()}}
  );
  return true;
};
