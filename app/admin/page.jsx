'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import './admin.css';

const money = (n) => new Intl.NumberFormat('vi-VN').format(n || 0);
const fmtTime = (d) =>
  d ? new Date(d).toLocaleString('vi-VN', { hour12: false }) : '—';

const TABS = [
  { id: 'dashboard', label: '1. Dashboard' },
  { id: 'players', label: '2. Tài khoản người chơi' },
  { id: 'points', label: '3. Quản lý điểm ảo' },
  { id: 'rounds', label: '4. Phiên & Can thiệp' },
  { id: 'history', label: '5. Lịch sử xúc xắc' },
  { id: 'test', label: '6. Chế độ kiểm thử' },
  { id: 'logs', label: '7. Nhật ký Admin' },
  { id: 'revenue', label: '8. Doanh thu' },
];

export default function AdminPage() {
  const router = useRouter();
  const [adminUser, setAdminUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  // Admin inline login state
  const [loginUsername, setLoginUsername] = useState('admin');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  const [tab, setTab] = useState('dashboard');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  const [overview, setOverview] = useState(null);
  const [players, setPlayers] = useState([]);
  const [searchQ, setSearchQ] = useState('');
  const [rounds, setRounds] = useState([]);
  const [roundFilterMode, setRoundFilterMode] = useState('ALL');
  const [roundFilterResult, setRoundFilterResult] = useState('ALL');
  const [logs, setLogs] = useState([]);
  const [baccaratRounds, setBaccaratRounds] = useState([]);
  const [revenueData, setRevenueData] = useState(null);
  const [revenueDays, setRevenueDays] = useState(14);
  const [config, setConfig] = useState({
    nextOutcomeType: 'RANDOM',
    forcedDice: [6, 6, 5],
    applyOnce: true,
    baccaratOutcomeType: 'RANDOM',
    baccaratApplyOnce: true,
    testMode: false,
    testDice: [1, 4, 6],
  });

  // Create player form
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('123456');
  const [newRole, setNewRole] = useState('USER');
  const [newBalance, setNewBalance] = useState(10000);

  // Points adjustment form
  const [selectedPlayerId, setSelectedPlayerId] = useState('');
  const [pointAmount, setPointAmount] = useState(1000);
  const [pointReason, setPointReason] = useState('');

  // Test roll state
  const [testRollDice, setTestRollDice] = useState([1, 4, 6]);
  const [lastTestRound, setLastTestRound] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, plRes, rdRes, lgRes, rvRes, bcRes] = await Promise.all([
        fetch('/api/admin/overview'),
        fetch(`/api/admin/players?q=${encodeURIComponent(searchQ)}`),
        fetch(
          `/api/admin/rounds?mode=${roundFilterMode}&result=${roundFilterResult}&limit=80`
        ),
        fetch('/api/admin/logs'),
        fetch(`/api/admin/revenue?days=${revenueDays}`),
        fetch('/api/admin/baccarat'),
      ]);
      const [ov, pl, rd, lg, rv, bc] = await Promise.all([
        ovRes.json(),
        plRes.json(),
        rdRes.json(),
        lgRes.json(),
        rvRes.json(),
        bcRes.json(),
      ]);

      if (ov.success) {
        setOverview(ov);
        if (ov.config) setConfig(ov.config);
      }
      if (pl.success) {
        setPlayers(pl.players);
        if (!selectedPlayerId && pl.players.length > 0) {
          setSelectedPlayerId(pl.players[0].id);
        }
      }
      if (rd.success) setRounds(rd.rounds);
      if (lg.success) setLogs(lg.logs);
      if (rv.success) setRevenueData(rv);
      if (bc.success) setBaccaratRounds(bc.rounds);
    } catch {
      setNotice('Không thể tải dữ liệu quản trị.');
    } finally {
      setLoading(false);
    }
  }, [searchQ, roundFilterMode, roundFilterResult, selectedPlayerId, revenueDays]);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.user?.role === 'ADMIN') {
          setAdminUser(data.user);
        } else {
          setAdminUser(null);
        }
      })
      .catch(() => setAdminUser(null))
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (adminUser) {
      loadAll();
    }
  }, [adminUser, loadAll]);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setAdminUser(null);
    setLoginPassword('');
    setLoginError('');
    router.push('/login');
    router.refresh();
  }

  async function handleAdminLogin(e) {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername,
          password: loginPassword,
          expectedRole: 'ADMIN',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setLoginError(data.message || 'Đăng nhập Admin thất bại.');
        return;
      }
      setAdminUser(data.user);
      setLoginPassword('');
    } catch {
      setLoginError('Không thể kết nối tới máy chủ.');
    } finally {
      setLoginBusy(false);
    }
  }

  async function createPlayer(e) {
    e.preventDefault();
    const res = await fetch('/api/admin/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: newUsername,
        displayName: newDisplayName || newUsername,
        password: newPassword || '123456',
        role: newRole,
        balance: Number(newBalance),
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      setNotice(data.message || 'Lỗi tạo tài khoản.');
      return;
    }
    setNewUsername('');
    setNewDisplayName('');
    setNotice(`Đã tạo tài khoản ${data.player.username}.`);
    loadAll();
  }

  async function togglePlayerStatus(player) {
    const res = await fetch('/api/admin/players', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: player.id, action: 'TOGGLE_STATUS' }),
    });
    const data = await res.json();
    if (data.success) {
      setNotice(
        `Đã ${data.player.status === 'LOCKED' ? 'khóa' : 'mở khóa'} tài khoản ${data.player.username}.`
      );
      loadAll();
    }
  }

  async function adjustPlayerPoints(id, action, amount, reason = '') {
    const res = await fetch('/api/admin/players', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action, amount, reason }),
    });
    const data = await res.json();
    if (data.success) {
      setNotice(
        `Đã cập nhật điểm của ${data.player.username}: ${money(data.player.balance)} điểm.`
      );
      loadAll();
    } else {
      setNotice(data.message || 'Không thể cập nhật điểm.');
    }
  }

  async function saveConfig(patch) {
    const next = { ...config, ...patch };
    setConfig(next);
    const res = await fetch('/api/admin/config', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (data.success) {
      setConfig(data.config);
      setNotice('Đã lưu cấu hình điều khiển & can thiệp kết quả.');
      loadAll();
    } else {
      setNotice(data.message || 'Không thể lưu cấu hình.');
    }
  }

  async function deleteRound(id) {
    const res = await fetch(`/api/admin/rounds?id=${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      setNotice('Đã xóa phiên chơi.');
      loadAll();
    }
  }

  async function deleteBaccaratRound(id) {
    const res = await fetch(`/api/admin/baccarat?id=${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      setNotice('Đã xóa ván Baccarat.');
      loadAll();
    }
  }

  async function clearTestRounds() {
    const res = await fetch('/api/admin/rounds?scope=TEST', { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      setNotice(`Đã xóa ${data.deletedCount} phiên kiểm thử.`);
      loadAll();
    }
  }

  async function runTestRoll() {
    const res = await fetch('/api/admin/test-roll', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dice: testRollDice }),
    });
    const data = await res.json();
    if (data.success) {
      setLastTestRound(data.round);
      setNotice(
        `Đã chạy kiểm thử: [${data.round.dice.join(', ')}] = ${data.round.total} (${data.round.result}).`
      );
      loadAll();
    } else {
      setNotice(data.message || 'Lỗi chạy kiểm thử.');
    }
  }

  const stats = overview?.stats || {
    totalPlayers: 0,
    activePlayers: 0,
    lockedPlayers: 0,
    totalVirtualPoints: 0,
    totalRounds: 0,
    taiRounds: 0,
    xiuRounds: 0,
    intervenedRounds: 0,
    testRounds: 0,
    totalBetVolume: 0,
    totalPayoutVolume: 0,
  };

  const taiPct =
    stats.totalRounds > 0 ? Math.round((stats.taiRounds / stats.totalRounds) * 100) : 50;

  if (!authChecked) {
    return (
      <main className="admin-shell">
        <div className="panel-card" style={{ maxWidth: 460, margin: '60px auto', textAlign: 'center' }}>
          <h2>Đang kiểm tra quyền Admin...</h2>
        </div>
      </main>
    );
  }

  if (!adminUser) {
    return (
      <main className="admin-shell">
        <div className="panel-card" style={{ maxWidth: 440, margin: '60px auto' }}>
          <div className="eyebrow" style={{ textAlign: 'center' }}>
            ✦ KHU VỰC QUẢN TRỊ RIÊNG ✦
          </div>
          <h2 style={{ marginTop: 10, textAlign: 'center' }}>ĐĂNG NHẬP ADMIN</h2>
          <p style={{ color: 'var(--muted)', fontSize: 13, textAlign: 'center', marginTop: 0 }}>
            Nhập đúng tài khoản có quyền <b>ADMIN</b> để vào trang quản trị.
          </p>

          <form onSubmit={handleAdminLogin} style={{ display: 'grid', gap: 12, marginTop: 16 }}>
            <div className="field">
              <label>TÀI KHOẢN ADMIN</label>
              <input
                type="text"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value.replace(/\s+/g, ''))}
                required
              />
            </div>
            <div className="field">
              <label>MẬT KHẨU</label>
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Nhập mật khẩu Admin"
                required
              />
            </div>

            {loginError && (
              <div
                style={{
                  background: '#8c242955',
                  border: '1px solid #e06b6766',
                  color: '#ffb8b5',
                  padding: '9px 12px',
                  borderRadius: 9,
                  fontSize: 12,
                }}
              >
                {loginError}
              </div>
            )}

            <button type="submit" className="admin-btn gold" disabled={loginBusy} style={{ padding: 12 }}>
              {loginBusy ? 'ĐANG XÁC THỰC...' : '✦ ĐĂNG NHẬP VÀO ADMIN'}
            </button>
          </form>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 16,
              fontSize: 12,
              color: 'var(--muted)',
            }}
          >
            <span>Mặc định: admin / admin123</span>
            <Link href="/" style={{ color: 'var(--gold)', textDecoration: 'none' }}>
              ← Về bàn chơi
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="admin-shell">
      <header className="admin-header">
        <div className="admin-title">
          <div className="eyebrow">✦ GOLDEN LUCK · QUẢN TRỊ HỆ THỐNG ✦</div>
          <h1>TRANG QUẢN TRỊ ADMIN</h1>
        </div>
        <div className="admin-actions">
          <span className="badge intervened">ADMIN: {adminUser.username}</span>
          <button className="admin-btn" onClick={loadAll} disabled={loading}>
            {loading ? 'Đang tải...' : '↻ Làm mới'}
          </button>
          <button className="admin-btn danger" onClick={handleLogout}>
            Đăng xuất
          </button>
        </div>
      </header>

      <nav className="admin-tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`admin-tab ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {notice && (
        <div className="admin-banner">
          <span>{notice}</span>
          <button className="mini-btn" onClick={() => setNotice('')}>
            Đóng
          </button>
        </div>
      )}

      {/* 1. DASHBOARD */}
      {tab === 'dashboard' && (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <span>NGƯỜI CHƠI</span>
              <strong>{money(stats.totalPlayers)}</strong>
              <small>
                Hoạt động: {stats.activePlayers} · Bị khóa: {stats.lockedPlayers}
              </small>
            </div>
            <div className="kpi-card">
              <span>TỔNG ĐIỂM ẢO LƯU HÀNH</span>
              <strong>◈ {money(stats.totalVirtualPoints)}</strong>
              <small>Tổng điểm hiện có của tất cả tài khoản</small>
            </div>
            <div className="kpi-card">
              <span>TỔNG SỐ PHIÊN</span>
              <strong>{money(stats.totalRounds)}</strong>
              <small>
                Can thiệp: {stats.intervenedRounds} · Kiểm thử: {stats.testRounds}
              </small>
            </div>
            <div className="kpi-card">
              <span>TỔNG CƯỢC / TRẢ THƯỞNG</span>
              <strong>{money(stats.totalBetVolume)}</strong>
              <small>Đã trả thưởng: {money(stats.totalPayoutVolume)} điểm</small>
            </div>
          </div>

          <div className="panel-card">
            <h2>Tỷ lệ kết quả Tài / Xỉu & Trạng thái can thiệp</h2>
            <div className="ratio-bar">
              <div className="ratio-tai" style={{ width: `${taiPct}%` }} />
            </div>
            <div className="ratio-legend">
              <span>
                TÀI: {stats.taiRounds} phiên ({taiPct}%)
              </span>
              <span>
                Chế độ kế tiếp:{' '}
                <b style={{ color: 'var(--gold2)' }}>{config.nextOutcomeType}</b>
              </span>
              <span>
                XỈU: {stats.xiuRounds} phiên ({100 - taiPct}%)
              </span>
            </div>
          </div>

          <div className="two-col">
            <div className="panel-card">
              <h2>Phiên chơi gần nhất</h2>
              <div className="table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Xúc xắc</th>
                      <th>Tổng</th>
                      <th>Kết quả</th>
                      <th>Chế độ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(overview?.recentRounds || []).map((r) => (
                      <tr key={r.id}>
                        <td>
                          <span className="dice-inline">
                            {r.dice.map((d, i) => (
                              <span
                                key={i}
                                className={`dice-chip ${d === 1 || d === 4 ? 'red' : ''}`}
                              >
                                {d}
                              </span>
                            ))}
                          </span>
                        </td>
                        <td>{r.total}</td>
                        <td>
                          <span className={`badge ${r.result === 'TAI' ? 'tai' : 'xiu'}`}>
                            {r.result}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${r.mode.toLowerCase()}`}>{r.mode}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="panel-card">
              <h2>Nhật ký Admin gần đây</h2>
              <div className="table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Thao tác</th>
                      <th>Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(overview?.recentLogs || []).map((l) => (
                      <tr key={l.id}>
                        <td>
                          <span className="badge intervened">{l.action}</span>
                        </td>
                        <td style={{ whiteSpace: 'normal' }}>{l.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}

      {/* 2. QUẢN LÝ TÀI KHOẢN NGƯỜI CHƠI */}
      {tab === 'players' && (
        <>
          <div className="panel-card">
            <h2>Tạo tài khoản người chơi mới</h2>
            <form className="form-row" onSubmit={createPlayer}>
              <div className="field">
                <label>TÊN ĐĂNG NHẬP</label>
                <input
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value.replace(/\s+/g, ''))}
                  placeholder="vd: nguoichoi_02"
                  required
                />
              </div>
              <div className="field">
                <label>TÊN HIỂN THỊ</label>
                <input
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  placeholder="vd: Nguyễn Văn A"
                />
              </div>
              <div className="field">
                <label>MẬT KHẨU</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mặc định 123456"
                />
              </div>
              <div className="field">
                <label>VAI TRÒ</label>
                <select value={newRole} onChange={(e) => setNewRole(e.target.value)}>
                  <option value="USER">USER</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </div>
              <div className="field">
                <label>ĐIỂM ẢO BAN ĐẦU</label>
                <input
                  type="number"
                  min="0"
                  value={newBalance}
                  onChange={(e) => setNewBalance(e.target.value)}
                />
              </div>
              <button type="submit" className="admin-btn gold">
                + Tạo tài khoản
              </button>
            </form>
          </div>

          <div className="panel-card">
            <div className="form-row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ margin: 0 }}>Danh sách tài khoản ({players.length})</h2>
              <div className="field">
                <input
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Tìm theo username hoặc tên..."
                />
              </div>
            </div>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Tài khoản</th>
                    <th>Tên hiển thị</th>
                    <th>Điểm ảo</th>
                    <th>Tổng cược / Thắng</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {players.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <b>{p.username}</b>
                      </td>
                      <td>{p.displayName}</td>
                      <td>◈ {money(p.balance)}</td>
                      <td>
                        {money(p.totalBets)} / {money(p.totalWins)}
                      </td>
                      <td>
                        <span className={`badge ${p.status === 'ACTIVE' ? 'active' : 'locked'}`}>
                          {p.status === 'ACTIVE' ? 'HOẠT ĐỘNG' : 'ĐÃ KHÓA'}
                        </span>
                      </td>
                      <td>
                        <button
                          className={`mini-btn ${p.status === 'ACTIVE' ? 'danger' : 'gold'}`}
                          onClick={() => togglePlayerStatus(p)}
                        >
                          {p.status === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* 3. QUẢN LÝ ĐIỂM ẢO */}
      {tab === 'points' && (
        <>
          <div className="panel-card">
            <h2>Cấp / Trừ điểm ảo cho người chơi</h2>
            <div className="form-row">
              <div className="field">
                <label>CHỌN NGƯỜI CHƠI</label>
                <select
                  value={selectedPlayerId}
                  onChange={(e) => setSelectedPlayerId(e.target.value)}
                >
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.username} ({p.displayName}) — ◈ {money(p.balance)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>SỐ ĐIỂM</label>
                <input
                  type="number"
                  min="1"
                  value={pointAmount}
                  onChange={(e) => setPointAmount(Number(e.target.value) || 0)}
                />
              </div>
              <div className="field">
                <label>LÝ DO (TÙY CHỌN)</label>
                <input
                  value={pointReason}
                  onChange={(e) => setPointReason(e.target.value)}
                  placeholder="vd: Thưởng sự kiện"
                />
              </div>
              <button
                className="admin-btn success"
                disabled={!selectedPlayerId}
                onClick={() =>
                  adjustPlayerPoints(
                    selectedPlayerId,
                    'ADJUST_BALANCE',
                    Math.abs(pointAmount),
                    pointReason
                  )
                }
              >
                + Cộng điểm
              </button>
              <button
                className="admin-btn danger"
                disabled={!selectedPlayerId}
                onClick={() =>
                  adjustPlayerPoints(
                    selectedPlayerId,
                    'ADJUST_BALANCE',
                    -Math.abs(pointAmount),
                    pointReason
                  )
                }
              >
                − Trừ điểm
              </button>
              <button
                className="admin-btn"
                disabled={!selectedPlayerId}
                onClick={() =>
                  adjustPlayerPoints(
                    selectedPlayerId,
                    'SET_BALANCE',
                    Math.max(0, pointAmount),
                    pointReason
                  )
                }
              >
                Đặt bằng mức này
              </button>
            </div>
          </div>

          <div className="panel-card">
            <h2>Thao tác nhanh theo tài khoản</h2>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Tài khoản</th>
                    <th>Số dư hiện tại</th>
                    <th>Điều chỉnh nhanh</th>
                  </tr>
                </thead>
                <tbody>
                  {players.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <b>{p.username}</b> ({p.displayName})
                      </td>
                      <td>◈ {money(p.balance)}</td>
                      <td>
                        <div className="inline-actions">
                          <button
                            className="mini-btn gold"
                            onClick={() => adjustPlayerPoints(p.id, 'ADJUST_BALANCE', 1000, 'Cấp nhanh')}
                          >
                            +1.000
                          </button>
                          <button
                            className="mini-btn gold"
                            onClick={() => adjustPlayerPoints(p.id, 'ADJUST_BALANCE', 10000, 'Cấp nhanh')}
                          >
                            +10.000
                          </button>
                          <button
                            className="mini-btn danger"
                            onClick={() => adjustPlayerPoints(p.id, 'ADJUST_BALANCE', -1000, 'Thu hồi nhanh')}
                          >
                            −1.000
                          </button>
                          <button
                            className="mini-btn"
                            onClick={() => adjustPlayerPoints(p.id, 'SET_BALANCE', 10000, 'Reset mặc định')}
                          >
                            Reset 10.000
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* 4. QUẢN LÝ PHIÊN & CAN THIỆP KẾT QUẢ */}
      {tab === 'rounds' && (
        <>
          <div className="panel-card">
            <h2>Can thiệp kết quả phiên Tài Xỉu</h2>
            <div className="intervention-grid">
              {[
                {
                  id: 'RANDOM',
                  title: 'Ngẫu nhiên (Mặc định)',
                  desc: 'Sinh 3 viên xúc xắc ngẫu nhiên bằng crypto.randomInt',
                },
                {
                  id: 'FORCE_TAI',
                  title: 'Ép ra TÀI (11 – 17)',
                  desc: 'Phiên kế tiếp chắc chắn có tổng điểm từ 11 trở lên',
                },
                {
                  id: 'FORCE_XIU',
                  title: 'Ép ra XỈU (4 – 10)',
                  desc: 'Phiên kế tiếp chắc chắn có tổng điểm từ 10 trở xuống',
                },
                {
                  id: 'FORCE_DICE',
                  title: 'Ép 3 mặt xúc xắc cụ thể',
                  desc: 'Chỉ định chính xác từng viên xúc xắc (1–6)',
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`mode-option ${config.nextOutcomeType === opt.id ? 'selected' : ''}`}
                  onClick={() => saveConfig({ nextOutcomeType: opt.id })}
                >
                  <strong>{opt.title}</strong>
                  <small>{opt.desc}</small>
                </button>
              ))}
            </div>

            {config.nextOutcomeType === 'FORCE_DICE' && (
              <div className="form-row">
                {[0, 1, 2].map((idx) => (
                  <div className="field" key={idx}>
                    <label>XÚC XẮC {idx + 1}</label>
                    <select
                      value={config.forcedDice?.[idx] || 1}
                      onChange={(e) => {
                        const next = [...(config.forcedDice || [6, 6, 5])];
                        next[idx] = Number(e.target.value);
                        saveConfig({ nextOutcomeType: 'FORCE_DICE', forcedDice: next });
                      }}
                    >
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          Mặt {n}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            )}

            <div className="form-row" style={{ marginBottom: 0 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={!!config.applyOnce}
                  onChange={(e) => saveConfig({ applyOnce: e.target.checked })}
                />
                Chỉ áp dụng cho <b>1 phiên tiếp theo</b> (sau đó tự quay về Ngẫu nhiên)
              </label>
            </div>
          </div>

          <div className="panel-card">
            <h2>Can thiệp kết quả phiên Baccarat</h2>
            <div className="intervention-grid">
              {[
                {
                  id: 'RANDOM',
                  title: 'Ngẫu nhiên (Mặc định)',
                  desc: 'Chia bài ngẫu nhiên từ bộ 52 lá chuẩn Baccarat',
                },
                {
                  id: 'FORCE_PLAYER',
                  title: 'Ép PLAYER thắng',
                  desc: 'Ván Baccarat kế tiếp chắc chắn cửa Player thắng',
                },
                {
                  id: 'FORCE_BANKER',
                  title: 'Ép BANKER thắng',
                  desc: 'Ván Baccarat kế tiếp chắc chắn cửa Banker thắng',
                },
                {
                  id: 'FORCE_TIE',
                  title: 'Ép TIE (Hòa)',
                  desc: 'Ván Baccarat kế tiếp chắc chắn 2 bên bằng điểm (Hòa)',
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`mode-option ${
                    (config.baccaratOutcomeType || 'RANDOM') === opt.id ? 'selected' : ''
                  }`}
                  onClick={() => saveConfig({ baccaratOutcomeType: opt.id })}
                >
                  <strong>{opt.title}</strong>
                  <small>{opt.desc}</small>
                </button>
              ))}
            </div>

            <div className="form-row" style={{ marginBottom: 0 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={config.baccaratApplyOnce !== false}
                  onChange={(e) => saveConfig({ baccaratApplyOnce: e.target.checked })}
                />
                Chỉ áp dụng cho <b>1 ván Baccarat tiếp theo</b> (sau đó tự quay về Ngẫu nhiên)
              </label>
            </div>
          </div>

          <div className="panel-card">
            <h2>Các ván Baccarat gần nhất ({baccaratRounds.length})</h2>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Mã ván</th>
                    <th>Người chơi</th>
                    <th>Điểm P / B</th>
                    <th>Kết quả</th>
                    <th>Chế độ</th>
                    <th>Cược / Trả</th>
                    <th>Thời gian</th>
                    <th>Xóa</th>
                  </tr>
                </thead>
                <tbody>
                  {baccaratRounds.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ color: 'var(--muted)' }}>
                        Chưa có ván Baccarat nào.
                      </td>
                    </tr>
                  ) : (
                    baccaratRounds.map((r) => (
                      <tr key={r.id}>
                        <td>#{r.id.slice(-6).toUpperCase()}</td>
                        <td>{r.playerUsername || '—'}</td>
                        <td>
                          P: {r.playerScore} · B: {r.bankerScore}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              r.result === 'BANKER'
                                ? 'tai'
                                : r.result === 'PLAYER'
                                  ? 'xiu'
                                  : 'active'
                            }`}
                          >
                            {r.result}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${(r.mode || 'RANDOM').toLowerCase()}`}>
                            {r.mode || 'RANDOM'}
                          </span>
                        </td>
                        <td>
                          {r.betAmount > 0
                            ? `${r.betSide} ${money(r.betAmount)} → ${money(r.payout)}`
                            : 'Chỉ xem'}
                        </td>
                        <td>{fmtTime(r.createdAt)}</td>
                        <td>
                          <button
                            className="mini-btn danger"
                            onClick={() => deleteBaccaratRound(r.id)}
                          >
                            Xóa
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel-card">
            <h2>Quản lý các phiên gần nhất</h2>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Mã phiên</th>
                    <th>Người chơi</th>
                    <th>Xúc xắc</th>
                    <th>Tổng / Kết quả</th>
                    <th>Chế độ</th>
                    <th>Thời gian</th>
                    <th>Xóa</th>
                  </tr>
                </thead>
                <tbody>
                  {rounds.slice(0, 20).map((r) => (
                    <tr key={r.id}>
                      <td>#{r.id.slice(-6).toUpperCase()}</td>
                      <td>{r.playerUsername || '—'}</td>
                      <td>
                        <span className="dice-inline">
                          {r.dice.map((d, i) => (
                            <span
                              key={i}
                              className={`dice-chip ${d === 1 || d === 4 ? 'red' : ''}`}
                            >
                              {d}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td>
                        {r.total} ·{' '}
                        <span className={`badge ${r.result === 'TAI' ? 'tai' : 'xiu'}`}>
                          {r.result}
                        </span>
                      </td>
                      <td>
                        <span className={`badge ${r.mode.toLowerCase()}`}>{r.mode}</span>
                      </td>
                      <td>{fmtTime(r.createdAt)}</td>
                      <td>
                        <button className="mini-btn danger" onClick={() => deleteRound(r.id)}>
                          Xóa
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* 5. LỊCH SỬ KẾT QUẢ XÚC XẮC */}
      {tab === 'history' && (
        <div className="panel-card">
          <div className="form-row" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ margin: 0 }}>Lịch sử kết quả xúc xắc ({rounds.length})</h2>
            <div className="inline-actions">
              <select
                value={roundFilterMode}
                onChange={(e) => setRoundFilterMode(e.target.value)}
                style={{
                  background: '#100e10',
                  border: '1px solid #ffffff26',
                  color: '#fff',
                  padding: '8px 10px',
                  borderRadius: 8,
                }}
              >
                <option value="ALL">Tất cả chế độ</option>
                <option value="RANDOM">RANDOM</option>
                <option value="INTERVENED">INTERVENED</option>
                <option value="TEST">TEST</option>
              </select>
              <select
                value={roundFilterResult}
                onChange={(e) => setRoundFilterResult(e.target.value)}
                style={{
                  background: '#100e10',
                  border: '1px solid #ffffff26',
                  color: '#fff',
                  padding: '8px 10px',
                  borderRadius: 8,
                }}
              >
                <option value="ALL">Tất cả kết quả</option>
                <option value="TAI">TÀI</option>
                <option value="XIU">XỈU</option>
              </select>
            </div>
          </div>
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Mã phiên</th>
                  <th>Xúc xắc</th>
                  <th>Tổng</th>
                  <th>Kết quả</th>
                  <th>Chế độ</th>
                  <th>Người chơi / Cược</th>
                  <th>Trả thưởng</th>
                  <th>Thời gian</th>
                </tr>
              </thead>
              <tbody>
                {rounds.map((r) => (
                  <tr key={r.id}>
                    <td>#{r.id.slice(-6).toUpperCase()}</td>
                    <td>
                      <span className="dice-inline">
                        {r.dice.map((d, i) => (
                          <span
                            key={i}
                            className={`dice-chip ${d === 1 || d === 4 ? 'red' : ''}`}
                          >
                            {d}
                          </span>
                        ))}
                      </span>
                    </td>
                    <td>{r.total}</td>
                    <td>
                      <span className={`badge ${r.result === 'TAI' ? 'tai' : 'xiu'}`}>
                        {r.result}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${r.mode.toLowerCase()}`}>{r.mode}</span>
                    </td>
                    <td>
                      {r.playerUsername || '—'}{' '}
                      {r.betAmount > 0 ? `(${r.betSide} · ${money(r.betAmount)})` : ''}
                    </td>
                    <td>{r.payout > 0 ? `◈ ${money(r.payout)}` : '0'}</td>
                    <td>{fmtTime(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. CHẾ ĐỘ KIỂM THỬ KẾT QUẢ */}
      {tab === 'test' && (
        <div className="two-col">
          <div className="panel-card">
            <h2>Chế độ kiểm thử toàn cục</h2>
            <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 0 }}>
              Khi bật, mọi lượt lắc trên bàn chơi (nếu không có can thiệp ưu tiên) sẽ trả về bộ xúc
              xắc kiểm thử cố định bên dưới.
            </p>
            <div className="form-row">
              {[0, 1, 2].map((idx) => (
                <div className="field" key={idx}>
                  <label>VIÊN {idx + 1}</label>
                  <select
                    value={config.testDice?.[idx] || 1}
                    onChange={(e) => {
                      const next = [...(config.testDice || [1, 4, 6])];
                      next[idx] = Number(e.target.value);
                      saveConfig({ testDice: next });
                    }}
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        Mặt {n}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <div className="inline-actions">
              <button
                className={`admin-btn ${config.testMode ? 'danger' : 'gold'}`}
                onClick={() =>
                  saveConfig({ testMode: !config.testMode, testDice: config.testDice })
                }
              >
                {config.testMode ? 'Tắt chế độ kiểm thử' : 'Bật chế độ kiểm thử'}
              </button>
              <button className="admin-btn danger" onClick={clearTestRounds}>
                Xóa toàn bộ phiên TEST
              </button>
            </div>
          </div>

          <div className="panel-card">
            <h2>Chạy kiểm thử nhanh tại Admin</h2>
            <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 0 }}>
              Tạo ngay 1 phiên với 3 mặt xúc xắc tự chọn (chế độ TEST) để kiểm tra logic tính điểm.
            </p>
            <div className="form-row">
              {[0, 1, 2].map((idx) => (
                <div className="field" key={idx}>
                  <label>XÚC XẮC {idx + 1}</label>
                  <select
                    value={testRollDice[idx]}
                    onChange={(e) => {
                      const next = [...testRollDice];
                      next[idx] = Number(e.target.value);
                      setTestRollDice(next);
                    }}
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        Mặt {n}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
              <button className="admin-btn gold" onClick={runTestRoll}>
                ▶ Chạy phiên TEST
              </button>
            </div>
            {lastTestRound && (
              <div style={{ marginTop: 10, fontSize: 13 }}>
                Kết quả vừa chạy:{' '}
                <span className="dice-inline">
                  {lastTestRound.dice.map((d, i) => (
                    <span key={i} className={`dice-chip ${d === 1 || d === 4 ? 'red' : ''}`}>
                      {d}
                    </span>
                  ))}
                </span>{' '}
                → Tổng <b>{lastTestRound.total}</b> (
                <span className={`badge ${lastTestRound.result === 'TAI' ? 'tai' : 'xiu'}`}>
                  {lastTestRound.result}
                </span>
                )
              </div>
            )}
          </div>
        </div>
      )}

      {/* 7. NHẬT KÝ THAO TÁC ADMIN */}
      {tab === 'logs' && (
        <div className="panel-card">
          <h2>Nhật ký thao tác Admin ({logs.length})</h2>
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Hành động</th>
                  <th>Đối tượng</th>
                  <th>Chi tiết</th>
                  <th>Người thực hiện</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td>{fmtTime(l.createdAt)}</td>
                    <td>
                      <span className="badge intervened">{l.action}</span>
                    </td>
                    <td>{l.target}</td>
                    <td style={{ whiteSpace: 'normal' }}>{l.details}</td>
                    <td>{l.adminName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 8. DOANH THU */}
      {tab === 'revenue' && (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <span>DOANH THU NẠP SEPAY (TỔNG)</span>
              <strong>{money(revenueData?.summary?.totalTopupVND)} đ</strong>
              <small>{money(revenueData?.summary?.totalTopupCount)} giao dịch thành công</small>
            </div>
            <div className="kpi-card">
              <span>DOANH THU NẠP HÔM NAY</span>
              <strong>{money(revenueData?.summary?.todayTopupVND)} đ</strong>
              <small>{money(revenueData?.summary?.todayTopupCount)} giao dịch hôm nay</small>
            </div>
            <div className="kpi-card">
              <span>LỢI NHUẬN NHÀ CÁI (TỔNG)</span>
              <strong
                style={{
                  color:
                    (revenueData?.summary?.houseProfit || 0) >= 0 ? '#85d6a2' : '#ff8c89',
                }}
              >
                {(revenueData?.summary?.houseProfit || 0) >= 0 ? '+' : ''}
                {money(revenueData?.summary?.houseProfit)} điểm
              </strong>
              <small>
                Cược: {money(revenueData?.summary?.totalBetVolume)} · Trả:{' '}
                {money(revenueData?.summary?.totalPayoutVolume)}
              </small>
            </div>
            <div className="kpi-card">
              <span>LỢI NHUẬN HÔM NAY</span>
              <strong
                style={{
                  color:
                    (revenueData?.summary?.todayHouseProfit || 0) >= 0 ? '#85d6a2' : '#ff8c89',
                }}
              >
                {(revenueData?.summary?.todayHouseProfit || 0) >= 0 ? '+' : ''}
                {money(revenueData?.summary?.todayHouseProfit)} điểm
              </strong>
              <small>
                Cược: {money(revenueData?.summary?.todayBetVolume)} · Trả:{' '}
                {money(revenueData?.summary?.todayPayoutVolume)}
              </small>
            </div>
          </div>

          <div className="panel-card">
            <div className="form-row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ margin: 0 }}>Thống kê doanh thu theo ngày</h2>
              <div className="inline-actions">
                {[7, 14, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`mini-btn ${revenueDays === d ? 'gold' : ''}`}
                    onClick={() => setRevenueDays(d)}
                  >
                    {d} ngày
                  </button>
                ))}
              </div>
            </div>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Tiền nạp SePay</th>
                    <th>Số đơn nạp</th>
                    <th>Tổng cược</th>
                    <th>Trả thưởng</th>
                    <th>Lợi nhuận nhà cái</th>
                  </tr>
                </thead>
                <tbody>
                  {(revenueData?.dailySeries || [])
                    .slice()
                    .reverse()
                    .map((row) => (
                      <tr key={row.date}>
                        <td>
                          <b>{row.date}</b>
                        </td>
                        <td style={{ color: 'var(--gold2)' }}>{money(row.topupAmount)} đ</td>
                        <td>{money(row.topupCount)}</td>
                        <td>{money(row.betVolume)}</td>
                        <td>{money(row.payoutVolume)}</td>
                        <td
                          style={{
                            color: row.houseProfit >= 0 ? '#85d6a2' : '#ff8c89',
                            fontWeight: 700,
                          }}
                        >
                          {row.houseProfit >= 0 ? '+' : ''}
                          {money(row.houseProfit)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel-card">
            <h2>Giao dịch nạp SePay gần đây ({revenueData?.recentTopups?.length || 0})</h2>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Tài khoản</th>
                    <th>Số tiền (VNĐ)</th>
                    <th>Điểm cộng</th>
                    <th>Ngân hàng / Mã GD</th>
                    <th>Nội dung CK</th>
                  </tr>
                </thead>
                <tbody>
                  {(revenueData?.recentTopups || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ color: 'var(--muted)' }}>
                        Chưa có giao dịch nạp SePay nào.
                      </td>
                    </tr>
                  ) : (
                    revenueData.recentTopups.map((tx) => (
                      <tr key={tx.id}>
                        <td>{fmtTime(tx.createdAt)}</td>
                        <td>
                          <b>{tx.username}</b>
                        </td>
                        <td style={{ color: 'var(--gold2)' }}>{money(tx.amount)} đ</td>
                        <td style={{ color: '#85d6a2' }}>+{money(tx.pointsAdded)} điểm</td>
                        <td>
                          {tx.gateway || 'Bank'} · {tx.referenceCode || tx.sepayId}
                        </td>
                        <td style={{ whiteSpace: 'normal' }}>{tx.content}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
