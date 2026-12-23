import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Player from '@/models/Player';
import { hashPassword, setSessionCookie, ensureDefaultAccounts } from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const username = String(body.username || '').trim().replace(/\s+/g, '');
    const displayName = String(body.displayName || username).trim();
    const password = String(body.password || '');

    if (!username || username.length < 3) {
      return NextResponse.json(
        { success: false, message: 'Tên tài khoản phải có ít nhất 3 ký tự.' },
        { status: 400 }
      );
    }
    if (password.length < 4) {
      return NextResponse.json(
        { success: false, message: 'Mật khẩu phải có ít nhất 4 ký tự.' },
        { status: 400 }
      );
    }

    await connectDB();
    await ensureDefaultAccounts();

    const exists = await Player.findOne({ username });
    if (exists) {
      return NextResponse.json(
        { success: false, message: 'Tên tài khoản đã tồn tại.' },
        { status: 409 }
      );
    }

    const user = await Player.create({
      username,
      displayName: displayName || username,
      passwordHash: hashPassword(password),
      role: 'USER',
      balance: 10000,
      status: 'ACTIVE',
    });

    const res = NextResponse.json({
      success: true,
      user: {
        id: user._id.toString(),
        username: user.username,
        displayName: user.displayName,
        role: user.role,
        balance: user.balance,
        status: user.status,
      },
    });
    setSessionCookie(res, user);
    return res;
  } catch (error) {
    console.error('AUTH_REGISTER_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể đăng ký tài khoản.' },
      { status: 500 }
    );
  }
}
