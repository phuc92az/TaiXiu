import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { getSessionUser } from '@/lib/auth';
import TopupTransaction from '@/models/TopupTransaction';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json(
        { success: false, message: 'Vui lòng đăng nhập để nạp điểm.' },
        { status: 401 }
      );
    }

    const bankCode = (process.env.SEPAY_BANK_CODE || '').trim();
    const accountNumber = (process.env.SEPAY_ACCOUNT_NUMBER || '').trim();
    const accountName = (process.env.SEPAY_ACCOUNT_NAME || '').trim();

    await connectDB();
    const transactions = await TopupTransaction.find({ username: session.username })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    const uniqueCode = crypto.randomBytes(3).toString('hex').toUpperCase();

    return NextResponse.json({
      success: true,
      configured: Boolean(bankCode && accountNumber),
      bank: {
        bankCode,
        accountNumber,
        accountName,
      },
      transferContent: `NAP ${session.username} ${uniqueCode}`,
      rateText: '1 đồng = 1 điểm (1.000đ = 1.000 điểm)',
      balance: session.balance,
      transactions: transactions.map((t) => ({ ...t, id: t._id.toString() })),
    });
  } catch (error) {
    console.error('VIETQR_INFO_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể tải thông tin VietQR.' },
      { status: 500 }
    );
  }
}
