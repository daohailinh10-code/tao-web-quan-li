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
  const [transfer, setTransfer] = useState({ product_id: '', target_id: '', quantity: '1' });
  const load = async () => {
    const next = await api('/api/state');
    setData({ locations: next.locations || [], stock: next.stock || [], products: next.products || [] });
    if (selectedId && !(next.locations || []).some(item => Number(item.id) === Number(selectedId))) setSelectedId(null);
  };
  useEffect(() => { load().catch(e => setError(e.message)); }, []);
  const active = data.locations.filter(item => item.active);
  const canTransferInventory = user.role === 'owner' || (user.role === 'employee' && Array.isArray(user.permissions) && user.permissions.includes('inventory'));
  const zones = [...new Set(active.map(item => item.zone || 'Khu A'))];
  const selected = active.find(item => Number(item.id) === Number(selectedId)) || null;
  const shelfRows = useMemo(() => selected ? data.stock.filter(row => Number(row.location_id) === Number(selected.id) && Number(row.quantity) > 0).map(row => ({ ...row, product: data.products.find(p => Number(p.id) === Number(row.product_id)) })).filter(row => row.product) : [], [selected, data.stock, data.products]);
  const totalBooks = shelfRows.reduce((sum, row) => sum + Number(row.quantity), 0);
  const arrangedRows = [...shelfRows].sort((a, b) => String(a.product.category || '').localeCompare(String(b.product.category || ''), 'vi') || String(a.product.name || '').localeCompare(String(b.product.name || ''), 'vi'));
  const cells = Array.from({ length: 50 }, (_, index) => arrangedRows[index] || null);
  const save = async event => {
    event.preventDefault(); setError(''); setNotice('');
    if (user.demo) return setError('Bản dùng thử không thể thay đổi sơ đồ kho.');
    if (!form.name.trim()) return setError('Nhập tên kệ sách.');
    const used = active.filter(x => x.zone === form.zone.trim() && x.aisle === form.aisle.trim()).map(x => (Number(x.map_row || 1) - 1) * 5 + Number(x.map_col || 1));
    const nextCell = Array.from({ length: 50 }, (_, i) => i + 1).find(i => !used.includes(i));
    if (!nextCell) return setError('Dãy này đã đủ 50 kệ trên sơ đồ. Hãy tạo dãy mới.');
    setBusy(true);
    try {
      await api('/api/action/location.save', { name: form.name.trim(), zone: form.zone.trim(), aisle: form.aisle.trim(), map_row: Math.ceil(nextCell / 5), map_col: ((nextCell - 1) % 5) + 1 });
      setForm(current => ({ ...current, name: '' }));
      setNotice('Đã thêm kệ vào sơ đồ.'); await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const submitTransfer = async event => {
    event.preventDefault(); setError(''); setNotice('');
    if (user.demo) return setError('Bản dùng thử không thể chuyển sách giữa các kệ.');
    const productId = Number(transfer.product_id || shelfRows[0]?.product_id);
    const targetId = Number(transfer.target_id);
    const quantity = Number(transfer.quantity);
    const sourceRow = shelfRows.find(row => Number(row.product_id) === productId);
    if (!sourceRow) return setError('Chọn đầu sách đang có trên kệ.');
    if (!targetId || targetId === Number(selected.id)) return setError('Chọn một kệ đích khác kệ hiện tại.');
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > Number(sourceRow.quantity)) return setError(`Số lượng chuyển phải từ 1 đến ${sourceRow.quantity} cuốn.`);
    setBusy(true);
    try {
      const draft = await api('/api/action/voucher.save', {
        type: 'transfer',
        reason: `Chuyển ${quantity} cuốn ${sourceRow.product.name} từ ${selected.name} sang ${data.locations.find(item => Number(item.id) === targetId)?.name || 'kệ đích'}`,
        lines: [{ product_id: productId, location_id: Number(selected.id), target_id: targetId, quantity }]
      });
      const result = await api('/api/action/voucher.confirm', { id: draft.id });
      setSelectedId(targetId);
      setNotice(result.message || 'Đã chuyển sách sang kệ mới. Đang hiển thị kệ nhận.');
      setTransfer({ product_id: '', target_id: '', quantity: '1' });
      await load();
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
      <div className="shelf-heading"><div><span className="eyebrow">QUẢN LÝ KHO / SƠ ĐỒ</span><h2>Sơ đồ vị trí kệ sách</h2><p>Mỗi kệ có 10 hàng × 5 ô. Sách tự xếp theo thể loại, sau đó theo tên đầu sách.</p></div><div className="shelf-count"><strong>{active.length}</strong><span>kệ đang hoạt động</span></div></div>
      {error && <div className="form-error" role="alert">{error}</div>}{notice && <div className="form-success" role="status">{notice}</div>}
      {!active.length ? <div className="shelf-empty">Chưa có kệ nào. Quản lý có thể tạo kệ đầu tiên ở biểu mẫu bên dưới.</div> : zones.map(zone => {
        const items = active.filter(item => (item.zone || 'Khu A') === zone);
        const aisles = [...new Set(items.map(item => String(item.aisle || 'Dãy 1').trim() || 'Dãy 1'))];
        return <div className="shelf-zone" key={zone}><h3>{zone}</h3>{aisles.map(aisle => {
          const aisleItems = items.filter(item => (String(item.aisle || 'Dãy 1').trim() || 'Dãy 1') === aisle);
          const occupied = new Set();
          const positions = new Map();
          [...aisleItems].sort((a,b) => Number(a.map_row || 1) - Number(b.map_row || 1) || Number(a.map_col || 1) - Number(b.map_col || 1) || Number(a.id) - Number(b.id)).forEach(item => {
            let row = Number(item.map_row), col = Number(item.map_col);
            let cell = (row - 1) * 5 + col;
            if (!Number.isInteger(row) || row < 1 || row > 10 || !Number.isInteger(col) || col < 1 || col > 5 || occupied.has(cell)) {
              cell = Array.from({ length: 50 }, (_, index) => index + 1).find(value => !occupied.has(value));
            }
            if (cell) {
              occupied.add(cell);
              positions.set(Number(item.id), { row: Math.ceil(cell / 5), col: ((cell - 1) % 5) + 1 });
            }
          });
          return <div className="shelf-aisle" key={aisle}><div className="shelf-aisle-title">{aisle}</div><div className="shelf-map-grid">{aisleItems.map(item => {
            const count = data.stock.filter(row => Number(row.location_id) === Number(item.id) && Number(row.quantity) > 0).reduce((sum, row) => sum + Number(row.quantity), 0);
            const position = positions.get(Number(item.id)) || { row: 1, col: 1 };
            return <button type="button" key={item.id} className={`shelf-tile ${Number(selectedId) === Number(item.id) ? 'selected' : ''}`} style={{ gridRow: position.row, gridColumn: position.col }} onClick={() => setSelectedId(item.id)}><span className="shelf-tile-icon">▤</span><strong>{item.name}</strong><small>{count} cuốn</small></button>;
          })}</div></div>;
        })}</div>;
      })}
    </section>
    {selected && <section className="shelf-detail"><div className="shelf-detail-heading"><div><span className="eyebrow">CHI TIẾT VỊ TRÍ</span><h2>{selected.name}</h2><p>{selected.zone} · {selected.aisle} · Hàng {selected.map_row || 1} · Ô {selected.map_col || 1}</p></div><div className="shelf-detail-total"><strong>{totalBooks}</strong><span>cuốn trên kệ</span></div></div><div className="shelf-cell-board" aria-label="Sơ đồ 10 hàng 5 ô của kệ">{cells.map((row, index) => <div className={'shelf-cell ' + (row ? 'occupied' : 'empty')} key={index} title={row ? row.product.name + ' · ' + row.quantity + ' cuốn' : 'Ô trống'}><small>H{Math.floor(index / 5) + 1} · Ô{index % 5 + 1}</small>{row ? <><strong>{row.product.name}</strong><span>{row.product.category || 'Chưa phân loại'}</span><b>{row.quantity} cuốn</b></> : <em>Trống</em>}</div>)}</div>{canTransferInventory ? <form className="shelf-transfer" onSubmit={submitTransfer}>
      <div className="shelf-transfer-heading"><div><h3>Chuyển sách sang kệ khác</h3><p>Chọn sách, số lượng và kệ nhận. Tồn kho tổng được giữ nguyên.</p></div></div>
      {shelfRows.length ? <div className="shelf-transfer-fields">
        <label>Đầu sách<select required value={transfer.product_id || String(shelfRows[0].product_id)} onChange={e => setTransfer(current => ({ ...current, product_id: e.target.value }))}>{shelfRows.map(row => <option key={row.product_id} value={row.product_id}>{row.product.name} · Còn {row.quantity} cuốn</option>)}</select></label>
        <label>Kệ nhận<select required value={transfer.target_id} onChange={e => setTransfer(current => ({ ...current, target_id: e.target.value }))}><option value="">Chọn kệ đích</option>{active.filter(item => Number(item.id) !== Number(selected.id)).map(item => <option key={item.id} value={item.id}>{item.name} · {item.zone} · {item.aisle}</option>)}</select></label>
        <label>Số lượng chuyển<input required type="number" min="1" max={shelfRows.find(row => String(row.product_id) === String(transfer.product_id || shelfRows[0].product_id))?.quantity || 1} step="1" value={transfer.quantity} onChange={e => setTransfer(current => ({ ...current, quantity: e.target.value }))} /></label>
        <button className="primary" type="submit" disabled={busy || user.demo || active.length < 2}>{busy ? 'Đang chuyển…' : 'Xác nhận chuyển sách'}</button>
      </div> : <p className="shelf-transfer-empty">Kệ này chưa có sách để chuyển.</p>}
    </form> : user.role === 'employee' ? <p className="shelf-transfer-empty">Bạn đang xem sơ đồ ở chế độ chỉ đọc. Cần quyền Kho (inventory) để chuyển sách giữa các kệ.</p> : null}{arrangedRows.length > 50 && <p className="shelf-overflow">Kệ có {arrangedRows.length} đầu sách; 50 đầu sách đầu tiên được hiển thị theo thứ tự thể loại và tên. Cần thêm kệ để xếp các đầu sách còn lại.</p>}{user.role === 'owner' && <button type="button" className="shelf-disable" disabled={user.demo || totalBooks > 0} title={totalBooks > 0 ? 'Chuyển hết sách khỏi kệ trước khi ngừng sử dụng' : 'Ngừng sử dụng kệ'} onClick={() => toggleShelf(selected)}>{totalBooks > 0 ? 'Kệ đang có sách' : 'Ngừng sử dụng kệ'}</button>}</section>}
    {user.role === 'owner' && <section className="shelf-create"><div><h2>Thêm kệ mới</h2><p>Có thể tạo không giới hạn số kệ, chia theo khu vực và dãy.</p></div><form onSubmit={save}><label>Tên kệ<input required maxLength="120" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Ví dụ: Kệ A7" /></label><label>Khu vực<input required maxLength="80" value={form.zone} onChange={e => setForm({ ...form, zone: e.target.value })} /></label><label>Dãy<input required maxLength="80" value={form.aisle} onChange={e => setForm({ ...form, aisle: e.target.value })} /></label><button className="primary" disabled={busy || user.demo}>{busy ? 'Đang lưu…' : 'Thêm kệ vào sơ đồ'}</button></form></section>}
  </div>;
}
