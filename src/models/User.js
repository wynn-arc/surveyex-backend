const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false, // never return password in queries
    },
    university: {
      type: String,
      trim: true,
      default: '',
    },
    program: {
      type: String,
      trim: true,
      default: '',
    },
    points: {
      type: Number,
      default: 50, // welcome bonus
      min: 0,
    },
    usedCodes: [
      {
        type: String,
        uppercase: true,
      },
    ],
    surveysPosted: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Survey',
      },
    ],
    surveysTaken: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Survey',
      },
    ],
    savedSurveys: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Survey',
      },
    ],
    googleId: {
      type: String,
      default: null,
    },
    avatar: {
      type: String,
      default: null,
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Compare password method
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Return public profile (strip sensitive fields)
userSchema.methods.toPublicJSON = function () {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    university: this.university,
    program: this.program,
    points: this.points,
    avatar: this.avatar,
    hasPassword: !!this.password,
    hasGoogle: !!this.googleId,
    role: this.role,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
