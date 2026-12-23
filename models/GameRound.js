import mongoose from 'mongoose';

const GameRoundSchema = new mongoose.Schema(
  {
    dice: { type: [Number], required: true, validate: (v) => v.length === 3 },
    total: { type: Number, required: true },
    result: { type: String, enum: ['TAI', 'XIU'], required: true },
    mode: { type: String, enum: ['RANDOM', 'TEST', 'INTERVENED'], default: 'RANDOM' },
    playerUsername: { type: String, default: null },
    betSide: { type: String, enum: ['TAI', 'XIU', null], default: null },
    betAmount: { type: Number, default: 0 },
    payout: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export default mongoose.models.GameRound || mongoose.model('GameRound', GameRoundSchema);
