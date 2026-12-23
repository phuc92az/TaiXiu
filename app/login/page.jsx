'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState('LOGIN'); // 'LOGIN' | 'REGISTER'
  const [username, setUsername] = useState('khach_01');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('123456');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);

    try {
      const endpoint = mode === 'REGISTER' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'REGISTER'
          ? { username, displayName: displayName || username, password }
          : { username, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setError(data.message || 'Đăng nhập thất bại.');
        return;
      }

      if (data.user?.role === 'ADMIN') {
        router.push('/admin');
      } else {
        router.push('/');
      }
      router.refresh();
    } catch {
      setError('Không thể kết nối tới máy chủ.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell" style={{ paddingTop: 48, paddingBottom: 48 }}>
      <section className="game-card" style={{ maxWidth: 460 }}>
        <div className="game-head" style={{ marginBottom: 16 }}>
          <span>GOLDEN LUCK · NGƯỜI CHƠI</span>
          <Link href="/" style={{ color: 'var(--gold)', textDecoration: 'none' }}>
            ← Bàn chơi
          </Link>
        </div>

        <h1 style={{ fontSize: 28, textAlign: 'center', margin: '6px 0 18px', letterSpacing: 2 }}>
          {mode === 'LOGIN' ? 'ĐĂNG NHẬP' : 'ĐĂNG KÝ'}
        </h1>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <button
            type="button"
            className="roll-button"
            style={{
              marginTop: 0,
              padding: 10,
              fontSize: 12,
              opacity: mode === 'LOGIN' ? 1 : 0.45,
            }}
            onClick={() => {
              setMode('LOGIN');
              setUsername('khach_01');
              setPassword('123456');
              setError('');
            }}
          >
            ĐĂNG NHẬP
          </button>
          <button
            type="button"
            className="roll-button"
            style={{
              marginTop: 0,
              padding: 10,
              fontSize: 12,
              opacity: mode === 'REGISTER' ? 1 : 0.45,
            }}
            onClick={() => {
              setMode('REGISTER');
              setUsername('');
              setPassword('');
              setError('');
            }}
          >
            ĐĂNG KÝ MỚI
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
          <label style={{ display: 'grid', gap: 6, fontSize: 11, color: 'var(--muted)' }}>
            TÊN TÀI KHOẢN
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
              required
              style={{
                background: '#100e10',
                border: '1px solid #ffffff26',
                color: '#fff',
                padding: '11px 12px',
                borderRadius: 10,
                font: "500 14px 'Be Vietnam Pro', sans-serif",
              }}
            />
          </label>

          {mode === 'REGISTER' && (
            <label style={{ display: 'grid', gap: 6, fontSize: 11, color: 'var(--muted)' }}>
              TÊN HIỂN THỊ
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="vd: Nguyễn Văn A"
                style={{
                  background: '#100e10',
                  border: '1px solid #ffffff26',
                  color: '#fff',
                  padding: '11px 12px',
                  borderRadius: 10,
                  font: "500 14px 'Be Vietnam Pro', sans-serif",
                }}
              />
            </label>
          )}

          <label style={{ display: 'grid', gap: 6, fontSize: 11, color: 'var(--muted)' }}>
            MẬT KHẨU
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              style={{
                background: '#100e10',
                border: '1px solid #ffffff26',
                color: '#fff',
                padding: '11px 12px',
                borderRadius: 10,
                font: "500 14px 'Be Vietnam Pro', sans-serif",
              }}
            />
          </label>

          {error && (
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
              {error}
            </div>
          )}

          <button type="submit" className="roll-button" disabled={busy} style={{ marginTop: 6 }}>
            {busy
              ? 'ĐANG XỬ LÝ...'
              : mode === 'REGISTER'
                ? '✦ ĐĂNG KÝ & VÀO CHƠI'
                : '✦ ĐĂNG NHẬP NGƯỜI CHƠI'}
          </button>
        </form>

        <p className="status" style={{ color: 'var(--muted)', marginTop: 16 }}>
          Tài khoản User mẫu: khach_01 / 123456
        </p>
      </section>
    </main>
  );
}
