import mongoose from 'mongoose';
import { Message } from '../../../shared/models/Message.js';
import { ApiError, asyncHandler } from '../../../shared/middleware/errorHandler.js';
import { sendSuccess } from '../../../shared/utilities/response.js';
import { conversationClient } from '../../../shared/utilities/httpClient.js';
import { isValidObjectId } from '../../../shared/utilities/sanitize.js';
import { createLogger } from '../../../shared/utilities/logger.js';

const log = createLogger('message-service');

/**
 * Verifies membership via HTTP call to the Conversation Service.
 * Never trusts client-provided conversation permissions.
 */
const verifyMembership = async (conversationId, userId) => {
  let response;
  try {
    response = await conversationClient.get(
      `/internal/conversations/${conversationId}/membership/${userId}`
    );
  } catch (err) {
    log.error(`Conversation Service membership check failed: ${err.message}`);
    throw new ApiError(503, 'Unable to verify conversation membership right now.');
  }

  const info = response.data?.data;
  if (!info?.exists) {
    throw new ApiError(404, 'Conversation not found.');
  }
  if (!info.isMember) {
    throw new ApiError(403, 'You are not authorized to access this conversation.');
  }
  return info;
};

const formatMessage = (doc) => {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: String(obj._id),
    _id: String(obj._id),
    conversationId: String(obj.conversationId),
    senderId: String(obj.senderId),
    clientMessageId: obj.clientMessageId,
    messageType: obj.messageType,
    content: obj.content || '',
    attachment: obj.attachment || null,
    deliveredTo: (obj.deliveredTo || []).map((r) => ({
      userId: String(r.userId),
      at: r.at,
    })),
    readBy: (obj.readBy || []).map((r) => ({
      userId: String(r.userId),
      at: r.at,
    })),
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
};

export const getMessages = asyncHandler(async (req, res) => {
  const { conversationId } = req.params;
  const { limit, before } = req.query;

  await verifyMembership(conversationId, req.user.id);

  const filter = { conversationId: new mongoose.Types.ObjectId(conversationId) };

  if (before) {
    const [timestampStr, idStr] = String(before).split('_');
    const cursorDate = new Date(timestampStr);
    if (Number.isNaN(cursorDate.getTime()) || !isValidObjectId(idStr)) {
      throw new ApiError(400, 'Invalid pagination cursor.');
    }
    const cursorId = new mongoose.Types.ObjectId(idStr);
    filter.$or = [
      { createdAt: { $lt: cursorDate } },
      { createdAt: cursorDate, _id: { $lt: cursorId } },
    ];
  }

  // Fetch limit + 1 in reverse chronological order to detect hasMore efficiently
  const docs = await Message.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();

  const hasMore = docs.length > limit;
  const pageDocs = hasMore ? docs.slice(0, limit) : docs;

  // Compute next cursor from the oldest item in this page
  const oldest = pageDocs[pageDocs.length - 1];
  const nextCursor =
    hasMore && oldest ? `${new Date(oldest.createdAt).toISOString()}_${String(oldest._id)}` : null;

  // Reverse so client receives chronological ascending order
  const messages = pageDocs.reverse().map(formatMessage);

  return sendSuccess(res, {
    message: 'Messages retrieved successfully.',
    data: { messages },
    pagination: {
      limit,
      hasMore,
      nextCursor,
    },
  });
});

export const getConversationMedia = asyncHandler(async (req, res) => {
  const { conversationId } = req.params;
  await verifyMembership(conversationId, req.user.id);

  const media = await Message.find({
    conversationId,
    messageType: { $in: ['image', 'file'] },
    attachment: { $ne: null },
  })
    .select('senderId messageType content attachment createdAt')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  const images = [];
  const files = [];
  for (const item of media) {
    const formatted = {
      messageId: String(item._id),
      senderId: String(item.senderId),
      createdAt: item.createdAt,
      ...item.attachment,
    };
    if (item.messageType === 'image') images.push(formatted);
    else files.push(formatted);
  }

  return sendSuccess(res, {
    message: 'Shared media retrieved.',
    data: { images, files },
  });
});

const persistMessage = async ({ userId, body }) => {
  const { conversationId, clientMessageId, messageType, content, attachment } = body;

  const membership = await verifyMembership(conversationId, userId);

  // Check for existing message with same clientMessageId to prevent duplicates
  const existing = await Message.findOne({ conversationId, senderId: userId, clientMessageId }).lean();
  if (existing) {
    return { message: formatMessage(existing), duplicate: true, participants: membership.participants };
  }

  try {
    const created = await Message.create({
      conversationId,
      senderId: userId,
      clientMessageId,
      messageType,
      content: content || '',
      attachment: attachment || null,
      deliveredTo: [],
      readBy: [],
    });

    // Notify Conversation Service via HTTP to update lastMessage metadata
    try {
      await conversationClient.patch(`/internal/conversations/${conversationId}/last-message`, {
        messageId: String(created._id),
        createdAt: created.createdAt,
      });
    } catch (err) {
      log.warn(`Failed to update conversation lastMessage: ${err.message}`);
    }

    return { message: formatMessage(created), duplicate: false, participants: membership.participants };
  } catch (err) {
    if (err?.code === 11000) {
      const winner = await Message.findOne({ conversationId, senderId: userId, clientMessageId }).lean();
      if (winner) {
        return { message: formatMessage(winner), duplicate: true, participants: membership.participants };
      }
    }
    throw err;
  }
};

export const sendMessage = asyncHandler(async (req, res) => {
  const result = await persistMessage({ userId: req.user.id, body: req.body });

  return sendSuccess(res, {
    statusCode: result.duplicate ? 200 : 201,
    message: result.duplicate ? 'Duplicate submission ignored; returning persisted message.' : 'Message sent.',
    data: {
      message: result.message,
      duplicate: result.duplicate,
    },
  });
});

const applyDeliveredReceipt = async ({ messageId, userId }) => {
  const msg = await Message.findById(messageId);
  if (!msg) throw new ApiError(404, 'Message not found.');

  const membership = await verifyMembership(String(msg.conversationId), userId);

  // Sender does not acknowledge delivery of their own message
  if (String(msg.senderId) === String(userId)) {
    return { message: formatMessage(msg), updated: false, participants: membership.participants };
  }

  const alreadyDelivered = msg.deliveredTo.some((r) => String(r.userId) === String(userId));
  if (alreadyDelivered) {
    return { message: formatMessage(msg), updated: false, participants: membership.participants };
  }

  const at = new Date();
  const updated = await Message.findOneAndUpdate(
    { _id: messageId, 'deliveredTo.userId': { $ne: new mongoose.Types.ObjectId(userId) } },
    { $push: { deliveredTo: { userId, at } } },
    { new: true }
  );

  return {
    message: formatMessage(updated || msg),
    updated: Boolean(updated),
    participants: membership.participants,
  };
};

const applyReadReceipt = async ({ messageId, userId }) => {
  const msg = await Message.findById(messageId);
  if (!msg) throw new ApiError(404, 'Message not found.');

  const membership = await verifyMembership(String(msg.conversationId), userId);

  if (String(msg.senderId) === String(userId)) {
    return { message: formatMessage(msg), updated: false, participants: membership.participants };
  }

  const alreadyRead = msg.readBy.some((r) => String(r.userId) === String(userId));
  if (alreadyRead) {
    return { message: formatMessage(msg), updated: false, participants: membership.participants };
  }

  const now = new Date();
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const alreadyDelivered = msg.deliveredTo.some((r) => String(r.userId) === String(userId));

  const pushOps = { readBy: { userId: userObjectId, at: now } };
  if (!alreadyDelivered) {
    pushOps.deliveredTo = { userId: userObjectId, at: now };
  }

  const updated = await Message.findOneAndUpdate(
    { _id: messageId, 'readBy.userId': { $ne: userObjectId } },
    { $push: pushOps },
    { new: true }
  );

  return {
    message: formatMessage(updated || msg),
    updated: Boolean(updated),
    participants: membership.participants,
  };
};

const applyConversationRead = async ({ conversationId, userId }) => {
  const membership = await verifyMembership(conversationId, userId);
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const now = new Date();

  const unreadDocs = await Message.find({
    conversationId,
    senderId: { $ne: userObjectId },
    'readBy.userId': { $ne: userObjectId },
  })
    .select('_id deliveredTo')
    .lean();

  if (unreadDocs.length === 0) {
    return { updatedMessageIds: [], readAt: now, participants: membership.participants };
  }

  const ids = unreadDocs.map((d) => d._id);
  const undeliveredIds = unreadDocs
    .filter((d) => !d.deliveredTo.some((r) => String(r.userId) === String(userId)))
    .map((d) => d._id);

  await Message.updateMany(
    { _id: { $in: ids }, 'readBy.userId': { $ne: userObjectId } },
    { $push: { readBy: { userId: userObjectId, at: now } } }
  );

  if (undeliveredIds.length > 0) {
    await Message.updateMany(
      { _id: { $in: undeliveredIds }, 'deliveredTo.userId': { $ne: userObjectId } },
      { $push: { deliveredTo: { userId: userObjectId, at: now } } }
    );
  }

  return {
    updatedMessageIds: ids.map(String),
    readAt: now,
    participants: membership.participants,
  };
};

export const markDelivered = asyncHandler(async (req, res) => {
  const result = await applyDeliveredReceipt({
    messageId: req.params.messageId,
    userId: req.user.id,
  });

  return sendSuccess(res, {
    message: 'Delivery receipt updated.',
    data: { message: result.message, updated: result.updated },
  });
});

export const markRead = asyncHandler(async (req, res) => {
  const result = await applyReadReceipt({
    messageId: req.params.messageId,
    userId: req.user.id,
  });

  return sendSuccess(res, {
    message: 'Read receipt updated.',
    data: { message: result.message, updated: result.updated },
  });
});

export const markConversationRead = asyncHandler(async (req, res) => {
  const result = await applyConversationRead({
    conversationId: req.params.conversationId,
    userId: req.user.id,
  });

  return sendSuccess(res, {
    message: 'Conversation marked as read.',
    data: {
      conversationId: req.params.conversationId,
      updatedMessageIds: result.updatedMessageIds,
      readAt: result.readAt,
    },
  });
});

// Internal endpoints used by API Gateway's Socket.IO layer
export const internalCreateMessage = asyncHandler(async (req, res) => {
  const { userId, ...body } = req.body;
  const result = await persistMessage({ userId, body });
  return sendSuccess(res, {
    statusCode: result.duplicate ? 200 : 201,
    message: 'Message persisted.',
    data: result,
  });
});

export const internalMarkDelivered = asyncHandler(async (req, res) => {
  const { userId } = req.body;
  const result = await applyDeliveredReceipt({ messageId: req.params.messageId, userId });
  return sendSuccess(res, { message: 'Delivered updated.', data: result });
});

export const internalMarkRead = asyncHandler(async (req, res) => {
  const { userId } = req.body;
  const result = await applyReadReceipt({ messageId: req.params.messageId, userId });
  return sendSuccess(res, { message: 'Read updated.', data: result });
});

export const internalMarkConversationRead = asyncHandler(async (req, res) => {
  const { userId } = req.body;
  const result = await applyConversationRead({
    conversationId: req.params.conversationId,
    userId,
  });
  return sendSuccess(res, { message: 'Conversation marked read.', data: result });
});
