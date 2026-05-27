const { validationResult } = require('express-validator');
const Survey = require('../models/Survey');
const User = require('../models/User');

// ── helpers ──────────────────────────────────────────────────────────────────

const generateRedemptionCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no ambiguous chars
  let code = '';
  for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
};

// ── GET /api/surveys ──────────────────────────────────────────────────────────
exports.getSurveys = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 12,
      category,
      status = 'active',
      search,
      sort = 'boost', // boost | newest | closing
    } = req.query;

    const filter = {};
    if (status) filter.status = status;
    if (category) filter.category = category;
    if (search) filter.$text = { $search: search };

    let sortObj = {};
    if (sort === 'boost') sortObj = { boostLevel: -1, createdAt: -1 };
    else if (sort === 'newest') sortObj = { createdAt: -1 };
    else if (sort === 'closing') sortObj = { closingDate: 1 };
    else sortObj = { boostLevel: -1, createdAt: -1 };

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await Survey.countDocuments(filter);

    const surveys = await Survey.find(filter)
      .sort(sortObj)
      .skip(skip)
      .limit(parseInt(limit))
      .populate('author', 'name university program')
      .select('-respondents -__v');

    res.json({
      success: true,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      surveys,
    });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/surveys/:id ──────────────────────────────────────────────────────
exports.getSurvey = async (req, res, next) => {
  try {
    const survey = await Survey.findById(req.params.id)
      .populate('author', 'name university program')
      .populate('collaborators', 'name university program');

    if (!survey) {
      return res.status(404).json({ success: false, message: 'Survey not found.' });
    }

    res.json({ success: true, survey });
  } catch (err) {
    next(err);
  }
};

// ── POST /api/surveys ─────────────────────────────────────────────────────────
exports.createSurvey = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const {
      title, description, url, category, duration,
      platform, targetResponses, closingDate,
      criteria, collaborators, boostLevel, completionCode,
    } = req.body;

    // Calculate boost cost and points reward
    const boostCostMap = { 0: 0, 1: 10, 2: 20, 3: 30, 4: 40, 5: 60, 6: 80, 7: 100, 8: 130, 9: 160, 10: 200 };
    const level = Math.min(10, Math.max(0, parseInt(boostLevel) || 0));
    const boostCost = boostCostMap[level] || 0;
    const pointsReward = Math.max(5, 5 + level * 2); // base 5 pts + 2 per boost level

    // Check user has enough points for boost
    if (boostCost > req.user.points) {
      return res.status(400).json({
        success: false,
        message: `Not enough points for boost level ${level}. Need ${boostCost} pts, have ${req.user.points}.`,
      });
    }

    const survey = await Survey.create({
      title, description, url, category, duration,
      platform, targetResponses, closingDate,
      criteria: criteria || [],
      collaborators: collaborators || [],
      author: req.user._id,
      boostLevel: level,
      boostCost,
      pointsReward,
      completionCode: completionCode ? completionCode.toUpperCase().trim() : null,
    });

    // Deduct boost cost and track posted survey
    await User.findByIdAndUpdate(req.user._id, {
      $inc: { points: -boostCost },
      $push: { surveysPosted: survey._id },
    });

    const populated = await survey.populate('author', 'name university program');
    res.status(201).json({ success: true, survey: populated });
  } catch (err) {
    next(err);
  }
};

// ── PATCH /api/surveys/:id ────────────────────────────────────────────────────
exports.updateSurvey = async (req, res, next) => {
  try {
    const survey = await Survey.findById(req.params.id);
    if (!survey) return res.status(404).json({ success: false, message: 'Survey not found.' });

    // Only author can edit
    if (survey.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Only the survey author can edit it.' });
    }

    const allowed = ['title', 'description', 'url', 'category', 'duration',
      'platform', 'targetResponses', 'closingDate', 'criteria', 'collaborators', 'status'];
    allowed.forEach(field => {
      if (req.body[field] !== undefined) survey[field] = req.body[field];
    });

    await survey.save();
    res.json({ success: true, survey });
  } catch (err) {
    next(err);
  }
};

// ── DELETE /api/surveys/:id ───────────────────────────────────────────────────
exports.deleteSurvey = async (req, res, next) => {
  try {
    const survey = await Survey.findById(req.params.id);
    if (!survey) return res.status(404).json({ success: false, message: 'Survey not found.' });

    if (survey.author.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorised to delete this survey.' });
    }

    await survey.deleteOne();
    await User.findByIdAndUpdate(req.user._id, { $pull: { surveysPosted: survey._id } });

    res.json({ success: true, message: 'Survey deleted.' });
  } catch (err) {
    next(err);
  }
};

// ── POST /api/surveys/:id/take ────────────────────────────────────────────────
// Records that the current user took the survey and issues a redemption code
exports.takeSurvey = async (req, res, next) => {
  try {
    const survey = await Survey.findById(req.params.id);
    if (!survey) return res.status(404).json({ success: false, message: 'Survey not found.' });
    if (survey.status !== 'active') {
      return res.status(400).json({ success: false, message: 'This survey is no longer accepting responses.' });
    }
    if (survey.author.toString() === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot take your own survey.' });
    }
    if (survey.respondents.includes(req.user._id)) {
      return res.status(409).json({ success: false, message: 'You have already taken this survey.' });
    }
    if (survey.remainingSpots <= 0) {
      return res.status(400).json({ success: false, message: 'This survey has reached its response target.' });
    }

    // Generate unique redemption code
    let code;
    let unique = false;
    while (!unique) {
      code = generateRedemptionCode();
      const existing = await User.findOne({ usedCodes: code });
      if (!existing) unique = true;
    }

    // Update survey
    survey.respondents.push(req.user._id);
    survey.responses += 1;
    await survey.save();

    // Credit points to taker
    await User.findByIdAndUpdate(req.user._id, {
      $inc: { points: survey.pointsReward },
      $push: { surveysTaken: survey._id, usedCodes: code },
    });

    res.json({
      success: true,
      message: `Survey recorded! You earned ${survey.pointsReward} pts.`,
      redemptionCode: code,
      pointsEarned: survey.pointsReward,
    });
  } catch (err) {
    next(err);
  }
};

// ── POST /api/surveys/:id/save ────────────────────────────────────────────────
exports.saveSurvey = async (req, res, next) => {
  try {
    const survey = await Survey.findById(req.params.id);
    if (!survey) return res.status(404).json({ success: false, message: 'Survey not found.' });

    const user = await User.findById(req.user._id);
    const alreadySaved = user.savedSurveys.includes(survey._id);

    if (alreadySaved) {
      await User.findByIdAndUpdate(req.user._id, { $pull: { savedSurveys: survey._id } });
      return res.json({ success: true, saved: false, message: 'Survey removed from saved.' });
    }

    await User.findByIdAndUpdate(req.user._id, { $push: { savedSurveys: survey._id } });
    res.json({ success: true, saved: true, message: 'Survey saved for later.' });
  } catch (err) {
    next(err);
  }
};

// ── POST /api/surveys/:id/boost ───────────────────────────────────────────────
exports.boostSurvey = async (req, res, next) => {
  try {
    const survey = await Survey.findById(req.params.id);
    if (!survey) return res.status(404).json({ success: false, message: 'Survey not found.' });
    if (survey.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Only the survey author can boost it.' });
    }
    if (survey.status !== 'active') {
      return res.status(400).json({ success: false, message: 'Cannot boost a closed survey.' });
    }

    const boostCostMap = { 0:0, 1:10, 2:20, 3:30, 4:40, 5:60, 6:80, 7:100, 8:130, 9:160, 10:200 };
    const newLevel = Math.min(10, Math.max(0, parseInt(req.body.boostLevel) || 0));

    if (newLevel <= survey.boostLevel) {
      return res.status(400).json({ success: false, message: `Survey is already at boost level ${survey.boostLevel} or higher.` });
    }

    // Only charge the difference
    const currentCost = boostCostMap[survey.boostLevel] || 0;
    const newCost     = boostCostMap[newLevel] || 0;
    const diff        = newCost - currentCost;

    const user = await User.findById(req.user._id);
    if (user.points < diff) {
      return res.status(400).json({ success: false, message: `Not enough points. Need ${diff} pts, have ${user.points}.` });
    }

    survey.boostLevel   = newLevel;
    survey.boostCost    = newCost;
    survey.isBoosted    = true;
    survey.pointsReward = Math.max(5, 5 + newLevel * 2);
    await survey.save();

    user.points -= diff;
    await user.save();

    res.json({
      success: true,
      message: `Survey boosted to level ${newLevel}!`,
      boostLevel: newLevel,
      pointsSpent: diff,
      pointsRemaining: user.points,
      pointsReward: survey.pointsReward,
    });
  } catch (err) {
    next(err);
  }
};
exports.myPostedSurveys = async (req, res, next) => {
  try {
    const surveys = await Survey.find({ author: req.user._id })
      .sort({ createdAt: -1 })
      .select('-respondents -__v');
    res.json({ success: true, surveys });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/surveys/my/taken ─────────────────────────────────────────────────
exports.myTakenSurveys = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).populate({
      path: 'surveysTaken',
      select: '-respondents -__v',
      populate: { path: 'author', select: 'name university' },
    });
    res.json({ success: true, surveys: user.surveysTaken });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/surveys/my/saved ─────────────────────────────────────────────────
exports.mySavedSurveys = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).populate({
      path: 'savedSurveys',
      select: '-respondents -__v',
      populate: { path: 'author', select: 'name university' },
    });
    res.json({ success: true, surveys: user.savedSurveys });
  } catch (err) {
    next(err);
  }
};