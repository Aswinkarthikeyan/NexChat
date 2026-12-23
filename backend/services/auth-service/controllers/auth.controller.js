import bcrypt from 'bcryptjs';
import { User } from '../../../shared/models/User.js';
import { getCookieOptions } from '../../../shared/configuration/env.js';
import { env } from '../../../shared/configuration/env.js';
import { signAuthToken } from '../../../shared/middleware/auth.js';
import { ApiError, asyncHandler } from '../../../shared/middleware/errorHandler.js';
import { sanitizeUser } from '../../../shared/utilities/sanitize.js';
import { sendSuccess } from '../../../shared/utilities/response.js';
import { verifyFileMagicBytes, safeDeleteFile } from '../../../shared/middleware/upload.js';
import path from 'path';

const BCRYPT_SALT_ROUNDS = 12;

export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  // Handle optional uploaded avatar image during registration
  let profileImage = '';
  if (req.file) {
    const ext = path.extname(req.file.filename);
    if (!verifyFileMagicBytes(req.file.path, ext)) {
      safeDeleteFile(req.file.path);
      throw new ApiError(400, 'Uploaded image file is invalid or corrupted.');
    }
    profileImage = `/uploads/avatars/${req.file.filename}`;
  }

  const existing = await User.findOne({ email }).select('_id').lean();
  if (existing) {
    if (req.file) safeDeleteFile(req.file.path);
    throw new ApiError(409, 'An account with this email already exists.');
  }

  const hashedPassword = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  const user = await User.create({
    name,
    email,
    password: hashedPassword,
    profileImage,
    lastSeen: new Date(),
  });

  const token = signAuthToken(user);
  res.cookie(env.cookieName, token, getCookieOptions(false));

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Account registered successfully.',
    data: {
      user: sanitizeUser(user, true),
      token,
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const isPasswordValid = await bcrypt.compare(password, user.password);
  if (!isPasswordValid) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  user.lastSeen = new Date();
  await user.save();

  const token = signAuthToken(user);
  res.cookie(env.cookieName, token, getCookieOptions(false));

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged in successfully.',
    data: {
      user: sanitizeUser(user, true),
      token,
    },
  });
});

export const logout = asyncHandler(async (_req, res) => {
  res.clearCookie(env.cookieName, getCookieOptions(true));

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged out successfully.',
    data: null,
  });
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) {
    res.clearCookie(env.cookieName, getCookieOptions(true));
    throw new ApiError(401, 'User account no longer exists.');
  }

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Authenticated user retrieved.',
    data: {
      user: sanitizeUser(user),
    },
  });
});
