import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Player from '@/models/Player';
import TopupTransaction from '@/models/TopupTransaction';
import AdminLog from '@/models/AdminLog';

export const runtime = 'nodejs';

function verifyWebhookAuth(request, rawBody) {
  const apiKey = process.env.SEPAY_API_KEY?.trim();
  const hmacSecret = process.env.SEPAY_HMAC_SECRET?.trim();

  if (apiKey) {
    const authHeader = request.headers.get('authorization') || '';
    const match = authHeader.match(/^(?:Apikey|Bearer)\s+(.+)$/i);
    const provided = match ? match[1].trim() : '';
    if (!provided || provided !== apiKey) {
      return { ok: false, reason: 'Invalid API Key' };
    }
  }

  if (hmacSecret) {
    const sig =
      request.headers.get('x-sepay-signature') ||
      request.headers.get('x-signature') ||
      '';
    const expected = crypto
      .createHmac('sha256', hmacSecret)
      .update(rawBody)
      .digest('hex');
    const sigBuf = Buffer.from(sig.trim().toLowerCase());
    const expBuf = Buffer.from(expected.toLowerCase());
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return { ok: false, reason: 'Invalid HMAC signature' };
    }
  }

  return { ok: true };
}

function extractUsernameFromContent(content) {
  if (!content) return null;
  const text = String(content).trim();
  // Supports "NAP khach_01", "NAPkhach_01", "TAIXIU khach_01"
  const match = text.match(/(?:NAP|TAIXIU)\s*([a-zA-Z0-9_]{3,32})/i);
  return match ? match[1] : null;
}

export async function POST(request) {
  try {
    const rawBody = await request.text();
    const auth = verifyWebhookAuth(request, rawBody);
    if (!auth.ok) {
      return NextResponse.json({ success: false, message: auth.reason }, { status: 401 });
    }

    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ success: false, message: 'Invalid JSON' }, { status: 400 });
    }

    const sepayId = Number(payload.id);
    const transferType = String(payload.transferType || '').toLowerCase();
    const transferAmount = Math.floor(Number(payload.transferAmount) || 0);
    const content = String(payload.content || '');

    if (!sepayId || transferType !== 'in' || transferAmount <= 0) {
      return NextResponse.json({
        success: true,
        ignored: true,
        message: 'Bỏ qua giao dịch không phải tiền vào.',
      });
    }

    await connectDB();

    const existing = await TopupTransaction.findOne({ sepayId }).lean();
    if (existing) {
      return NextResponse.json({
        success: true,
        duplicate: true,
        message: 'Giao dịch đã được xử lý trước đó.',
      });
    }

    const parsedUsername = extractUsernameFromContent(content);
    if (!parsedUsername) {
      return NextResponse.json({
        success: true,
        ignored: true,
        message: 'Không tìm thấy cú pháp NAP <username> trong nội dung chuyển khoản.',
      });
    }

    const escaped = parsedUsername.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const player = await Player.findOne({
      username: { $regex: `^${escaped}$`, $options: 'i' },
    });

    if (!player) {
      return NextResponse.json({
        success: true,
        ignored: true,
        message: `Không tìm thấy tài khoản "${parsedUsername}".`,
      });
    }

    // 1 VND = 1 point (1000 VND = 1000 points)
    const pointsAdded = transferAmount;
    player.balance += pointsAdded;
    await player.save();

    await TopupTransaction.create({
      sepayId,
      username: player.username,
      amount: transferAmount,
      pointsAdded,
      content,
      gateway: String(payload.gateway || ''),
      referenceCode: String(payload.referenceCode || ''),
      transactionDate: String(payload.transactionDate || ''),
      status: 'CREDITED',
    });

    await AdminLog.create({
      action: 'TOPUP_SEPAY',
      target: player.username,
      adminName: 'SEPAY_WEBHOOK',
      details: `Nạp ${transferAmount.toLocaleString('vi-VN')}đ -> +${pointsAdded.toLocaleString('vi-VN')} điểm (${payload.gateway || 'Bank'} · Ref: ${payload.referenceCode || sepayId})`,
    });

    return NextResponse.json({
      success: true,
      credited: true,
      username: player.username,
      pointsAdded,
      newBalance: player.balance,
    });
  } catch (error) {
    console.error('SEPAY_WEBHOOK_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Lỗi xử lý webhook SePay.' },
      { status: 500 }
    );
  }
}
