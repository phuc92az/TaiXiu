import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { requireAdmin } from '@/lib/auth';
import BaccaratRound from '@/models/BaccaratRound';
import AdminLog from '@/models/AdminLog';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    await connectDB();
    const rounds = await BaccaratRound.find().sort({ createdAt: -1 }).limit(30).lean();
    return NextResponse.json({
      success: true,
      rounds: rounds.map((r) => ({ ...r, id: r._id.toString() })),
    });
  } catch (error) {
    console.error('ADMIN_BACCARAT_GET_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể tải danh sách ván Baccarat.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, message: 'Thiếu ID ván Baccarat.' }, { status: 400 });
    }

    await connectDB();
    const deleted = await BaccaratRound.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ success: false, message: 'Không tìm thấy ván Baccarat.' }, { status: 404 });
    }

    await AdminLog.create({
      action: 'DELETE_BACCARAT_ROUND',
      target: id,
      adminName: auth.user.username,
      details: `Xóa ván Baccarat #${id.slice(-6).toUpperCase()} (P:${deleted.playerScore} - B:${deleted.bankerScore} · ${deleted.result})`,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('ADMIN_BACCARAT_DELETE_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể xóa ván Baccarat.' },
      { status: 500 }
    );
  }
}
