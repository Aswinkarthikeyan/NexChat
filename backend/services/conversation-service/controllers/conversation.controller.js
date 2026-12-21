import path from 'path';
import mongoose from 'mongoose';
import { Conversation } from '../../../shared/models/Conversation.js';
import { Message } from '../../../shared/models/Message.js';
import { User } from '../../../shared/models/User.js';
import { ApiError, asyncHandler } from '../../../shared/middleware/errorHandler.js';
import { sendSuccess } from '../../../shared/utilities/response.js';
import { userClient } from '../../../shared/utilities/httpClient.js';
import { sanitizeUser } from '../../../shared/utilities/sanitize.js';
import { verifyFileMagicBytes, safeDeleteFile } from '../../../shared/middleware/upload.js';
import { createLogger } from '../../../shared/utilities/logger.js';

const log = createLogger('conversation-service');

const makeDirectKey = (idA, idB) => [String(idA), String(idB)].sort().join(':');

const isParticipant = (conversation, userId) =>
  conversation.participants.some((pid) => String(pid._id || pid) === String(userId));

const isAdmin = (conversation, userId) =>
  conversation.admins.some((aid) => String(aid._id || aid) === String(userId));

/**
 * Fetches sanitized user profiles (with live Redis online status) from User Service via HTTP.
 * Falls back to local DB read (without presence) if User Service is briefly unreachable.
 */
const fetchUsersMap = async (userIds = [], redisContext = null) => {
  const uniqueIds = [...new Set(userIds.map((id) => String(id)).filter(Boolean))];
  if (uniqueIds.length === 0) return new Map();

  try {
    const res = await userClient.post('/internal/users/batch', { userIds: uniqueIds });
    const users = res.data?.data?.users || [];
    return new Map(users.map((u) => [String(u.id || u._id), u]));
  } catch (err) {
    log.warn(`User Service HTTP call failed (${err.message}); using fallback query.`);
    const docs = await User.find({ _id: { $in: uniqueIds } })
      .select('name email profileImage bio lastSeen createdAt updatedAt')
      .lean();
    let onlineMap = {};
    if (redisContext) {
      try {
        onlineMap = await redisContext.presence.getOnlineMap(uniqueIds);
      } catch {
        onlineMap = {};
      }
    }
    return new Map(
      docs.map((d) => [String(d._id), sanitizeUser(d, onlineMap[String(d._id)] || false)])
    );
  }
};

const formatConversation = (conv, usersMap, unreadCount = 0) => {
  const obj = typeof conv.toObject === 'function' ? conv.toObject() : conv;
  const participants = (obj.participants || [])
    .map((pid) => usersMap.get(String(pid._id || pid)))
    .filter(Boolean);
  const adminIds = (obj.admins || []).map((aid) => String(aid._id || aid));

  const lastMessage = obj.lastMessage
    ? {
        id: String(obj.lastMessage._id || obj.lastMessage.id),
        _id: String(obj.lastMessage._id || obj.lastMessage.id),
        conversationId: String(obj.lastMessage.conversationId || obj._id),
        senderId: String(obj.lastMessage.senderId?._id || obj.lastMessage.senderId || ''),
        messageType: obj.lastMessage.messageType || 'text',
        content: obj.lastMessage.content || '',
        attachment: obj.lastMessage.attachment || null,
        deliveredTo: obj.lastMessage.deliveredTo || [],
        readBy: obj.lastMessage.readBy || [],
        createdAt: obj.lastMessage.createdAt,
      }
    : null;

  return {
    id: String(obj._id),
    _id: String(obj._id),
    type: obj.type,
    name: obj.name || '',
    description: obj.description || '',
    image: obj.image || '',
    participants,
    admins: adminIds,
    createdBy: String(obj.createdBy?._id || obj.createdBy),
    lastMessage,
    lastMessageAt: obj.lastMessageAt || obj.updatedAt || obj.createdAt,
    unreadCount,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
};

const computeUnreadCounts = async (conversationIds, userId) => {
  if (!conversationIds.length) return new Map();

  const userObjectId = new mongoose.Types.ObjectId(userId);
  const convObjectIds = conversationIds.map((id) => new mongoose.Types.ObjectId(id));

  const rows = await Message.aggregate([
    {
      $match: {
        conversationId: { $in: convObjectIds },
        senderId: { $ne: userObjectId },
        'readBy.userId': { $ne: userObjectId },
      },
    },
    {
      $group: {
        _id: '$conversationId',
        count: { $sum: 1 },
      },
    },
  ]);

  return new Map(rows.map((r) => [String(r._id), r.count]));
};

export const createConversationController = (redisContext) => {
  const createOrGetDirect = asyncHandler(async (req, res) => {
    const currentUserId = req.user.id;
    const { participantId } = req.body;

    if (String(participantId) === String(currentUserId)) {
      throw new ApiError(400, 'You cannot start a conversation with yourself.');
    }

    const usersMap = await fetchUsersMap([currentUserId, participantId], redisContext);
    if (!usersMap.has(String(participantId))) {
      throw new ApiError(404, 'Target user not found.');
    }

    const directKey = makeDirectKey(currentUserId, participantId);
    let conversation = await Conversation.findOne({ type: 'direct', directKey }).populate('lastMessage');
    let created = false;

    if (!conversation) {
      try {
        conversation = await Conversation.create({
          type: 'direct',
          directKey,
          participants: [currentUserId, participantId],
          admins: [],
          createdBy: currentUserId,
          lastMessageAt: new Date(),
        });
        created = true;
      } catch (err) {
        if (err?.code === 11000) {
          conversation = await Conversation.findOne({ type: 'direct', directKey }).populate('lastMessage');
        } else {
          throw err;
        }
      }
    }

    const unreadMap = await computeUnreadCounts([conversation._id], currentUserId);
    return sendSuccess(res, {
      statusCode: created ? 201 : 200,
      message: created ? 'Direct conversation created.' : 'Existing direct conversation retrieved.',
      data: {
        conversation: formatConversation(conversation, usersMap, unreadMap.get(String(conversation._id)) || 0),
        isNew: created,
      },
    });
  });

  const createGroup = asyncHandler(async (req, res) => {
    const currentUserId = req.user.id;
    const { name, description, memberIds } = req.body;

    let image = req.body.image || '';
    if (req.file) {
      const ext = path.extname(req.file.filename);
      if (!verifyFileMagicBytes(req.file.path, ext)) {
        safeDeleteFile(req.file.path);
        throw new ApiError(400, 'Uploaded group image is invalid or corrupted.');
      }
      image = `/uploads/groups/${req.file.filename}`;
    }

    // Deduplicate and ensure creator is always a participant & admin
    const uniqueMemberIds = [...new Set([currentUserId, ...memberIds.map(String)])];
    if (uniqueMemberIds.length < 2) {
      if (req.file) safeDeleteFile(req.file.path);
      throw new ApiError(400, 'A group conversation requires at least 2 participants.');
    }

    const usersMap = await fetchUsersMap(uniqueMemberIds, redisContext);
    const missing = uniqueMemberIds.filter((id) => !usersMap.has(id));
    if (missing.length > 0) {
      if (req.file) safeDeleteFile(req.file.path);
      throw new ApiError(400, 'One or more selected members do not exist.');
    }

    const conversation = await Conversation.create({
      type: 'group',
      name,
      description: description || '',
      image,
      participants: uniqueMemberIds,
      admins: [currentUserId],
      createdBy: currentUserId,
      lastMessageAt: new Date(),
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Group conversation created successfully.',
      data: {
        conversation: formatConversation(conversation, usersMap, 0),
      },
    });
  });

  const getUserConversations = asyncHandler(async (req, res) => {
    const currentUserId = req.user.id;

    const conversations = await Conversation.find({ participants: currentUserId })
      .populate('lastMessage')
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .limit(150)
      .lean();

    const allUserIds = [];
    for (const c of conversations) {
      for (const pid of c.participants) {
        allUserIds.push(String(pid));
      }
    }

    const [usersMap, unreadMap] = await Promise.all([
      fetchUsersMap(allUserIds, redisContext),
      computeUnreadCounts(
        conversations.map((c) => c._id),
        currentUserId
      ),
    ]);

    const formatted = conversations.map((c) =>
      formatConversation(c, usersMap, unreadMap.get(String(c._id)) || 0)
    );

    return sendSuccess(res, {
      message: 'Conversations retrieved successfully.',
      data: { conversations: formatted },
    });
  });

  const getConversationById = asyncHandler(async (req, res) => {
    const { conversationId } = req.params;
    const currentUserId = req.user.id;

    const conversation = await Conversation.findById(conversationId).populate('lastMessage').lean();
    if (!conversation) {
      throw new ApiError(404, 'Conversation not found.');
    }
    if (!isParticipant(conversation, currentUserId)) {
      throw new ApiError(403, 'You are not authorized to access this conversation.');
    }

    const [usersMap, unreadMap] = await Promise.all([
      fetchUsersMap(conversation.participants, redisContext),
      computeUnreadCounts([conversation._id], currentUserId),
    ]);

    return sendSuccess(res, {
      message: 'Conversation retrieved.',
      data: {
        conversation: formatConversation(conversation, usersMap, unreadMap.get(String(conversation._id)) || 0),
      },
    });
  });

  const updateGroup = asyncHandler(async (req, res) => {
    const { conversationId } = req.params;
    const currentUserId = req.user.id;

    const conversation = await Conversation.findById(conversationId).populate('lastMessage');
    if (!conversation) {
      if (req.file) safeDeleteFile(req.file.path);
      throw new ApiError(404, 'Conversation not found.');
    }
    if (conversation.type !== 'group') {
      if (req.file) safeDeleteFile(req.file.path);
      throw new ApiError(400, 'Only group conversations can be updated.');
    }
    if (!isParticipant(conversation, currentUserId) || !isAdmin(conversation, currentUserId)) {
      if (req.file) safeDeleteFile(req.file.path);
      throw new ApiError(403, 'Only group administrators can update group details.');
    }

    if (req.body.name !== undefined) conversation.name = req.body.name;
    if (req.body.description !== undefined) conversation.description = req.body.description;
    if (req.body.image !== undefined) conversation.image = req.body.image;

    if (req.file) {
      const ext = path.extname(req.file.filename);
      if (!verifyFileMagicBytes(req.file.path, ext)) {
        safeDeleteFile(req.file.path);
        throw new ApiError(400, 'Uploaded group image is invalid or corrupted.');
      }
      conversation.image = `/uploads/groups/${req.file.filename}`;
    }

    await conversation.save();

    const [usersMap, unreadMap] = await Promise.all([
      fetchUsersMap(conversation.participants, redisContext),
      computeUnreadCounts([conversation._id], currentUserId),
    ]);

    return sendSuccess(res, {
      message: 'Group updated successfully.',
      data: {
        conversation: formatConversation(conversation, usersMap, unreadMap.get(String(conversation._id)) || 0),
      },
    });
  });

  const addGroupMembers = asyncHandler(async (req, res) => {
    const { conversationId } = req.params;
    const { memberIds } = req.body;
    const currentUserId = req.user.id;

    const conversation = await Conversation.findById(conversationId).populate('lastMessage');
    if (!conversation) {
      throw new ApiError(404, 'Conversation not found.');
    }
    if (conversation.type !== 'group') {
      throw new ApiError(400, 'Members can only be added to group conversations.');
    }
    if (!isParticipant(conversation, currentUserId) || !isAdmin(conversation, currentUserId)) {
      throw new ApiError(403, 'Only group administrators can add members.');
    }

    const existingSet = new Set(conversation.participants.map(String));
    const uniqueNewIds = [...new Set(memberIds.map(String))].filter((id) => !existingSet.has(id));

    if (uniqueNewIds.length === 0) {
      throw new ApiError(400, 'All selected users are already members of this group.');
    }

    const newUsersMap = await fetchUsersMap(uniqueNewIds, redisContext);
    const missing = uniqueNewIds.filter((id) => !newUsersMap.has(id));
    if (missing.length > 0) {
      throw new ApiError(400, 'One or more users do not exist.');
    }

    if (existingSet.size + uniqueNewIds.length > 100) {
      throw new ApiError(400, 'Group cannot exceed 100 members.');
    }

    conversation.participants.push(...uniqueNewIds);
    await conversation.save();

    const [usersMap, unreadMap] = await Promise.all([
      fetchUsersMap(conversation.participants, redisContext),
      computeUnreadCounts([conversation._id], currentUserId),
    ]);

    return sendSuccess(res, {
      message: `${uniqueNewIds.length} member(s) added to the group.`,
      data: {
        conversation: formatConversation(conversation, usersMap, unreadMap.get(String(conversation._id)) || 0),
        addedMemberIds: uniqueNewIds,
      },
    });
  });

  const removeGroupMember = asyncHandler(async (req, res) => {
    const { conversationId, userId: targetUserId } = req.params;
    const currentUserId = req.user.id;

    const conversation = await Conversation.findById(conversationId).populate('lastMessage');
    if (!conversation) {
      throw new ApiError(404, 'Conversation not found.');
    }
    if (conversation.type !== 'group') {
      throw new ApiError(400, 'Members can only be removed from group conversations.');
    }
    if (!isParticipant(conversation, currentUserId)) {
      throw new ApiError(403, 'You are not a member of this group.');
    }

    const isSelfLeave = String(targetUserId) === String(currentUserId);
    if (!isSelfLeave && !isAdmin(conversation, currentUserId)) {
      throw new ApiError(403, 'Only group administrators can remove other members.');
    }

    if (!isParticipant(conversation, targetUserId)) {
      throw new ApiError(404, 'User is not a member of this group.');
    }

    conversation.participants = conversation.participants.filter(
      (pid) => String(pid) !== String(targetUserId)
    );
    conversation.admins = conversation.admins.filter(
      (aid) => String(aid) !== String(targetUserId)
    );

    if (conversation.participants.length === 0) {
      await Conversation.findByIdAndDelete(conversationId);
      await Message.deleteMany({ conversationId });
      return sendSuccess(res, {
        message: 'You left the group. Since no members remained, the group was deleted.',
        data: { deleted: true, conversationId, removedUserId: targetUserId },
      });
    }

    // Ensure group always retains at least one administrator
    if (conversation.admins.length === 0) {
      conversation.admins = [conversation.participants[0]];
    }

    await conversation.save();

    const [usersMap, unreadMap] = await Promise.all([
      fetchUsersMap(conversation.participants, redisContext),
      computeUnreadCounts([conversation._id], currentUserId),
    ]);

    return sendSuccess(res, {
      message: isSelfLeave ? 'You left the group.' : 'Member removed from the group.',
      data: {
        conversation: formatConversation(conversation, usersMap, unreadMap.get(String(conversation._id)) || 0),
        removedUserId: targetUserId,
        deleted: false,
      },
    });
  });

  const leaveGroup = asyncHandler(async (req, res) => {
    req.params.userId = req.user.id;
    return removeGroupMember(req, res);
  });

  // Internal service-to-service endpoints
  const internalCheckMembership = asyncHandler(async (req, res) => {
    const { conversationId, userId } = req.params;
    const conversation = await Conversation.findById(conversationId)
      .select('type participants admins')
      .lean();

    if (!conversation) {
      return sendSuccess(res, {
        message: 'Conversation not found.',
        data: { exists: false, isMember: false, isAdmin: false, participants: [] },
      });
    }

    const participants = conversation.participants.map(String);
    const admins = conversation.admins.map(String);

    return sendSuccess(res, {
      message: 'Membership checked.',
      data: {
        exists: true,
        type: conversation.type,
        isMember: participants.includes(String(userId)),
        isAdmin: admins.includes(String(userId)),
        participants,
        admins,
      },
    });
  });

  const internalGetUserConversationIds = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const conversations = await Conversation.find({ participants: userId }).select('_id').lean();
    return sendSuccess(res, {
      message: 'Conversation IDs retrieved.',
      data: { conversationIds: conversations.map((c) => String(c._id)) },
    });
  });

  const internalUpdateLastMessage = asyncHandler(async (req, res) => {
    const { conversationId } = req.params;
    const { messageId, createdAt } = req.body;
    if (!messageId || !mongoose.Types.ObjectId.isValid(String(messageId))) {
      throw new ApiError(400, 'Invalid messageId.');
    }
    const parsedDate = createdAt ? new Date(createdAt) : new Date();
    await Conversation.findByIdAndUpdate(conversationId, {
      $set: {
        lastMessage: messageId,
        lastMessageAt: Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
      },
    });
    return sendSuccess(res, { message: 'Last message updated.', data: { conversationId, messageId } });
  });

  return {
    createOrGetDirect,
    createGroup,
    getUserConversations,
    getConversationById,
    updateGroup,
    addGroupMembers,
    removeGroupMember,
    leaveGroup,
    internalCheckMembership,
    internalGetUserConversationIds,
    internalUpdateLastMessage,
  };
};
