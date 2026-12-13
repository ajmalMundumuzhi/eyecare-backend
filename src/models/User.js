
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  phone: {
    type: String,
    trim: true,
    default: ""
  },
  password: {
    type: String,
    required: true,
    select: false
  },
  membershipTierId: { type: mongoose.Schema.Types.ObjectId, ref: "MembershipTier", default: null },
  emailVerifiedAt: {
    type: Date,
    default: null
  },
  isActive: {
    type: Boolean,
    default: true
  },
  passwordResetTokenHash: {
    type: String,
    select: false
  },
  passwordResetExpires: {
    type: Date,
    select: false
  }
}, {
  timestamps: true
});

module.exports = mongoose.models.User ||
  mongoose.model("User", userSchema);
