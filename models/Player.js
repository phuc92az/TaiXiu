import mongoose from 'mongoose';

const PlayerSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    displayName: { type: String, required: true, trim: true },
    passwordHash: { type: String, default: '' },
    role: { type: String, enum: ['USER', 'ADMIN'], default: 'USER' },
    balance: { type: Number, default: 10000, min: 0 },
    status: { type: String, enum: ['ACTIVE', 'LOCKED'], default: 'ACTIVE' },
    totalBets: { type: Number, default: 0 },
    totalWins: { type: Number, default: 0 },
  },
  { timestamps: true, versionKey: false }
);

export default mongoose.models.Player || mongoose.model('Player', PlayerSchema);
