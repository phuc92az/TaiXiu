import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import AdminLog from '@/models/AdminLog';
import { requireAdmin } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    await connectDB();
    const logs = await AdminLog.find().sort({ createdAt: -1 }).limit(120).lean();
    return NextResponse.json({
      success: true,
      logs: logs.map((l) => ({ ...l, id: l._id.toString() })),
    });
  } catch (error) {
    console.error('ADMIN_LOGS_GET_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể tải nhật ký thao tác.' },
      { status: 500 }
    );
  }
}
