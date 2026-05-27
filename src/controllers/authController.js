const { validationResult } = require('express-validator');
const User = require('../models/User');
const { sendTokenResponse } = require('../utils/token');

// POST /api/auth/register
exports.register = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { name, email, password, university, program } = req.body;

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ success: false, message: 'Email already registered.' });
    }

    const user = await User.create({ name, email, password, university, program });
    sendTokenResponse(user, 201, res);
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/login
exports.login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { email, password } = req.body;

    const user = await User.findOne({ email }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ success: false, message: 'Account is deactivated.' });
    }

    sendTokenResponse(user, 200, res);
  } catch (err) {
    next(err);
  }
};

// GET /api/auth/me  (protected)
exports.getMe = async (req, res) => {
  res.json({ success: true, user: req.user.toPublicJSON() });
};

// PATCH /api/auth/me  (protected)
exports.updateMe = async (req, res, next) => {
  try {
    const { name, university, program } = req.body;

    // Don't allow password update through this route
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { name, university, program },
      { new: true, runValidators: true }
    );

    res.json({ success: true, user: updated.toPublicJSON() });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/redeem  (protected) — redeem a code issued by /surveys/:id/take
exports.redeemCode = async (req, res, next) => {
  try {
    const { code } = req.body;
    if (!code || code.length !== 8) {
      return res.status(400).json({ success: false, message: 'Enter a valid 8-character code.' });
    }
    const upper = code.toUpperCase();
    const user = await User.findById(req.user._id);

    if (user.usedCodes.includes(upper)) {
      return res.status(409).json({ success: false, message: 'This code has already been redeemed.' });
    }

    // Codes are stored on users who TOOK a survey (added during /surveys/:id/take)
    // Here we validate the code exists on any user's usedCodes list
    const issuer = await User.findOne({ usedCodes: upper });
    if (!issuer) {
      return res.status(404).json({ success: false, message: 'Invalid code. Please check and try again.' });
    }

    // Award a fixed 10 pts for manual redemption (survey take already gave pts at take time)
    const pointsEarned = 10;
    user.usedCodes.push(upper);
    user.points += pointsEarned;
    await user.save();

    res.json({ success: true, pointsEarned, message: 'Code redeemed successfully.' });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/auth/change-password  (protected)
exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Both currentPassword and newPassword are required.' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ success: false, message: 'New password must be at least 8 characters.' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!(await user.comparePassword(currentPassword))) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
    }

    user.password = newPassword;
    await user.save();

    sendTokenResponse(user, 200, res);
  } catch (err) {
    next(err);
  }
};
