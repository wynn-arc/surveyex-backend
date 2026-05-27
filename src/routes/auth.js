const express = require('express');
const { body } = require('express-validator');
const passport = require('passport');
const router = express.Router();
const { register, login, getMe, updateMe, changePassword, redeemCode } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { signToken } = require('../utils/token');

const registerValidation = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
];

const loginValidation = [
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').notEmpty().withMessage('Password is required'),
];

// Email/password routes
router.post('/register', registerValidation, register);
router.post('/login', loginValidation, login);
router.get('/me', protect, getMe);
router.patch('/me', protect, updateMe);
router.patch('/change-password', protect, changePassword);
router.post('/redeem', protect, redeemCode);

// ── Google OAuth ──────────────────────────────────────────────────────────────

// Step 1: redirect user to Google
router.get('/google',
  passport.authenticate('google', { scope: ['profile', 'email'], session: false })
);

// Step 2: Google redirects back here
router.get('/google/callback',
  passport.authenticate('google', { session: false, failureRedirect: `${process.env.CLIENT_ORIGIN}/survey-exchange-wired.html?auth=error` }),
  (req, res) => {
    const token = signToken(req.user._id);
    const user  = encodeURIComponent(JSON.stringify(req.user.toPublicJSON()));
    // Strip any trailing slash or .html filename from CLIENT_ORIGIN
    let origin = (process.env.CLIENT_ORIGIN || 'http://127.0.0.1:5500')
      .replace(/\/survey-exchange-wired\.html.*$/, '')
      .replace(/\/$/, '');
    res.redirect(`${origin}/survey-exchange-wired.html#token=${token}&user=${user}`);
  }
);

module.exports = router;