import path from 'path';
import { ALLOWED_IMAGE_EXTENSIONS } from '../../../shared/configuration/constants.js';
import { ApiError, asyncHandler } from '../../../shared/middleware/errorHandler.js';
import { sendSuccess } from '../../../shared/utilities/response.js';
import { sanitizeOriginalFilename } from '../../../shared/utilities/sanitize.js';
import { safeDeleteFile, verifyFileMagicBytes } from '../../../shared/middleware/upload.js';

export const uploadAttachment = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Please select a valid file or image to upload.');
  }

  const ext = path.extname(req.file.filename).toLowerCase();
  const isContentValid = verifyFileMagicBytes(req.file.path, ext);

  if (!isContentValid) {
    safeDeleteFile(req.file.path);
    throw new ApiError(
      400,
      'Uploaded file content does not match its declared file type or appears unsafe.'
    );
  }

  const isImage = ALLOWED_IMAGE_EXTENSIONS.includes(ext);
  const category = isImage ? 'image' : 'file';
  const folder = isImage ? 'images' : 'files';

  const attachment = {
    url: `/uploads/${folder}/${req.file.filename}`,
    filename: req.file.filename,
    originalName: sanitizeOriginalFilename(req.file.originalname),
    mimeType: req.file.mimetype,
    size: req.file.size,
    category,
  };

  return sendSuccess(res, {
    statusCode: 201,
    message: 'File uploaded successfully.',
    data: { attachment },
  });
});
