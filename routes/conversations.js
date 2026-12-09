import {Router} from 'express';
import {requireAuthentication} from '../middleware.js';
import {conversationsData} from '../data/index.js';
import {idCheck, messageTextCheck} from '../helpers.js';
import {
  sessionUserId,
  clean,
  wantsJson,
  renderError,
  sendJsonError,
  requireAuthJson,
  formatDateTime
} from './routeUtils.js';

const router = Router();

// Inbox: the user's conversations, latest message first
router.get('/', requireAuthentication, async (req, res) => {
  try {
    const list = await conversationsData.getUserConversations(sessionUserId(req));
    return res.render('conversations/index', {
      title: 'Messages',
      conversations: list.map((c) => ({
        ...c,
        lastMessageText: formatDateTime(c.lastMessageAt)
      })),
      hasConversations: list.length > 0
    });
  } catch (e) {
    return renderError(res, e);
  }
});

// Start (or reopen) a conversation about someone else's report.
// Form fields: reportId, myReportId (optional, one of the user's own reports)
router.post('/', requireAuthentication, async (req, res) => {
  try {
    const body = req.body || {};
    const reportId = idCheck(clean(body.reportId), 'Report id');
    let myReportId = clean(body.myReportId);
    if (myReportId === undefined || myReportId === null || String(myReportId).trim() === '') {
      myReportId = null;
    } else {
      myReportId = idCheck(myReportId, 'Your report id');
    }
    const conversationId = await conversationsData.startConversation(
      sessionUserId(req),
      reportId,
      myReportId
    );
    return res.redirect(`/conversations/${conversationId}`);
  } catch (e) {
    return renderError(res, e);
  }
});

// Start (or reopen) the conversation between a claim's finder and claimant
router.post('/claim/:claimId', requireAuthentication, async (req, res) => {
  try {
    const claimId = idCheck(req.params.claimId, 'Claim id');
    const conversationId = await conversationsData.startConversationForClaim(
      sessionUserId(req),
      claimId
    );
    return res.redirect(`/conversations/${conversationId}`);
  } catch (e) {
    return renderError(res, e);
  }
});

// One conversation. Only the two participants can open it.
router.get('/:id', requireAuthentication, async (req, res) => {
  try {
    const conversationId = idCheck(req.params.id, 'Conversation id');
    const userId = sessionUserId(req);
    const conversation = await conversationsData.getConversationById(conversationId, userId);
    await conversationsData.markRead(conversationId, userId);

    const messages = conversation.messages.map((m) => ({
      ...m,
      sentAtText: formatDateTime(m.sentAt)
    }));
    return res.render('conversations/show', {
      title: `Conversation with ${conversation.otherUsername}`,
      conversation,
      messages,
      hasMessages: messages.length > 0,
      lastSentAt: messages.length > 0 ? messages[messages.length - 1].sentAt : ''
    });
  } catch (e) {
    return renderError(res, e);
  }
});

// Send a message. Called with fetch() (JSON); a plain form post also works.
router.post('/:id/messages', (req, res, next) => {
  if (wantsJson(req)) {
    return requireAuthJson(req, res, next);
  }
  return requireAuthentication(req, res, next);
}, async (req, res) => {
  const json = wantsJson(req);
  try {
    const conversationId = idCheck(req.params.id, 'Conversation id');
    const text = messageTextCheck(clean((req.body || {}).text));
    const message = await conversationsData.sendMessage(
      conversationId,
      sessionUserId(req),
      text
    );
    if (json) {
      return res.status(201).json({
        message: {...message, sentAtText: formatDateTime(message.sentAt)}
      });
    }
    return res.redirect(`/conversations/${conversationId}`);
  } catch (e) {
    if (json) {
      return sendJsonError(res, e);
    }
    return renderError(res, e);
  }
});

// New messages since ?after=<ISO date>, used to refresh the page every few seconds
router.get('/:id/messages', requireAuthJson, async (req, res) => {
  try {
    const conversationId = idCheck(req.params.id, 'Conversation id');
    const userId = sessionUserId(req);
    let after = req.query.after;
    if (Array.isArray(after)) {
      throw 'after can only be given once';
    }
    after = clean(after);
    const messages = await conversationsData.getMessagesAfter(conversationId, userId, after);
    if (messages.length > 0) {
      await conversationsData.markRead(conversationId, userId);
    }
    return res.json({
      messages: messages.map((m) => ({...m, sentAtText: formatDateTime(m.sentAt)}))
    });
  } catch (e) {
    return sendJsonError(res, e);
  }
});

export default router;
