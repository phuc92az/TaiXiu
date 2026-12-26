import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import GameConfig from '@/models/GameConfig';
import AdminLog from '@/models/AdminLog';
import { requireAdmin } from '@/lib/auth';

export const runtime = 'nodejs';

function sanitizeDice(arr, fallback) {
  if (
    Array.isArray(arr) &&
    arr.length === 3 &&
    arr.every((n) => Number.isInteger(Number(n)) && Number(n) >= 1 && Number(n) <= 6)
  ) {
    return arr.map((n) => Number(n));
  }
  return fallback;
}

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    await connectDB();
    let config = await GameConfig.findOne({ key: 'GLOBAL' });
    if (!config) {
      config = await GameConfig.create({ key: 'GLOBAL' });
    }
    return NextResponse.json({ success: true, config });
  } catch (error) {
    console.error('ADMIN_CONFIG_GET_ERROR', error);
    return NextResponse.json({ success: false, message: 'Không thể tải cấu hình.' }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const body = await request.json();
    await connectDB();

    let config = await GameConfig.findOne({ key: 'GLOBAL' });
    if (!config) {
      config = await GameConfig.create({ key: 'GLOBAL' });
    }

    const validTypes = ['RANDOM', 'FORCE_TAI', 'FORCE_XIU', 'FORCE_DICE'];
    const logParts = [];

    if (validTypes.includes(body.nextOutcomeType)) {
      config.nextOutcomeType = body.nextOutcomeType;
      const labels = {
        RANDOM: 'Ngẫu nhiên (Tắt can thiệp)',
        FORCE_TAI: 'Can thiệp ép TÀI (11–17)',
        FORCE_XIU: 'Can thiệp ép XỈU (4–10)',
        FORCE_DICE: 'Can thiệp ép 3 mặt xúc xắc',
      };
      logParts.push(labels[body.nextOutcomeType]);
    }

    if (body.forcedDice !== undefined) {
      config.forcedDice = sanitizeDice(body.forcedDice, config.forcedDice);
      if (config.nextOutcomeType === 'FORCE_DICE') {
        logParts.push(`Xúc xắc ép: [${config.forcedDice.join(', ')}]`);
      }
    }

    if (typeof body.applyOnce === 'boolean') {
      config.applyOnce = body.applyOnce;
      logParts.push(body.applyOnce ? 'Tài Xỉu: Áp dụng 1 phiên' : 'Tài Xỉu: Áp dụng liên tục');
    }

    const validBaccaratTypes = ['RANDOM', 'FORCE_PLAYER', 'FORCE_BANKER', 'FORCE_TIE'];
    if (validBaccaratTypes.includes(body.baccaratOutcomeType)) {
      config.baccaratOutcomeType = body.baccaratOutcomeType;
      const bacLabels = {
        RANDOM: 'Baccarat: Ngẫu nhiên (Tắt can thiệp)',
        FORCE_PLAYER: 'Baccarat: Can thiệp ép PLAYER thắng',
        FORCE_BANKER: 'Baccarat: Can thiệp ép BANKER thắng',
        FORCE_TIE: 'Baccarat: Can thiệp ép TIE (Hòa)',
      };
      logParts.push(bacLabels[body.baccaratOutcomeType]);
    }

    if (typeof body.baccaratApplyOnce === 'boolean') {
      config.baccaratApplyOnce = body.baccaratApplyOnce;
      logParts.push(
        body.baccaratApplyOnce ? 'Baccarat: Áp dụng 1 phiên' : 'Baccarat: Áp dụng liên tục'
      );
    }

    if (typeof body.testMode === 'boolean') {
      config.testMode = body.testMode;
      logParts.push(body.testMode ? 'Bật chế độ kiểm thử toàn cục' : 'Tắt chế độ kiểm thử toàn cục');
    }

    if (body.testDice !== undefined) {
      config.testDice = sanitizeDice(body.testDice, config.testDice);
      logParts.push(`Bộ xúc xắc kiểm thử: [${config.testDice.join(', ')}]`);
    }

    await config.save();

    if (logParts.length > 0) {
      await AdminLog.create({
        action: body.testMode !== undefined ? 'UPDATE_TEST_MODE' : 'SET_INTERVENTION',
        target: 'GLOBAL_CONFIG',
        adminName: auth.user.username,
        details: logParts.join(' · '),
      });
    }

    return NextResponse.json({ success: true, config });
  } catch (error) {
    console.error('ADMIN_CONFIG_PATCH_ERROR', error);
    return NextResponse.json(
      { success: false, message: 'Không thể lưu cấu hình can thiệp.' },
      { status: 500 }
    );
  }
}
