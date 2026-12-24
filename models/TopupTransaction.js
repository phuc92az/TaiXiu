import mongoose from 'mongoose';

const TopupTransactionSchema = new mongoose.Schema(
  {
    sepayId: { type: Number, required: true, unique: true },
    username: { type: String, required: true, index: true },
    amount: { type: Number, required: true, min: 1 },
    pointsAdded: { type: Number, required: true, min: 1 },
    content: { type: String, default: '' },
    gateway: { type: String, default: '' },
    referenceCode: { type: String, default: '' },
    transactionDate: { type: String, default: '' },
    status: { type: String, enum: ['CREDITED', 'IGNORED'], default: 'CREDITED' },
  },
  { timestamps: true, versionKey: false }
);

export default mongoose.models.TopupTransaction ||
  mongoose.model('TopupTransaction', TopupTransactionSchema);
