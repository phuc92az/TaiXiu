import mongoose from 'mongoose';

const AdminLogSchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    target: { type: String, default: 'SYSTEM' },
    details: { type: String, required: true },
    adminName: { type: String, default: 'Admin' },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

export default mongoose.models.AdminLog || mongoose.model('AdminLog', AdminLogSchema);
