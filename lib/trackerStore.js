import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';

const DEFAULT_HOURS = [
  '09:00', '10:00', '11:00', '12:00',
  '13:00', '14:00', '15:00', '16:00',
  '17:00', '18:00', '19:00', '20:00',
  '21:00', '22:00', '23:00', '24:00',
];

export function createDefaultState() {
  return {
    key: 'mission-2000mt',
    headerLabel: 'SUN TWS | 31 DECEMBER 2026',
    title: 'MISSION 2,000 MT',
    subtitle: 'Four Plants. One Team. One Historic Milestone.',
    targetMt: 2000,
    previousDateLabel: '30.12.2026',
    openingMt: 1980.6,
    rows: DEFAULT_HOURS.map((time) => ({
      time,
      hourlyMt: time === '09:00' ? 7.6 : null,
    })),
    vinodPhone: process.env.NIRANJAN_WHATSAPP || '+94777726392',
    milestoneAlertSent: false,
    milestoneAlertSentAt: null,
    milestoneAlertValue: null,
    milestoneMessageId: null,
    lastUpdatedAt: new Date().toISOString(),
    lastUpdatedBy: 'Initial Sheet (09:00)',
    logs: [
      {
        at: new Date().toISOString(),
        type: 'info',
        message: 'Initialized Mission 2,000 MT tracker at 1,988.20 MT (99.41%).',
      },
    ],
  };
}

export function round2(num) {
  return Math.round((Number(num || 0) + Number.EPSILON) * 100) / 100;
}

export function computeMetrics(state) {
  const targetMt = Number(state.targetMt) > 0 ? Number(state.targetMt) : 2000;
  const openingMt = Number(state.openingMt) || 0;

  let running = openingMt;
  let todayTotal = 0;

  const computedRows = (state.rows || []).map((row) => {
    const val = row.hourlyMt !== null && row.hourlyMt !== undefined && row.hourlyMt !== ''
      ? Number(row.hourlyMt)
      : null;
    const validVal = val !== null && Number.isFinite(val) ? round2(val) : null;

    if (validVal !== null) {
      todayTotal = round2(todayTotal + validVal);
      running = round2(running + validVal);
    }

    return {
      time: row.time,
      hourlyMt: validVal,
      cumulativeMt: validVal !== null ? running : null,
      balanceMt: validVal !== null ? round2(targetMt - running) : null,
    };
  });

  const cumulativeMt = round2(openingMt + todayTotal);
  const balanceMt = round2(Math.max(0, targetMt - cumulativeMt));
  const rawBalanceMt = round2(targetMt - cumulativeMt);
  const excessMt = round2(Math.max(0, cumulativeMt - targetMt));
  const percentage = round2((cumulativeMt / targetMt) * 100);
  const isMilestoneReached = cumulativeMt >= targetMt;

  const filledRows = computedRows.filter((r) => r.hourlyMt !== null);
  const latestFilledTime = filledRows.length > 0
    ? filledRows[filledRows.length - 1].time
    : state.previousDateLabel;

  return {
    targetMt,
    openingMt,
    todayTotal,
    cumulativeMt,
    balanceMt,
    rawBalanceMt,
    excessMt,
    percentage,
    isMilestoneReached,
    latestFilledTime,
    computedRows,
  };
}

// --- Mongoose Persistence (with graceful local JSON / memory fallback) ---

const RowSchema = new mongoose.Schema(
  {
    time: { type: String, required: true },
    hourlyMt: { type: Number, default: null },
  },
  { _id: false }
);

const LogSchema = new mongoose.Schema(
  {
    at: { type: String, required: true },
    type: { type: String, default: 'info' },
    message: { type: String, required: true },
  },
  { _id: false }
);

const TrackerSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'mission-2000mt' },
    headerLabel: String,
    title: String,
    subtitle: String,
    targetMt: { type: Number, default: 2000 },
    previousDateLabel: { type: String, default: '30.12.2026' },
    openingMt: { type: Number, default: 1980.6 },
    rows: [RowSchema],
    vinodPhone: { type: String, default: '+94777726392' },
    milestoneAlertSent: { type: Boolean, default: false },
    milestoneAlertSentAt: { type: String, default: null },
    milestoneAlertValue: { type: Number, default: null },
    milestoneMessageId: { type: String, default: null },
    lastUpdatedAt: { type: String },
    lastUpdatedBy: { type: String },
    logs: [LogSchema],
  },
  { timestamps: true }
);

const TrackerModel =
  mongoose.models.MissionTracker || mongoose.model('MissionTracker', TrackerSchema);

let dbCached = global.__mission2000Db || { conn: null, promise: null };
global.__mission2000Db = dbCached;

const DEFAULT_MONGODB_URI =
  'mongodb+srv://savindudilanka9793_db_user:t9mDUBAhQqR33P9v@cluster0.tuz1edm.mongodb.net/mission_2000mt_db?retryWrites=true&w=majority';

async function connectMongo() {
  const uri = process.env.MONGODB_URI || DEFAULT_MONGODB_URI;
  if (!uri) return null;

  if (dbCached.conn) return dbCached.conn;

  if (!dbCached.promise) {
    dbCached.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 4000,
        connectTimeoutMS: 4000,
      })
      .then((m) => m)
      .catch((err) => {
        console.error('MongoDB connection failed, falling back to local store:', err.message);
        dbCached.promise = null;
        return null;
      });
  }

  dbCached.conn = await dbCached.promise;
  return dbCached.conn;
}

const LOCAL_FILE_PATH = path.join(process.cwd(), 'data', 'tracker-state.json');

function readLocalState() {
  if (global.__mission2000MemState) {
    return global.__mission2000MemState;
  }
  try {
    if (fs.existsSync(LOCAL_FILE_PATH)) {
      const raw = fs.readFileSync(LOCAL_FILE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      global.__mission2000MemState = parsed;
      return parsed;
    }
  } catch (err) {
    console.warn('Could not read local tracker state:', err.message);
  }
  const initial = createDefaultState();
  writeLocalState(initial);
  return initial;
}

function writeLocalState(state) {
  global.__mission2000MemState = state;
  try {
    const dir = path.dirname(LOCAL_FILE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(LOCAL_FILE_PATH, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // On read-only filesystems (e.g., serverless without MongoDB), memory cache still works
  }
}

export async function getTrackerState() {
  const conn = await connectMongo();
  if (conn) {
    let doc = await TrackerModel.findOne({ key: 'mission-2000mt' }).lean();
    if (!doc) {
      const created = await TrackerModel.create(createDefaultState());
      doc = created.toObject();
    }
    return sanitizeState(doc);
  }
  return sanitizeState(readLocalState());
}

export async function saveTrackerState(nextState) {
  const clean = sanitizeState(nextState);
  if (clean.logs && clean.logs.length > 30) {
    clean.logs = clean.logs.slice(-30);
  }

  const conn = await connectMongo();
  if (conn) {
    const updated = await TrackerModel.findOneAndUpdate(
      { key: 'mission-2000mt' },
      { $set: clean },
      { upsert: true, new: true }
    ).lean();
    return sanitizeState(updated);
  }

  writeLocalState(clean);
  return clean;
}

function sanitizeState(raw) {
  const def = createDefaultState();
  return {
    key: 'mission-2000mt',
    headerLabel: raw.headerLabel || def.headerLabel,
    title: raw.title || def.title,
    subtitle: raw.subtitle || def.subtitle,
    targetMt: Number(raw.targetMt) > 0 ? Number(raw.targetMt) : def.targetMt,
    previousDateLabel: raw.previousDateLabel || def.previousDateLabel,
    openingMt: raw.openingMt !== undefined && raw.openingMt !== null ? Number(raw.openingMt) : def.openingMt,
    rows: Array.isArray(raw.rows) && raw.rows.length > 0
      ? raw.rows.map((r) => ({
          time: String(r.time),
          hourlyMt: r.hourlyMt !== null && r.hourlyMt !== undefined && r.hourlyMt !== '' && Number.isFinite(Number(r.hourlyMt))
            ? round2(Number(r.hourlyMt))
            : null,
        }))
      : def.rows,
    vinodPhone: raw.vinodPhone || def.vinodPhone,
    milestoneAlertSent: Boolean(raw.milestoneAlertSent),
    milestoneAlertSentAt: raw.milestoneAlertSentAt || null,
    milestoneAlertValue: raw.milestoneAlertValue !== undefined && raw.milestoneAlertValue !== null
      ? Number(raw.milestoneAlertValue)
      : null,
    milestoneMessageId: raw.milestoneMessageId || null,
    lastUpdatedAt: raw.lastUpdatedAt || new Date().toISOString(),
    lastUpdatedBy: raw.lastUpdatedBy || 'Tracker',
    logs: Array.isArray(raw.logs) ? raw.logs.map((l) => ({
      at: l.at || new Date().toISOString(),
      type: l.type || 'info',
      message: String(l.message || ''),
    })) : def.logs,
  };
}
