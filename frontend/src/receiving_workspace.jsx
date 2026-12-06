import React, { useEffect, useMemo, useState } from 'react';
import { api, moneyText } from './store_api.js';
import './receiving_workspace.css';
const emptyLine = (locationId = '') => ({ product_id: '', location_id: locationId, quantity: '1', cost: '0' });
const dateTime = value => value ? new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—';
export default function ReceivingWorkspace({ demo = false }) {
  const [data, setData] = useState({ products: [], categories: [], suppliers: [], locations: [], vouchers: [] });
  const [supplierName, setSupplierName] = useState(''), [locationId, setLocationId] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [invoiceCode, setInvoiceCode] = useState(''), [notes, setNotes] = useState('');
  const [lines, setLines] = useState([emptyLine()]), [query, setQuery] = useState('');
  const [selectedVoucher, setSelectedVoucher] = useState(null);
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false);
  const load = async () => {
    const next = await api('/api/state');
    setData({ products: next.products || [], categories: next.categories || [], suppliers: next.suppliers || [], locations: next.locations || [], vouchers: next.vouchers || [] });
    if (!locationId && next.locations?.length) setLocationId(String(next.locations.find(x => x.active)?.id || next.locations[0].id));
  };
  useEffect(() => { load().catch(e => setError(e.message)); }, []);
  useEffect(() => {
    if (!selectedVoucher) return undefined;
    const onKeyDown = event => { if (event.key === 'Escape') setSelectedVoucher(null); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedVoucher]);
  const products = data.products.filter(p => p.active !== false);
  const categories = [...new Map([...(data.categories || []).filter(c => c.active !== false).map(c => [String(c.id), { id: c.id, name: c.name }]), ...products.filter(p => p.category_id != null).map(p => [String(p.category_id), { id: p.category_id, name: p.category || `Thể loại #${p.category_id}` }])]).values()].sort((a, b) => String(a.name).localeCompare(String(b.name), 'vi'));
  const filteredProducts = products.filter(p => categoryFilter === 'all' || String(p.category_id) === categoryFilter);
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
    if (!supplierName.trim() || !locationId) { setError('Vui lòng nhập nhà cung cấp và chọn kho nhận.'); return; }
    if (lines.some(line => !line.product_id || !(line.location_id || locationId) || !Number.isSafeInteger(Number(line.quantity)) || Number(line.quantity) < 1 || !Number.isSafeInteger(Number(line.cost)) || Number(line.cost) < 0)) { setError('Kiểm tra lại sản phẩm, số lượng và giá nhập của từng dòng.'); return; }
    if (new Set(lines.map(line => `${line.product_id}:${line.location_id || locationId}`)).size !== lines.length) { setError('Một sách không thể lặp ở cùng một kệ trong phiếu. Hãy gộp số lượng.'); return; }
    setBusy(true);
    try {
      const reason = [invoiceCode.trim() ? `Mã hóa đơn NCC: ${invoiceCode.trim()}` : '', notes.trim()].filter(Boolean).join(' | ');
      const draft = await api('/api/action/voucher.save', { type: 'in', supplier_name: supplierName.trim(), reason, lines: lines.map(line => ({ product_id: Number(line.product_id), location_id: Number(line.location_id || locationId), quantity: Number(line.quantity), cost: Number(line.cost) })) });
      const result = await api('/api/action/voucher.confirm', { id: draft.id });
      setNotice(result.message || 'Đã xác nhận phiếu nhập và cập nhật tồn kho.');
      setLines([emptyLine(locationId)]); setSupplierName(''); setInvoiceCode(''); setNotes(''); await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const supplierLabel = id => data.suppliers.find(s => s.id === id)?.name || 'Nhà cung cấp đã ngừng hoạt động';
  const productLabel = id => data.products.find(p => Number(p.id) === Number(id))?.name || `Sách #${id}`;
  const locationLabel = id => data.locations.find(l => Number(l.id) === Number(id))?.name || `Vị trí #${id}`;
  const lineSummary = voucher => (voucher.lines || []).map(line => `${productLabel(line.product_id)} × ${line.quantity} · ${moneyText(line.cost)} / cuốn`).join(', ');
  const voucherTotal = voucher => (voucher.lines || []).reduce((sum, line) => sum + Number(line.quantity || 0) * Number(line.cost || 0), 0);
  const voucherQty = voucher => (voucher.lines || []).reduce((sum, line) => sum + Number(line.quantity || 0), 0);
  return <div className="receiving-workspace">
    <section className="receiving-panel">
      <div className="receiving-panel-heading"><div><span className="eyebrow">KHO HÀNG / NHẬP KHO</span><h2>Lập phiếu nhập hàng</h2><p>Thời gian nhập được hệ thống tự động ghi nhận khi xác nhận phiếu.</p></div><span className="receiving-time">{dateTime(new Date().toISOString())}</span></div>
      {error && <div className="form-error" role="alert">{error}</div>}{notice && <div className="form-success" role="status">{notice}</div>}
      <form onSubmit={submit}>
        <div className="receiving-form-grid">
          <label>Nhà cung cấp <input required value={supplierName} onChange={e => setSupplierName(e.target.value)} placeholder="Nhập tên nhà cung cấp" maxLength={120} list="receiving-supplier-suggestions" /><datalist id="receiving-supplier-suggestions">{data.suppliers.filter(s => s.active).map(s => <option key={s.id} value={s.name} />)}</datalist></label>
          <label>Kho nhận hàng <select required value={locationId} onChange={e => setLocationId(e.target.value)}><option value="">Chọn kho</option>{data.locations.filter(l => l.active).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
          <label>Mã hóa đơn nhà cung cấp <input value={invoiceCode} onChange={e => setInvoiceCode(e.target.value)} placeholder="VD: HD-NCC-001" maxLength={100} /></label>
          <label>Ghi chú <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Tình trạng hàng, chiết khấu..." maxLength={400} /></label>
        </div>
        <div className="receiving-lines-heading"><h3>Danh sách sản phẩm</h3><button type="button" onClick={() => setLines(current => [...current, emptyLine(locationId)])}>+ Thêm sản phẩm</button></div>
        <div className="receiving-product-filters"><label>Thể loại<select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}><option value="all">Tất cả thể loại</option>{categories.map(category => <option key={category.id} value={String(category.id)}>{category.name}</option>)}</select></label><span>{filteredProducts.length} sản phẩm phù hợp</span></div>
        <div className="receiving-table-wrap"><table className="receiving-table"><thead><tr><th>Sản phẩm</th><th>Kệ nhận</th><th>Số lượng</th><th>Giá nhập (VNĐ)</th><th>Thành tiền</th><th></th></tr></thead><tbody>
          {selectedLines.map((line, index) => <tr key={index}><td><select aria-label="Sản phẩm" required value={line.product_id} onChange={e => updateLine(index, { product_id: e.target.value })}><option value="">Chọn sách</option>{filteredProducts.map(p => <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>)}</select></td><td><select aria-label="Kệ nhận" required value={line.location_id || locationId} onChange={e => updateLine(index, { location_id: e.target.value })}><option value="">Chọn kệ</option>{data.locations.filter(location => location.active).map(location => <option key={location.id} value={location.id}>{location.name}</option>)}</select></td><td><input aria-label="Số lượng" type="number" min="1" step="1" required value={line.quantity} onChange={e => updateLine(index, { quantity: e.target.value })} /></td><td><input aria-label="Giá nhập" type="number" min="0" step="1" required value={line.cost} onChange={e => updateLine(index, { cost: e.target.value })} /></td><td className="receiving-line-total">{moneyText((Number(line.quantity) || 0) * (Number(line.cost) || 0))}</td><td><button type="button" className="receiving-remove" aria-label="Xóa dòng sản phẩm" disabled={lines.length === 1} onClick={() => setLines(current => current.filter((_, i) => i !== index))}>×</button></td></tr>)}
        </tbody></table></div>
        <div className="receiving-summary"><div><span>Tổng số lượng</span><strong>{totalQty.toLocaleString('vi-VN')}</strong></div><div><span>Tổng tiền nhập</span><strong>{moneyText(totalCost)}</strong></div><button className="primary" type="submit" disabled={busy || demo}>{busy ? 'Đang ghi nhận…' : 'Xác nhận nhập kho'}</button></div>
        <p className="receiving-hint">Tồn kho chỉ tăng sau khi phiếu được xác nhận thành công. Giá nhập được lưu theo từng dòng hàng.</p>
      </form>
    </section>
    <section className="receiving-panel"><div className="receiving-panel-heading"><div><h2>Lịch sử nhập hàng</h2><p>Nhấn vào mã phiếu để xem toàn bộ thông tin và từng dòng sách đã nhập.</p></div><input className="receiving-search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm mã phiếu, nhà cung cấp, sách..." /></div>
      <div className="receiving-table-wrap"><table className="receiving-table receiving-history"><thead><tr><th>Mã phiếu</th><th>Thời gian nhập</th><th>Nhà cung cấp</th><th>Sản phẩm / giá nhập</th><th>Tổng tiền</th><th>Trạng thái</th></tr></thead><tbody>
        {history.map(v => <tr key={v.id}><td><button type="button" className="receiving-voucher-open" onClick={() => setSelectedVoucher(v)} aria-label={`Xem chi tiết phiếu nhập PN-${String(v.id).padStart(5, '0')}`}>PN-{String(v.id).padStart(5, '0')}<small>Xem chi tiết</small></button></td><td>{dateTime(v.confirmed_at || v.created_at)}</td><td>{supplierLabel(v.supplier_id)}</td><td>{lineSummary(v)}{v.reason && <small>{v.reason}</small>}</td><td className="receiving-line-total">{moneyText(voucherTotal(v))}</td><td><span className={v.status === 'confirmed' ? 'receiving-status-confirmed' : 'receiving-status-draft'}>{v.status === 'confirmed' ? 'Đã xác nhận' : 'Phiếu nháp'}</span></td></tr>)}
        {!history.length && <tr><td colSpan="6" className="receiving-empty">Chưa có phiếu nhập hàng phù hợp.</td></tr>}
      </tbody></table></div>
    </section>
    {selectedVoucher && <div className="receiving-detail-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedVoucher(null); }}>
      <section className="receiving-detail-modal" role="dialog" aria-modal="true" aria-labelledby="receiving-detail-title">
        <button type="button" className="receiving-detail-close" onClick={() => setSelectedVoucher(null)} aria-label="Đóng chi tiết">×</button>
        <div className="receiving-detail-heading"><span>CHI TIẾT NHẬP KHO</span><h2 id="receiving-detail-title">Phiếu nhập PN-{String(selectedVoucher.id).padStart(5, '0')}</h2><span className={selectedVoucher.status === 'confirmed' ? 'receiving-status-confirmed' : 'receiving-status-draft'}>{selectedVoucher.status === 'confirmed' ? 'Đã xác nhận' : 'Phiếu nháp'}</span></div>
        <div className="receiving-detail-meta">
          <div><small>Nhà cung cấp</small><strong>{supplierLabel(selectedVoucher.supplier_id)}</strong></div>
          <div><small>Ngày lập phiếu</small><strong>{dateTime(selectedVoucher.created_at)}</strong></div>
          <div><small>Ngày xác nhận nhập kho</small><strong>{dateTime(selectedVoucher.confirmed_at)}</strong></div>
          <div><small>Mã hóa đơn nhà cung cấp / ghi chú</small><strong>{selectedVoucher.reason || 'Không có ghi chú'}</strong></div>
        </div>
        <h3>Danh sách sách đã nhập</h3>
        <div className="receiving-table-wrap"><table className="receiving-table receiving-detail-table"><thead><tr><th>STT</th><th>Tên sách</th><th>Vị trí nhận</th><th>Số lượng</th><th>Giá nhập / cuốn</th><th>Thành tiền</th></tr></thead><tbody>
          {(selectedVoucher.lines || []).map((line,index) => <tr key={`${line.product_id}-${line.location_id}-${index}`}><td>{index+1}</td><td><strong>{productLabel(line.product_id)}</strong></td><td>{locationLabel(line.location_id)}</td><td>{Number(line.quantity || 0).toLocaleString('vi-VN')}</td><td>{moneyText(line.cost)}</td><td className="receiving-line-total">{moneyText(Number(line.quantity || 0) * Number(line.cost || 0))}</td></tr>)}
        </tbody></table></div>
        <div className="receiving-detail-total"><p><span>Tổng số lượng</span><strong>{voucherQty(selectedVoucher).toLocaleString('vi-VN')} cuốn</strong></p><p className="receiving-detail-grand"><span>Tổng tiền phiếu nhập</span><strong>{moneyText(voucherTotal(selectedVoucher))}</strong></p></div>
        <div className="receiving-detail-actions"><button type="button" onClick={() => window.print()}>In phiếu</button><button type="button" className="primary" onClick={() => setSelectedVoucher(null)}>Đóng</button></div>
      </section>
    </div>}
  </div>;
}
