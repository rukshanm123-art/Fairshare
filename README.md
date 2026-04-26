# Fairshare

A full-stack expense splitting application with smart debt settlement, real-time sync, fraud detection, and spending analytics.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, Zustand, Chart.js, Socket.io-client, Axios |
| Backend | Node.js 20, Express 4, Socket.io |
| Database | PostgreSQL 16 via Prisma ORM |
| Cache | Redis 7 |
| Auth | JWT (bcryptjs), Google OAuth |
| File Uploads | Multer (local disk) |
| Containers | Docker Compose |

---

## Quick Start

**With Docker (recommended):**

```bash
git clone https://github.com/rukshanm123-art/fairshare.git
cd fairshare
docker-compose up -d --build
open http://localhost:5173
```

**Without Docker:**

```bash
# Backend
cd backend
cp .env.example .env        # fill in your DB and Redis URLs
npm install
npx prisma db push
npm run dev                 # runs on :3001

# Frontend (separate terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                 # runs on :5173
```

---

## Project Structure

```
fairshare/
├── docker-compose.yml
├── backend/
│   ├── prisma/
│   │   └── schema.prisma           Database schema (Prisma)
│   └── src/
│       ├── server.js               Express app entry point
│       ├── algorithms/
│       │   └── graphEngine.js      All settlement algorithms
│       ├── config/
│       │   └── database.js         Prisma client + Redis connection
│       ├── middleware/
│       │   ├── auth.js             JWT verification
│       │   ├── errorHandler.js     Global error handler
│       │   └── requireGroupMember.js  Group access control
│       ├── routes/
│       │   ├── auth.js
│       │   ├── groups.js
│       │   ├── expenses.js
│       │   ├── settlements.js
│       │   └── analytics.js
│       ├── services/
│       │   ├── balanceService.js   Redis-cached balance calculation
│       │   ├── emailService.js     Nodemailer notifications
│       │   ├── fraudService.js     Heuristic anomaly detection
│       │   ├── predictionService.js  Frequency-based suggestions
│       │   └── timelineService.js  Debt aging + priority queue
│       ├── sockets/
│       │   └── index.js            WebSocket event handlers
│       └── tests/
│           ├── graphEngine.test.js
│           └── settlement.auth.test.js
└── frontend/
    ├── index.html
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── api/client.js           Axios instance + auth interceptor
        ├── components/             Reusable UI components
        ├── hooks/
        │   ├── useApi.js
        │   └── useSocket.js        Socket.io singleton hook
        ├── pages/                  Dashboard, Groups, Expenses, Analytics, SettleUp
        ├── store/appStore.js       Zustand global state
        ├── styles/global.css
        └── utils/                  algorithms.js, formatters.js, predictions.js
```

---

## Settlement Algorithms

The settlement engine automatically selects the most appropriate algorithm based on group size:

| Group Size | Algorithm | Complexity |
|-----------|-----------|-----------|
| Up to 8 | `optimalSettle` — DFS backtracking, globally minimal transactions | Exponential (feasible at small scale) |
| 8 to 20 | `mediumGroupGreedySettle` — sorted greedy matching | O(n log n) |
| Over 20 | `greedySettle` — two-pointer | O(n log n) |

### Settlement Modes

| Mode | Description |
|------|-------------|
| **Optimal** (default) | Auto-selects algorithm by group size |
| **Fastest** | Same as Optimal |
| **Fair** | Each person pays only who they directly owe (preserves original graph edges) |
| **Social** | Prioritises paying frequent creditors first (based on history) |
| **Payer** | Each debtor pays back the original expense payer |
| **Cross-group** | Merges all user groups and settles globally — use `?advanced=true` |

> Cross-group mode can produce mathematically efficient but socially surprising results. Use with care.

---

## Features

**Expense Management**
- Add, edit, and delete shared expenses with receipt image upload
- Split by equal share, percentage, or exact amounts
- Category tagging and filtering

**Smart Settlement**
- Automatic algorithm selection based on group size
- Multiple settlement modes for different social dynamics
- One-click mark-as-paid flow

**Analytics**
- Monthly spending trends per group
- Category breakdown charts
- Net balance summary across all groups

**Fraud Detection**

Six heuristic checks run on every new expense:
- Duplicate submission within 24 hours
- Statistical outlier (amount > 3 standard deviations above group mean)
- Unusual payer (member rarely pays in this category)
- Rounding pattern mismatch
- Negative or zero amount
- Future-dated expense

**Debt Timeline**
- Priority score: `amount x log(age_days + 1)`
- Surfaces oldest and largest debts first

**Suggestions**
- Suggested payer: member who most frequently paid in that expense category
- Suggested split type: most-used split type in the group
- Frequency-based expense reminders

**Real-time Sync**
- WebSocket rooms per group
- Live balance updates pushed on every expense or settlement change

---

## API Reference

### Auth

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Get JWT token |
| GET | `/api/auth/me` | Current user info |

### Groups

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/groups` | List your groups |
| POST | `/api/groups` | Create a group |
| GET | `/api/groups/:id` | Group detail and balances |
| POST | `/api/groups/:id/members` | Add member by email |
| DELETE | `/api/groups/:id/members/:userId` | Remove member |

### Expenses

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/expenses?groupId=&category=` | List expenses |
| POST | `/api/expenses` | Add expense (multipart/form-data) |
| PUT | `/api/expenses/:id` | Update expense |
| DELETE | `/api/expenses/:id` | Delete expense |

### Settlements

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/settlements?groupId=&mode=` | Get settlements for a group |
| POST | `/api/settlements/:id/settle` | Mark settlement as paid |
| GET | `/api/settlements/timeline?groupId=` | Debt timeline (groupId optional) |
| GET | `/api/settlements/suggestions?groupId=` | Payment pattern analysis |
| GET | `/api/settlements/history` | Settled payment history |

### Analytics

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/analytics/summary` | User totals and net balance |
| GET | `/api/analytics/monthly?groupId=` | Monthly spend |
| GET | `/api/analytics/categories?groupId=` | Spend by category |
| GET | `/api/analytics/predictions?groupId=` | Frequency-based suggestions |

---

## WebSocket Events

| Client to Server | Payload | Effect |
|----------------|---------|--------|
| `join-group` | `{ groupId }` | Subscribe to group room |
| `leave-group` | `{ groupId }` | Unsubscribe from group room |
| `expense-added` | `{ expense, groupId }` | Broadcasts to group, triggers balance update |
| `expense-deleted` | `{ expenseId, groupId }` | Broadcasts to group, triggers balance update |
| `settlement-updated` | `{ settlement }` | Broadcasts to group, triggers balance update |

| Server to Client | Payload | Meaning |
|----------------|---------|---------|
| `expense-added` | `{ expense, groupId }` | New expense added |
| `expense-deleted` | `{ expenseId, groupId }` | Expense removed |
| `settlement-updated` | `{ settlement }` | Payment recorded |
| `balance-update` | `{ groupId, balances }` | Recalculated balances |

---

## Running Tests

```bash
cd backend
npm install
npm test
```

Test coverage includes: `buildDebtGraph`, `computeNetBalances`, `optimalSettle`, `greedySettle`, `mediumGroupGreedySettle`, `settleWithPayer`, `humanMode` (fastest / fair / social), and `crossGroupOptimal`.

---

## Environment Variables

**Backend (`backend/.env`):**

```env
PORT=3001
DATABASE_URL=postgresql://user:password@localhost:5432/fairshare
REDIS_URL=redis://localhost:6379
JWT_SECRET=your-secret-key
CLIENT_URL=http://localhost:5173
GOOGLE_CLIENT_ID=
EMAIL_USER=
EMAIL_PASS=
```

**Frontend (`frontend/.env`):**

```env
VITE_API_URL=http://localhost:3001
VITE_GOOGLE_CLIENT_ID=
```

---

## License

MIT
