import mongoose from 'mongoose';

const GameConfigSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'GLOBAL', unique: true },
    nextOutcomeType: {
      type: String,
      enum: ['RANDOM', 'FORCE_TAI', 'FORCE_XIU', 'FORCE_DICE'],
      default: 'RANDOM',
    },
    forcedDice: {
      type: [Number],
      default: [6, 6, 5],
    },
    applyOnce: { type: Boolean, default: true },
    baccaratOutcomeType: {
      type: String,
      enum: ['RANDOM', 'FORCE_PLAYER', 'FORCE_BANKER', 'FORCE_TIE'],
      default: 'RANDOM',
    },
    baccaratApplyOnce: { type: Boolean, default: true },
    testMode: { type: Boolean, default: false },
    testDice: {
      type: [Number],
      default: [1, 4, 6],
    },
  },
  { timestamps: true, versionKey: false }
);

export default mongoose.models.GameConfig || mongoose.model('GameConfig', GameConfigSchema);
