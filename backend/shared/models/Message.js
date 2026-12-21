import mongoose from 'mongoose';

const receiptSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    at: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const attachmentSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    filename: { type: String, required: true, trim: true },
    originalName: { type: String, required: true, trim: true, maxlength: 200 },
    mimeType: { type: String, required: true, trim: true },
    size: { type: Number, required: true, min: 1 },
    category: { type: String, enum: ['image', 'file'], required: true },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    clientMessageId: {
      type: String,
      required: true,
      trim: true,
      maxlength: [100, 'clientMessageId too long'],
    },
    messageType: {
      type: String,
      enum: ['text', 'image', 'file'],
      default: 'text',
      required: true,
    },
    content: {
      type: String,
      default: '',
      trim: true,
      maxlength: [5000, 'Message cannot exceed 5000 characters'],
    },
    attachment: {
      type: attachmentSchema,
      default: null,
    },
    deliveredTo: {
      type: [receiptSchema],
      default: [],
    },
    readBy: {
      type: [receiptSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform: (_doc, ret) => {
        ret.id = String(ret._id);
        return ret;
      },
    },
  }
);

// Prevent duplicate message submissions from retries or double-clicks
messageSchema.index(
  { conversationId: 1, senderId: 1, clientMessageId: 1 },
  { unique: true }
);
// Fast cursor-based pagination (reverse chronological scan per conversation)
messageSchema.index({ conversationId: 1, createdAt: -1, _id: -1 });
// Fast unread count lookups
messageSchema.index({ conversationId: 1, 'readBy.userId': 1 });

export const Message = mongoose.models.Message || mongoose.model('Message', messageSchema);
