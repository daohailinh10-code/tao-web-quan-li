import React, { useEffect, useMemo, useState } from 'react';
import { api } from './store_api.js';
import './shelf_workspace.css';

export default function ShelfWorkspace({ user }) {
  const [data, setData] = useState({ locations: [], stock: [], products: [] });
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState({ name: '', zone: 'Khu A', aisle: 'Dãy 1', map_row: '1', map_col: '1' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const next = await api('/api/state');
    setData({ locations: next.locations || [], stock: next.stock || [], products: next.products || [] });
    if (selectedId && !(next.locations || []).some(item => Number(item.id) === Number(selectedId))) setSelectedId(null);
  };
  useEffect(() => { load().catch(e => setError(e.message)); }, []);
  const active = data.locations.filter(item => item.active);
  const zones = [...new Set(active.map(item => item.zone || 'Khu A'))];
  const selected = active.find(item => Number(item.id) === Number(selectedId)) || null;
  const shelfRows = useMemo(() => selected ? data.stock.filter(row => Number(row.location_id) === Number(selected.id) && Number(row.quantity) > 0).map(row => ({ ...row, product: data.products.find(p => Number(p.id) === Number(row.product_id)) })).filter(row => row.product) : [], [selected, data.stock, data.products]);
  const totalBooks = shelfRows.reduce((sum, row) => sum + Number(row.quantity), 0);
  const save = async event => {
    event.preventDefault(); setError(''); setNotice('');
    if (user.demo) return setError('Bản dùng thử không thể thay đổi sơ đồ kho.');
    if (!form.name.trim()) return setError('Nhập tên kệ sách.');
    setBusy(true);
    try {
      await api('/api/action/location.save', { name: form.name.trim(), zone: form.zone.trim(), aisle: form.aisle.trim(), map_row: Number(form.map_row), map_col: Number(form.map_col) });
      setForm(current => ({ ...current, name: '', map_col: String(Math.max(0, ...active.filter(x => x.zone === current.zone && x.aisle === current.aisle).map(x => Number(x.map_col))) + 1) }));
      setNotice('Đã thêm kệ vào sơ đồ.'); await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const toggleShelf = async shelf => {
    if (user.demo) return;
    setError(''); setNotice('');
    try { await api('/api/action/location.save', { id: shelf.id, name: shelf.name, zone: shelf.zone, aisle: shelf.aisle, map_row: shelf.map_row, map_col: shelf.map_col, active: false }); setSelectedId(null); setNotice('Đã ngừng sử dụng kệ.'); await load(); }
    catch (e) { setError(e.message); }
  };
  return <div className="shelf-workspace">
    <section className="shelf-overview">
      <div className="shelf-heading"><div><span className="eyebrow">QUẢN LÝ KHO / SƠ ĐỒ</span><h2>Sơ đồ vị trí kệ sách</h2><p>Chọn một kệ để xem các đầu sách và số lượng đang lưu tại đó.</p></div><div className="shelf-count"><strong>{active.length}</strong><span>kệ đang hoạt động</span></div></div>
      {error && <div className="form-error" role="alert">{error}</div>}{notice && <div className="form-success" role="status">{notice}</div>}
      {!active.length ? <div className="shelf-empty">Chưa có kệ nào. Quản lý có thể tạo kệ đầu tiên ở biểu mẫu bên dưới.</div> : zones.map(zone => {
        const items = active.filter(item => (item.zone || 'Khu A') === zone);
        const aisles = [...new Set(items.map(item => item.aisle || 'Dãy 1'))];
        return <div className="shelf-zone" key={zone}><h3>{zone}</h3>{aisles.map(aisle => <div className="shelf-aisle" key={aisle}><div className="shelf-aisle-title">{aisle}</div><div className="shelf-map-grid">{items.filter(item => (item.aisle || 'Dãy 1') === aisle).map(item => {
          const count = data.stock.filter(row => Number(row.location_id) === Number(item.id)).reduce((sum, row) => sum + Number(row.quantity), 0);
          return <button type="button" key={item.id} className={`shelf-tile ${Number(selectedId) === Number(item.id) ? 'selected' : ''}`} style={{ gridRow: Math.max(1, Number(item.map_row) || 1), gridColumn: Math.max(1, Number(item.map_col) || 1) }} onClick={() => setSelectedId(item.id)}><span className="shelf-tile-icon">▤</span><strong>{item.name}</strong><small>{count} cuốn</small></button>;
        })}</div></div>)}</div>;
      })}
    </section>
    {selected && <section className="shelf-detail"><div className="shelf-detail-heading"><div><span className="eyebrow">CHI TIẾT VỊ TRÍ</span><h2>{selected.name}</h2><p>{selected.zone} · {selected.aisle} · Hàng {selected.map_row}, cột {selected.map_col}</p></div><div className="shelf-detail-total"><strong>{totalBooks}</strong><span>cuốn trên kệ</span></div></div><div className="shelf-book-list">{shelfRows.length ? shelfRows.map(row => <div className="shelf-book-row" key={row.product_id}><div><strong>{row.product.name}</strong><small>{row.product.sku} · {row.product.category || 'Chưa phân loại'}</small></div><b>{row.quantity} cuốn</b></div>) : <p>Kệ này hiện chưa có sách.</p>}</div>{user.role === 'owner' && <button type="button" className="shelf-disable" disabled={user.demo || totalBooks > 0} title={totalBooks > 0 ? 'Chuyển hết sách khỏi kệ trước khi ngừng sử dụng' : 'Ngừng sử dụng kệ'} onClick={() => toggleShelf(selected)}>{totalBooks > 0 ? 'Kệ đang có sách' : 'Ngừng sử dụng kệ'}</button>}</section>}
    {user.role === 'owner' && <section className="shelf-create"><div><h2>Thêm kệ mới</h2><p>Có thể tạo không giới hạn số kệ, chia theo khu vực và dãy.</p></div><form onSubmit={save}><label>Tên kệ<input required maxLength="120" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Ví dụ: Kệ A7" /></label><label>Khu vực<input required maxLength="80" value={form.zone} onChange={e => setForm({ ...form, zone: e.target.value })} /></label><label>Dãy<input required maxLength="80" value={form.aisle} onChange={e => setForm({ ...form, aisle: e.target.value })} /></label><label>Hàng<input required type="number" min="1" max="30" value={form.map_row} onChange={e => setForm({ ...form, map_row: e.target.value })} /></label><label>Cột<input required type="number" min="1" max="30" value={form.map_col} onChange={e => setForm({ ...form, map_col: e.target.value })} /></label><button className="primary" disabled={busy || user.demo}>{busy ? 'Đang lưu…' : 'Thêm kệ vào sơ đồ'}</button></form></section>}
  </div>;
}
