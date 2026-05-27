const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const {
  getSurveys, getSurvey, createSurvey, updateSurvey, deleteSurvey,
  takeSurvey, saveSurvey, myPostedSurveys, myTakenSurveys, mySavedSurveys,
  boostSurvey,
} = require('../controllers/surveyController');
const { protect } = require('../middleware/auth');

const VALID_CATEGORIES = [
  'Psychology', 'Business', 'Technology', 'Health', 'Education',
  'Engineering', 'Law', 'Medicine', 'Political Science', 'Sociology',
  'Environmental Science', 'Communication', 'Economics', 'Arts & Humanities',
  'Computer Science', 'Nursing', 'Social Work', 'Other'
];

const surveyValidation = [
  body('title').trim().notEmpty().withMessage('Title is required').isLength({ max: 120 }),
  body('url').isURL().withMessage('A valid survey URL is required'),
  body('category').trim().notEmpty().withMessage('Category is required').isLength({ max: 50 }),
  body('targetResponses').optional().isInt({ min: 10, max: 500 }),
];

// "My surveys" sub-routes (must come before /:id to avoid collision)
router.get('/my/posted', protect, myPostedSurveys);
router.get('/my/taken', protect, myTakenSurveys);
router.get('/my/saved', protect, mySavedSurveys);

// Public browse
router.get('/', getSurveys);
router.get('/:id', getSurvey);

// Protected actions
router.post('/', protect, surveyValidation, createSurvey);
router.patch('/:id', protect, updateSurvey);
router.delete('/:id', protect, deleteSurvey);
router.post('/:id/take', protect, takeSurvey);
router.post('/:id/save', protect, saveSurvey);
router.post('/:id/boost', protect, boostSurvey);

module.exports = router;