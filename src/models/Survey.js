const mongoose = require('mongoose');

const CATEGORIES = [
  'Psychology', 'Business', 'Technology', 'Health', 'Education',
  'Engineering', 'Law', 'Medicine', 'Political Science', 'Sociology',
  'Environmental Science', 'Communication', 'Economics', 'Arts & Humanities',
  'Computer Science', 'Nursing', 'Social Work', 'Other'
];
const DURATIONS = ['~5 minutes', '~8 minutes', '~10 minutes', '~15 minutes', '~20+ minutes'];
const PLATFORMS = ['Google Forms', 'Typeform', 'SurveyMonkey', 'Microsoft Forms', 'Other'];

const surveySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Survey title is required'],
      trim: true,
      maxlength: [120, 'Title cannot exceed 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: '',
    },
    url: {
      type: String,
      required: [true, 'Survey URL is required'],
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
      maxlength: [50, 'Category name too long'],
    },
    duration: {
      type: String,
      enum: DURATIONS,
      default: '~8 minutes',
    },
    platform: {
      type: String,
      enum: PLATFORMS,
      default: 'Google Forms',
    },
    targetResponses: {
      type: Number,
      min: [10, 'Target must be at least 10'],
      max: [500, 'Target cannot exceed 500'],
      default: 100,
    },
    closingDate: {
      type: Date,
    },
    criteria: [
      {
        type: String,
        trim: true,
      },
    ],

    // Author
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    // Collaborators (up to 7)
    collaborators: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],

    // Points rewarded to takers (based on boost level)
    pointsReward: {
      type: Number,
      default: 5,
      min: 0,
    },

    // Boost
    boostLevel: {
      type: Number,
      default: 0,
      min: 0,
      max: 10,
    },
    boostCost: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Responses tracking
    responses: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Users who took this survey
    respondents: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],

    status: {
      type: String,
      enum: ['active', 'closed', 'draft'],
      default: 'active',
    },

    isBoosted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual: remaining spots
surveySchema.virtual('remainingSpots').get(function () {
  return Math.max(0, this.targetResponses - this.responses);
});

// Virtual: progress percentage
surveySchema.virtual('progressPercent').get(function () {
  if (!this.targetResponses) return 0;
  return Math.min(100, Math.round((this.responses / this.targetResponses) * 100));
});

// Auto-close when target is reached
surveySchema.pre('save', function (next) {
  if (this.responses >= this.targetResponses) {
    this.status = 'closed';
  }
  if (this.boostLevel > 0) {
    this.isBoosted = true;
  }
  next();
});

// Indexes for common queries
surveySchema.index({ category: 1, status: 1 });
surveySchema.index({ author: 1 });
surveySchema.index({ boostLevel: -1, createdAt: -1 }); // boosted surveys first
surveySchema.index({ title: 'text', description: 'text' }); // full-text search

module.exports = mongoose.model('Survey', surveySchema);