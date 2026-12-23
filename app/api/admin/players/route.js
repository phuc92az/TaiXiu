import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Player from '@/models/Player';
import AdminLog from '@/models/AdminLog';
import { requireAdmin, hashPassword } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET(request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim();

    await connectDB();
    const filter = q
      ? {
          $or: [
            { username: { $regex: q, $options: 'i' } },
            { displayName: { $regex: q, $options: 'i' } },
          ],
        }
      : {};

    const players = await Player.find(filter).sort({ updatedAt: -1 }).lean();
    return NextResponse.json({
      success: true,
      players: players.map((p) => ({ ...p, id: p._id.toString() })),
    });
  } catch (error) {
    console.error('ADMIN_PLAYERS_GET_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể tải danh sách người chơi.' },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const body = await request.json();
    const username = String(body.username || '').trim();
    const displayName = String(body.displayName || username).trim();
    const password = String(body.password || '123456');
    const role = body.role === 'ADMIN' ? 'ADMIN' : 'USER';
    const balance = Math.max(0, Math.floor(Number(body.balance) || 0));

    if (!username) {
      return NextResponse.json(
        { success: false, message: 'Vui lòng nhập tên tài khoản.' },
        { status: 400 }
      );
    }

    await connectDB();
    const exists = await Player.findOne({ username });
    if (exists) {
      return NextResponse.json(
        { success: false, message: 'Tên tài khoản đã tồn tại.' },
        { status: 409 }
      );
    }

    const player = await Player.create({
      username,
      displayName,
      passwordHash: hashPassword(password),
      role,
      balance,
    });
    await AdminLog.create({
      action: 'CREATE_PLAYER',
      target: username,
      adminName: auth.user.username,
      details: `Tạo tài khoản ${role} "${displayName}" (${username}) với ${balance} điểm ảo`,
    });

    return NextResponse.json({
      success: true,
      player: { ...player.toObject(), id: player._id.toString() },
    });
  } catch (error) {
    console.error('ADMIN_PLAYERS_POST_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể tạo tài khoản người chơi.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const body = await request.json();
    const { id, action, amount, status, displayName, reason } = body;
    if (!id) {
      return NextResponse.json({ success: false, message: 'Thiếu ID người chơi.' }, { status: 400 });
    }

    await connectDB();
    const player = await Player.findById(id);
    if (!player) {
      return NextResponse.json(
        { success: false, message: 'Không tìm thấy người chơi.' },
        { status: 404 }
      );
    }

    if (action === 'ADJUST_BALANCE') {
      const delta = Math.floor(Number(amount) || 0);
      const nextBalance = Math.max(0, player.balance + delta);
      const prevBalance = player.balance;
      player.balance = nextBalance;
      await player.save();

      await AdminLog.create({
        action: 'ADJUST_BALANCE',
        target: player.username,
        details: `${delta >= 0 ? 'Cộng' : 'Trừ'} ${Math.abs(delta)} điểm (${prevBalance} -> ${nextBalance})${reason ? ` · Lý do: ${reason}` : ''}`,
      });
    } else if (action === 'SET_BALANCE') {
      const nextBalance = Math.max(0, Math.floor(Number(amount) || 0));
      const prevBalance = player.balance;
      player.balance = nextBalance;
      await player.save();

      await AdminLog.create({
        action: 'SET_BALANCE',
        target: player.username,
        details: `Đặt lại điểm ảo từ ${prevBalance} thành ${nextBalance}${reason ? ` · Lý do: ${reason}` : ''}`,
      });
    } else if (action === 'TOGGLE_STATUS') {
      const nextStatus = status === 'LOCKED' || status === 'ACTIVE'
        ? status
        : player.status === 'ACTIVE'
          ? 'LOCKED'
          : 'ACTIVE';
      player.status = nextStatus;
      await player.save();

      await AdminLog.create({
        action: nextStatus === 'LOCKED' ? 'LOCK_PLAYER' : 'UNLOCK_PLAYER',
        target: player.username,
        details: nextStatus === 'LOCKED' ? `Khóa tài khoản ${player.username}` : `Mở khóa tài khoản ${player.username}`,
      });
    } else if (action === 'UPDATE_PROFILE') {
      if (displayName && String(displayName).trim()) {
        player.displayName = String(displayName).trim();
        await player.save();
        await AdminLog.create({
          action: 'UPDATE_PLAYER',
          target: player.username,
          details: `Đổi tên hiển thị thành "${player.displayName}"`,
        });
      }
    } else {
      return NextResponse.json({ success: false, message: 'Thao tác không hợp lệ.' }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      player: { ...player.toObject(), id: player._id.toString() },
    });
  } catch (error) {
    console.error('ADMIN_PLAYERS_PATCH_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể cập nhật người chơi.' },
      { status: 500 }
    );
  }
}
