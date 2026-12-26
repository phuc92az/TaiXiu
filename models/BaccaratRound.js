import mongoose from 'mongoose';

const CardSchema = new mongoose.Schema(
  {
    rank: { type: String, required: true },
    suit: { type: String, required: true },
    points: { type: Number, required: true },
  },
  { _id: false }
);

const BaccaratRoundSchema = new mongoose.Schema(
  {
    playerCards: { type: [CardSchema], required: true },
    bankerCards: { type: [CardSchema], required: true },
    playerScore: { type: Number, required: true },
    bankerScore: { type: Number, required: true },
    result: { type: String, enum: ['PLAYER', 'BANKER', 'TIE'], required: true },
    mode: { type: String, enum: ['RANDOM', 'INTERVENED'], default: 'RANDOM' },
    playerUsername: { type: String, default: null },
    betSide: { type: String, enum: ['PLAYER', 'BANKER', 'TIE', null], default: null },
    betAmount: { type: Number, default: 0 },
    payout: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export default mongoose.models.BaccaratRound ||
  mongoose.model('BaccaratRound', BaccaratRoundSchema);
