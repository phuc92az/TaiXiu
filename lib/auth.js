import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Player from '@/models/Player';

const COOKIE_NAME = 'tx_session';
const SECRET = process.env.AUTH_SECRET || 'taixiu-casino-dev-secret-2026';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, originalHash] = stored.split(':');
  const hashBuffer = crypto.scryptSync(String(password), salt, 64);
  const originalBuffer = Buffer.from(originalHash, 'hex');
  if (hashBuffer.length !== originalBuffer.length) return false;
  return crypto.timingSafeEqual(hashBuffer, originalBuffer);
}

export function signSession(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export async function getSessionUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  const payload = verifySessionToken(token);
  if (!payload?.id) return null;

  await connectDB();
  const user = await Player.findById(payload.id).lean();
  if (!user) return null;

  return {
    id: user._id.toString(),
    username: user.username,
    displayName: user.displayName,
    role: user.role || 'USER',
    balance: user.balance,
    status: user.status,
  };
}

export async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) {
    return {
      error: NextResponse.json(
        { success: false, message: 'Vui lòng đăng nhập tài khoản Admin.' },
        { status: 401 }
      ),
    };
  }
  if (user.role !== 'ADMIN') {
    return {
      error: NextResponse.json(
        { success: false, message: 'Bạn không có quyền truy cập trang Admin.' },
        { status: 403 }
      ),
    };
  }
  if (user.status === 'LOCKED') {
    return {
      error: NextResponse.json(
        { success: false, message: 'Tài khoản Admin đang bị khóa.' },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export function setSessionCookie(response, user) {
  const token = signSession({
    id: user.id || user._id?.toString(),
    username: user.username,
    role: user.role || 'USER',
  });
  response.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearSessionCookie(response) {
  response.cookies.set(COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export async function ensureDefaultAccounts() {
  await connectDB();

  const existingAdmin = await Player.findOne({ username: 'admin' });
  if (!existingAdmin) {
    await Player.create({
      username: 'admin',
      displayName: 'Quản trị viên',
      passwordHash: hashPassword('admin123'),
      role: 'ADMIN',
      balance: 100000,
      status: 'ACTIVE',
    });
  } else if (!existingAdmin.passwordHash || existingAdmin.role !== 'ADMIN') {
    existingAdmin.role = 'ADMIN';
    if (!existingAdmin.passwordHash) existingAdmin.passwordHash = hashPassword('admin123');
    await existingAdmin.save();
  }

  const existingUser = await Player.findOne({ username: 'khach_01' });
  if (!existingUser) {
    await Player.create({
      username: 'khach_01',
      displayName: 'Khách 01',
      passwordHash: hashPassword('123456'),
      role: 'USER',
      balance: 10000,
      status: 'ACTIVE',
    });
  } else if (!existingUser.passwordHash) {
    existingUser.passwordHash = hashPassword('123456');
    await existingUser.save();
  }
}
