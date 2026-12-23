import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import GameRound from '@/models/GameRound';
import AdminLog from '@/models/AdminLog';
import { requireAdmin } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET(request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode');
    const result = searchParams.get('result');
    const limit = Math.min(200, Math.max(10, Number(searchParams.get('limit')) || 50));

    await connectDB();

    const filter = {};
    if (mode && ['RANDOM', 'TEST', 'INTERVENED'].includes(mode)) {
      filter.mode = mode;
    }
    if (result && ['TAI', 'XIU'].includes(result)) {
      filter.result = result;
    }

    const rounds = await GameRound.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
    return NextResponse.json({
      success: true,
      rounds: rounds.map((r) => ({ ...r, id: r._id.toString() })),
    });
  } catch (error) {
    console.error('ADMIN_ROUNDS_GET_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể tải lịch sử phiên.' },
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
    const scope = searchParams.get('scope');

    await connectDB();

    if (scope === 'TEST') {
      const res = await GameRound.deleteMany({ mode: 'TEST' });
      await AdminLog.create({
        action: 'CLEAR_TEST_ROUNDS',
        target: 'ROUNDS',
        details: `Đã xóa ${res.deletedCount} phiên kiểm thử`,
      });
      return NextResponse.json({ success: true, deletedCount: res.deletedCount });
    }

    if (!id) {
      return NextResponse.json({ success: false, message: 'Thiếu ID phiên.' }, { status: 400 });
    }

    const deleted = await GameRound.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ success: false, message: 'Không tìm thấy phiên.' }, { status: 404 });
    }

    await AdminLog.create({
      action: 'DELETE_ROUND',
      target: id,
      details: `Xóa phiên #${id.slice(-6).toUpperCase()} (${deleted.dice.join('-')} · ${deleted.result})`,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('ADMIN_ROUNDS_DELETE_ERROR', error);
    return NextResponse.json({ success: false, message: 'Không thể xóa phiên.' }, { status: 500 });
  }
}
