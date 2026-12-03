import React, { useEffect, useMemo, useState } from 'react';
import { api, moneyText } from './store_api.js';
import './receiving_workspace.css';
const emptyLine = (locationId = '') => ({ product_id: '', location_id: locationId, quantity: '1', cost: '0' });
const publisherOf = book => book.specs?.publisher || book.specs?.['Nhà xuất bản'] || book.specs?.nha_xuat_ban || '';
const dateTime = value => value ? new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—';
export default function ReceivingWorkspace({ demo = false }) {
  const [data, setData] = useState({ products: [], categories: [], suppliers: [], locations: [], vouchers: [] });
  const [supplierId, setSupplierId] = useState(''), [locationId, setLocationId] = useState('');
  const [publisherFilter, setPublisherFilter] = useState('all'), [categoryFilter, setCategoryFilter] = useState('all');
  const [invoiceCode, setInvoiceCode] = useState(''), [notes, setNotes] = useState('');
  const [lines, setLines] = useState([emptyLine()]), [query, setQuery] = useState('');
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false);
  const load = async () => {
    const next = await api('/api/state');
    setData({ products: next.products || [], categories: next.categories || [], suppliers: next.suppliers || [], locations: next.locations || [], vouchers: next.vouchers || [] });
    if (!locationId && next.locations?.length) setLocationId(String(next.locations.find(x => x.active)?.id || next.locations[0].id));
    if (!supplierId && next.suppliers?.length) setSupplierId(String(next.suppliers.find(x => x.active)?.id || next.suppliers[0].id));
  };
  useEffect(() => { load().catch(e => setError(e.message)); }, []);
  const products = data.products.filter(p => p.active !== false);
  const publishers = [...new Set(products.map(publisherOf).map(value => String(value).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
  const categories = [...new Map([...(data.categories || []).filter(c => c.active !== false).map(c => [String(c.id), { id: c.id, name: c.name }]), ...products.filter(p => p.category_id != null).map(p => [String(p.category_id), { id: p.category_id, name: p.category || `Thể loại #${p.category_id}` }])]).values()].sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'));
  const filteredProducts = products.filter(p => (publisherFilter === 'all' || publisherOf(p) === publisherFilter) && (categoryFilter === 'all' || String(p.category_id) === categoryFilter));
  const selectedLines = lines.map(line => ({ ...line, product: products.find(p => String(p.id) === String(line.product_id)) }));
  const totalQty = selectedLines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
  const totalCost = selectedLines.reduce((sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.cost) || 0), 0);
  const history = useMemo(() => data.vouchers.filter(v => v.type === 'in').filter(v => {
    const supplier = data.suppliers.find(s => s.id === v.supplier_id)?.name || '';
    return [v.id, supplier, v.reason, ...(v.lines || []).map(line => products.find(p => p.id === line.product_id)?.name || '')].join(' ').toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi'));
  }), [data.vouchers, data.suppliers, products, query]);
  const updateLine = (index, patch) => setLines(current => current.map((line, i) => i === index ? { ...line, ...patch } : line));
  const submit = async event => {
    event.preventDefault(); setError(''); setNotice('');
    if (demo) { setError('Bản dùng thử không thể ghi nhận nhập kho.'); return; }
    if (!supplierId || !locationId) { setError('Vui lòng chọn nhà cung cấp và kho nhận.'); return; }
    if (lines.some(line => !line.product_id || !(line.location_id || locationId) || !Number.isSafeInteger(Number(line.quantity)) || Number(line.quantity) < 1 || !Number.isSafeInteger(Number(line.cost)) || Number(line.cost) < 0)) { setError('Kiểm tra lại sản phẩm, số lượng và giá nhập của từng dòng.'); return; }
    if (new Set(lines.map(line => `${line.product_id}:${line.location_id || locationId}`)).size !== lines.length) { setError('Một sách không thể lặp ở cùng một kệ trong phiếu. Hãy gộp số lượng.'); return; }
    setBusy(true);
    try {
      const reason = [invoiceCode.trim() ? `Mã hóa đơn NCC: ${invoiceCode.trim()}` : '', notes.trim()].filter(Boolean).join(' | ');
      const draft = await api('/api/action/voucher.save', { type: 'in', supplier_id: Number(supplierId), reason, lines: lines.map(line => ({ product_id: Number(line.product_id), location_id: Number(line.location_id || locationId), quantity: Number(line.quantity), cost: Number(line.cost) })) });
      const result = await api('/api/action/voucher.confirm', { id: draft.id });
      setNotice(result.message || 'Đã xác nhận phiếu nhập và cập nhật tồn kho.');
      setLines([emptyLine(locationId)]); setInvoiceCode(''); setNotes(''); await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const supplierName = id => data.suppliers.find(s => s.id === id)?.name || 'Nhà cung cấp đã ngừng hoạt động';
  const lineSummary = voucher => (voucher.lines || []).map(line => `${products.find(p => p.id === line.product_id)?.name || `Sách #${line.product_id}`} × ${line.quantity} · ${moneyText(line.cost)} / cuốn`).join(', ');
  const voucherTotal = voucher => (voucher.lines || []).reduce((sum, line) => sum + Number(line.quantity || 0) * Number(line.cost || 0), 0);
  return <div className="receiving-workspace">
    <section className="receiving-panel">
      <div className="receiving-panel-heading"><div><span className="eyebrow">KHO HÀNG / NHẬP KHO</span><h2>Lập phiếu nhập hàng</h2><p>Thời gian nhập được hệ thống tự động ghi nhận khi xác nhận phiếu.</p></div><span className="receiving-time">{dateTime(new Date().toISOString())}</span></div>
      {error && <div className="form-error" role="alert">{error}</div>}{notice && <div className="form-success" role="status">{notice}</div>}
      <form onSubmit={submit}>
        <div className="receiving-form-grid">
          <label>Nhà cung cấp <select required value={supplierId} onChange={e => setSupplierId(e.target.value)}><option value="">Chọn nhà cung cấp</option>{data.suppliers.filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label>Kho nhận hàng <select required value={locationId} onChange={e => setLocationId(e.target.value)}><option value="">Chọn kho</option>{data.locations.filter(l => l.active).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
          <label>Mã hóa đơn nhà cung cấp <input value={invoiceCode} onChange={e => setInvoiceCode(e.target.value)} placeholder="VD: HD-NCC-001" maxLength={100} /></label>
          <label>Ghi chú <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Tình trạng hàng, chiết khấu..." maxLength={400} /></label>
        </div>
        <div className="receiving-lines-heading"><h3>Danh sách sản phẩm</h3><button type="button" onClick={() => setLines(current => [...current, emptyLine(locationId)])}>+ Thêm sản phẩm</button></div>
        <div className="receiving-product-filters"><label>Nhà xuất bản<select value={publisherFilter} onChange={e => setPublisherFilter(e.target.value)}><option value="all">Tất cả nhà xuất bản</option>{publishers.map(name => <option key={name} value={name}>{name}</option>)}</select></label><label>Thể loại<select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}><option value="all">Tất cả thể loại</option>{categories.map(category => <option key={category.id} value={String(category.id)}>{category.name}</option>)}</select></label><span>{filteredProducts.length} sản phẩm phù hợp</span></div>
        <div className="receiving-table-wrap"><table className="receiving-table"><thead><tr><th>Sản phẩm</th><th>Kệ nhận</th><th>Số lượng</th><th>Giá nhập (VNĐ)</th><th>Thành tiền</th><th></th></tr></thead><tbody>
          {selectedLines.map((line, index) => <tr key={index}><td><select aria-label="Sản phẩm" required value={line.product_id} onChange={e => updateLine(index, { product_id: e.target.value })}><option value="">Chọn sách</option>{filteredProducts.map(p => <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>)}</select></td><td><select aria-label="Kệ nhận" required value={line.location_id || locationId} onChange={e => updateLine(index, { location_id: e.target.value })}><option value="">Chọn kệ</option>{data.locations.filter(location => location.active).map(location => <option key={location.id} value={location.id}>{location.name}</option>)}</select></td><td><input aria-label="Số lượng" type="number" min="1" step="1" required value={line.quantity} onChange={e => updateLine(index, { quantity: e.target.value })} /></td><td><input aria-label="Giá nhập" type="number" min="0" step="1" required value={line.cost} onChange={e => updateLine(index, { cost: e.target.value })} /></td><td className="receiving-line-total">{moneyText((Number(line.quantity) || 0) * (Number(line.cost) || 0))}</td><td><button type="button" className="receiving-remove" aria-label="Xóa dòng sản phẩm" disabled={lines.length === 1} onClick={() => setLines(current => current.filter((_, i) => i !== index))}>×</button></td></tr>)}
        </tbody></table></div>
        <div className="receiving-summary"><div><span>Tổng số lượng</span><strong>{totalQty.toLocaleString('vi-VN')}</strong></div><div><span>Tổng tiền nhập</span><strong>{moneyText(totalCost)}</strong></div><button className="primary" type="submit" disabled={busy || demo}>{busy ? 'Đang ghi nhận…' : 'Xác nhận nhập kho'}</button></div>
        <p className="receiving-hint">Tồn kho chỉ tăng sau khi phiếu được xác nhận thành công. Giá nhập được lưu theo từng dòng hàng.</p>
      </form>
    </section>
    <section className="receiving-panel"><div className="receiving-panel-heading"><div><h2>Lịch sử nhập hàng</h2><p>Theo dõi các phiếu nhập đã lập và trạng thái xác nhận.</p></div><input className="receiving-search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm mã phiếu, nhà cung cấp, sách..." /></div>
      <div className="receiving-table-wrap"><table className="receiving-table receiving-history"><thead><tr><th>Mã phiếu</th><th>Thời gian nhập</th><th>Nhà cung cấp</th><th>Sản phẩm / giá nhập</th><th>Tổng tiền</th><th>Trạng thái</th></tr></thead><tbody>
        {history.map(v => <tr key={v.id}><td>PN-{String(v.id).padStart(5, '0')}</td><td>{dateTime(v.confirmed_at || v.created_at)}</td><td>{supplierName(v.supplier_id)}</td><td>{lineSummary(v)}{v.reason && <small>{v.reason}</small>}</td><td className="receiving-line-total">{moneyText(voucherTotal(v))}</td><td><span className={v.status === 'confirmed' ? 'receiving-status-confirmed' : 'receiving-status-draft'}>{v.status === 'confirmed' ? 'Đã xác nhận' : 'Phiếu nháp'}</span></td></tr>)}
        {!history.length && <tr><td colSpan="6" className="receiving-empty">Chưa có phiếu nhập hàng phù hợp.</td></tr>}
      </tbody></table></div>
    </section>
  </div>;
}
