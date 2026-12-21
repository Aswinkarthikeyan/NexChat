import path from 'path';
import { User } from '../../../shared/models/User.js';
import { ApiError, asyncHandler } from '../../../shared/middleware/errorHandler.js';
import { escapeRegex, sanitizeUser } from '../../../shared/utilities/sanitize.js';
import { sendSuccess } from '../../../shared/utilities/response.js';
import { verifyFileMagicBytes, safeDeleteFile } from '../../../shared/middleware/upload.js';

export const createUserController = (redisContext) => {
  const getOnlineMap = async (userIds) => {
    try {
      return await redisContext.presence.getOnlineMap(userIds);
    } catch {
      return {};
    }
  };

  const listUsers = asyncHandler(async (req, res) => {
    const { limit, page } = req.query;
    const skip = (page - 1) * limit;

    const filter = { _id: { $ne: req.user.id } };
    const [users, total] = await Promise.all([
      User.find(filter)
        .select('name email profileImage bio lastSeen createdAt updatedAt')
        .sort({ name: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    const onlineMap = await getOnlineMap(users.map((u) => String(u._id)));
    const data = users.map((u) => sanitizeUser(u, onlineMap[String(u._id)] || false));

    return sendSuccess(res, {
      message: 'Users retrieved successfully.',
      data: { users: data },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasMore: skip + users.length < total,
      },
    });
  });

  const searchUsers = asyncHandler(async (req, res) => {
    const { q, limit, page } = req.query;
    const skip = (page - 1) * limit;

    const filter = { _id: { $ne: req.user.id } };
    if (q && q.length > 0) {
      const safeRegex = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ name: safeRegex }, { email: safeRegex }];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('name email profileImage bio lastSeen createdAt updatedAt')
        .sort({ name: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    const onlineMap = await getOnlineMap(users.map((u) => String(u._id)));
    const data = users.map((u) => sanitizeUser(u, onlineMap[String(u._id)] || false));

    return sendSuccess(res, {
      message: 'User search completed.',
      data: { users: data },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasMore: skip + users.length < total,
      },
    });
  });

  const getUserById = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const user = await User.findById(userId)
      .select('name email profileImage bio lastSeen createdAt updatedAt')
      .lean();

    if (!user) {
      throw new ApiError(404, 'User not found.');
    }

    const onlineMap = await getOnlineMap([String(user._id)]);
    return sendSuccess(res, {
      message: 'User retrieved successfully.',
      data: {
        user: sanitizeUser(user, onlineMap[String(user._id)] || false),
      },
    });
  });

  const getUserStatus = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const user = await User.findById(userId).select('lastSeen').lean();
    if (!user) {
      throw new ApiError(404, 'User not found.');
    }

    const isOnline = await redisContext.presence.isUserOnline(userId);
    return sendSuccess(res, {
      message: 'User presence retrieved.',
      data: {
        userId,
        isOnline,
        lastSeen: user.lastSeen,
      },
    });
  });

  const updateProfile = asyncHandler(async (req, res) => {
    const allowedUpdates = {};
    if (req.body.name !== undefined) allowedUpdates.name = req.body.name;
    if (req.body.bio !== undefined) allowedUpdates.bio = req.body.bio;
    if (req.body.profileImage !== undefined) allowedUpdates.profileImage = req.body.profileImage;

    if (req.file) {
      const ext = path.extname(req.file.filename);
      if (!verifyFileMagicBytes(req.file.path, ext)) {
        safeDeleteFile(req.file.path);
        throw new ApiError(400, 'Uploaded image file is invalid or corrupted.');
      }
      allowedUpdates.profileImage = `/uploads/avatars/${req.file.filename}`;
    }

    if (Object.keys(allowedUpdates).length === 0) {
      throw new ApiError(400, 'Provide at least one profile field to update.');
    }

    const updated = await User.findByIdAndUpdate(
      req.user.id,
      { $set: allowedUpdates },
      { new: true, runValidators: true }
    ).select('name email profileImage bio lastSeen createdAt updatedAt');

    if (!updated) {
      throw new ApiError(404, 'User not found.');
    }

    const isOnline = await redisContext.presence.isUserOnline(req.user.id);
    return sendSuccess(res, {
      message: 'Profile updated successfully.',
      data: {
        user: sanitizeUser(updated, isOnline),
      },
    });
  });

  const uploadAvatar = asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new ApiError(400, 'Please select an image file to upload.');
    }

    const ext = path.extname(req.file.filename);
    if (!verifyFileMagicBytes(req.file.path, ext)) {
      safeDeleteFile(req.file.path);
      throw new ApiError(400, 'Uploaded image file failed content validation.');
    }

    const profileImage = `/uploads/avatars/${req.file.filename}`;
    const updated = await User.findByIdAndUpdate(
      req.user.id,
      { $set: { profileImage } },
      { new: true }
    ).select('name email profileImage bio lastSeen createdAt updatedAt');

    if (!updated) {
      safeDeleteFile(req.file.path);
      throw new ApiError(404, 'User not found.');
    }

    const isOnline = await redisContext.presence.isUserOnline(req.user.id);
    return sendSuccess(res, {
      message: 'Profile image updated.',
      data: {
        profileImage,
        user: sanitizeUser(updated, isOnline),
      },
    });
  });

  // Internal service-to-service endpoints
  const internalBatchUsers = asyncHandler(async (req, res) => {
    const { userIds } = req.body;
    const uniqueIds = [...new Set(userIds)];

    const users = await User.find({ _id: { $in: uniqueIds } })
      .select('name email profileImage bio lastSeen createdAt updatedAt')
      .lean();

    const onlineMap = await getOnlineMap(users.map((u) => String(u._id)));
    const sanitized = users.map((u) => sanitizeUser(u, onlineMap[String(u._id)] || false));

    return sendSuccess(res, {
      message: 'Users fetched.',
      data: { users: sanitized },
    });
  });

  const internalUpdateLastSeen = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const lastSeen = new Date();
    await User.findByIdAndUpdate(userId, { $set: { lastSeen } });
    return sendSuccess(res, {
      message: 'Last seen updated.',
      data: { userId, lastSeen },
    });
  });

  return {
    listUsers,
    searchUsers,
    getUserById,
    getUserStatus,
    updateProfile,
    uploadAvatar,
    internalBatchUsers,
    internalUpdateLastSeen,
  };
};
