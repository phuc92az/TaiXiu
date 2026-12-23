import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Player from '@/models/Player';
import {
  ensureDefaultAccounts,
  verifyPassword,
  setSessionCookie,
} from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const expectedRole = body.expectedRole === 'ADMIN' || body.expectedRole === 'USER'
      ? body.expectedRole
      : null;

    if (!username || !password) {
      return NextResponse.json(
        { success: false, message: 'Vui lòng nhập tên đăng nhập và mật khẩu.' },
        { status: 400 }
      );
    }

    await connectDB();
    await ensureDefaultAccounts();

    const user = await Player.findOne({ username });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json(
        { success: false, message: 'Sai tên đăng nhập hoặc mật khẩu.' },
        { status: 401 }
      );
    }

    if (user.status === 'LOCKED') {
      return NextResponse.json(
        { success: false, message: 'Tài khoản này đã bị khóa bởi Admin.' },
        { status: 403 }
      );
    }

    const userRole = user.role || 'USER';
    if (expectedRole === 'ADMIN' && userRole !== 'ADMIN') {
      return NextResponse.json(
        { success: false, message: 'Tài khoản này không có quyền Admin.' },
        { status: 403 }
      );
    }
    if (expectedRole === 'USER' && userRole !== 'USER') {
      return NextResponse.json(
        { success: false, message: 'Đây là tài khoản Admin. Vui lòng đăng nhập tại /admin.' },
        { status: 403 }
      );
    }

    const res = NextResponse.json({
      success: true,
      user: {
        id: user._id.toString(),
        username: user.username,
        displayName: user.displayName,
        role: userRole,
        balance: user.balance,
        status: user.status,
      },
    });
    setSessionCookie(res, user);
    return res;
  } catch (error) {
    console.error('AUTH_LOGIN_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể đăng nhập lúc này.' },
      { status: 500 }
    );
  }
}
