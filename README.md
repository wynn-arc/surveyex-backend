# SurveyEx Backend

Node.js + Express + MongoDB REST API for the SurveyEx platform.

## Setup

```bash
npm install
cp .env.example .env   # fill in your values
npm run dev            # development (nodemon)
npm start              # production
```

### .env variables

| Variable | Description |
|---|---|
| `PORT` | Server port (default 5000) |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Strong random secret for signing tokens |
| `JWT_EXPIRES_IN` | Token lifetime e.g. `7d` |
| `CLIENT_ORIGIN` | Frontend URL for CORS e.g. `http://localhost:3000` |

---

## API Reference

All protected routes require: `Authorization: Bearer <token>`

---

### Auth — `/api/auth`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/register` | ❌ | Create account |
| POST | `/login` | ❌ | Login, returns JWT |
| GET | `/me` | ✅ | Get current user |
| PATCH | `/me` | ✅ | Update name/university/program |
| PATCH | `/change-password` | ✅ | Change password |

**Register / Login body:**
```json
{ "name": "Juan Reyes", "email": "juan@dlsu.edu.ph", "password": "securepass", "university": "De La Salle University", "program": "BS Psychology" }
```

**Response:**
```json
{ "success": true, "token": "eyJ...", "user": { "id": "...", "name": "Juan Reyes", "points": 50, ... } }
```

---

### Surveys — `/api/surveys`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/` | ❌ | Browse surveys (paginated, filterable) |
| GET | `/:id` | ❌ | Get single survey |
| POST | `/` | ✅ | Post a new survey |
| PATCH | `/:id` | ✅ | Edit survey (author only) |
| DELETE | `/:id` | ✅ | Delete survey (author or admin) |
| POST | `/:id/take` | ✅ | Record taking a survey, get redemption code |
| POST | `/:id/save` | ✅ | Toggle save/unsave a survey |
| GET | `/my/posted` | ✅ | Surveys posted by current user |
| GET | `/my/taken` | ✅ | Surveys current user has taken |
| GET | `/my/saved` | ✅ | Surveys saved for later |

**GET /api/surveys query params:**

| Param | Values | Default |
|---|---|---|
| `page` | number | 1 |
| `limit` | number | 12 |
| `category` | Psychology, Business, Technology, Health, Education, Other | — |
| `status` | active, closed, draft | active |
| `search` | text string | — |
| `sort` | boost, newest, closing | boost |

**POST /api/surveys body:**
```json
{
  "title": "Digital Habits Among Filipino Students",
  "description": "A 10-question study on mobile usage...",
  "url": "https://forms.gle/abc123",
  "category": "Psychology",
  "duration": "~8 minutes",
  "platform": "Google Forms",
  "targetResponses": 100,
  "closingDate": "2026-12-15",
  "criteria": ["Must be a college student", "Aged 18-25"],
  "collaborators": ["<userId>"],
  "boostLevel": 4
}
```

**POST /api/surveys/:id/take response:**
```json
{
  "success": true,
  "message": "Survey recorded! You earned 13 pts.",
  "redemptionCode": "XK7M2PQR",
  "pointsEarned": 13
}
```

---

## Points system

- New user signup: **+50 pts** welcome bonus
- Taking a survey: **+5 pts** base, +2 per boost level of that survey
- Boosting your survey costs points at posting time:

| Level | Cost |
|---|---|
| 0 | 0 pts |
| 1 | 10 pts |
| 2 | 20 pts |
| 3 | 30 pts |
| 4 | 40 pts |
| 5 | 60 pts |
| 6–10 | 80–200 pts |

---

## Project structure

```
surveyex-backend/
├── config/
│   └── db.js               # MongoDB connection
├── src/
│   ├── index.js             # Entry point, Express app
│   ├── controllers/
│   │   ├── authController.js
│   │   └── surveyController.js
│   ├── models/
│   │   ├── User.js
│   │   └── Survey.js
│   ├── middleware/
│   │   ├── auth.js          # JWT protect + adminOnly
│   │   └── errorHandler.js
│   ├── routes/
│   │   ├── auth.js
│   │   └── surveys.js
│   └── utils/
│       └── token.js
├── .env.example
└── package.json
```
