import React, { useEffect, useState } from 'react';
import { api, moneyText } from './store_api.js';

export default function SalesWorkspace({ demo = false, draftKey = 'pinkbook:pos-draft:guest' }) {
  const [data, setData] = useState({ products: [], pos_customers: [], orders: [] });
  const [initialDraft] = useState(() => { try { return JSON.parse(localStorage.getItem(draftKey) || 'null'); } catch { return null; } });
  const [requestKey, setRequestKey] = useState(() => initialDraft?.requestKey || `pos-${crypto.randomUUID()}`);
  const [cart, setCart] = useState(() => initialDraft?.cart || []);
  const [query, setQuery] = useState('');
  const [buyerMode, setBuyerMode] = useState(() => initialDraft?.buyerMode || 'guest');
  const [buyerName, setBuyerName] = useState(() => initialDraft?.buyerName || '');
  const [buyerPhone, setBuyerPhone] = useState(() => initialDraft?.buyerPhone || '');
  const [redeemPoints, setRedeemPoints] = useState(() => Number(initialDraft?.redeemPoints || 0));
  const [paymentMethod, setPaymentMethod] = useState(() => initialDraft?.paymentMethod || 'cash');
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = async () => setData(await api('/api/state'));
  useEffect(() => { load().catch(e => setError(e.message)); }, []);

  // Lưu nháp cục bộ để chuyển trang hoặc tải lại vẫn tiếp tục được đơn đang làm.
  useEffect(() => {
    const hasDraft = cart.length > 0 || buyerName.trim() || buyerPhone.trim() || Number(redeemPoints) > 0;
    if (!hasDraft) { localStorage.removeItem(draftKey); return; }
    localStorage.setItem(draftKey, JSON.stringify({ version: 1, cart, buyerMode, buyerName, buyerPhone, redeemPoints, paymentMethod, requestKey, savedAt: Date.now() }));
  }, [draftKey, cart, buyerMode, buyerName, buyerPhone, redeemPoints, paymentMethod]);

  const books = data.products || [];
  const customers = data.pos_customers || [];
  const invoices = (data.orders || []).filter(order => String(order.request_key || '').startsWith('pos-'));

  const cancelInvoice = async invoice => {
    const confirmed = window.confirm(`Bạn có chắc muốn hủy hóa đơn #${invoice.id}?\\n\\nSách sẽ được hoàn trả vào kho và điểm tích lũy liên quan sẽ được điều chỉnh.`);
    if (!confirmed) return;
    setError(''); setNotice('');
    try {
      const result = await api('/api/action/pos.cancel', { id: invoice.id, reason: 'Hủy theo yêu cầu tại trang Bán hàng' });
      setNotice(result.message || `Đã hủy hóa đơn #${invoice.id}.`);
      await load();
    } catch (cause) { setError(cause.message); }
  };
  const total = cart.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const name = buyerName.trim();
  const phone = buyerPhone.trim();
  const samePhone = customers.find(c => c.phone === phone);
  const customer = samePhone && samePhone.is_member && samePhone.name.trim().toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi') ? samePhone : null;
  const nameMismatch = samePhone && samePhone.name.trim().toLocaleLowerCase('vi') !== name.toLocaleLowerCase('vi');
  const validMember = name.length > 0 && /^\d{9,15}$/.test(phone.replace(/[\s+()-]/g, '')) && !nameMismatch && (Boolean(customer) || !samePhone);
  const discount = buyerMode === 'member' ? Number(redeemPoints || 0) : 0;
  const payable = Math.max(0, total - discount);
  const earnedPoints = buyerMode === 'member' ? Math.floor(total * 0.05) : 0;

  const add = book => {
    setError('');
    const old = cart.find(item => item.id === book.id);
    if ((old?.quantity || 0) >= book.available) { setError('Không đủ sách tồn kho.'); return; }
    setCart(old ? cart.map(item => item.id === book.id ? { ...item, quantity: item.quantity + 1 } : item) : [...cart, { id: book.id, name: book.name, price: book.price, quantity: 1 }]);
    setQuery('');
  };
  const pay = async () => {
    setError(''); setNotice('');
    if (buyerMode === 'member' && !validMember) { setError('Vui lòng nhập họ tên và số điện thoại hợp lệ để đăng ký hoặc tra cứu thành viên.'); return; }
    if (discount > total) { setError('Giá trị quy đổi điểm không được vượt quá hóa đơn.'); return; }
    if (buyerMode === 'member' && Number(redeemPoints) > Number(customer?.points || 0)) { setError('Số điểm sử dụng vượt quá điểm hiện có.'); return; }
    try {
      const result = await api('/api/action/pos.sale', {
        ...(buyerMode === 'member' ? { buyer_name: name, buyer_phone: phone, redeem_points: Number(redeemPoints || 0) } : {}),
        lines: cart.map(item => ({ product_id: item.id, quantity: item.quantity })),
        payment_method: paymentMethod,
        request_key: requestKey
      });
      setCart([]);
      setBuyerMode('guest');
      setBuyerName('');
      setBuyerPhone('');
      setRedeemPoints(0);
      setPaymentMethod('cash');
      setRequestKey(`pos-${crypto.randomUUID()}`);
      localStorage.removeItem(draftKey);
      setNotice(`Hóa đơn #${result.id} đã thanh toán ${moneyText(result.total)}.${buyerMode === 'member' ? ` Đã dùng ${result.redeemed} điểm, nhận ${result.earned} điểm mới.` : ''}`);
      await load();
    } catch (cause) { setError(cause.message); }
  };

  return <div className="sales-layout">
    <section className="work-card">
      <h2>Bán sách tại quầy</h2>
      {error && <div className="form-error">{error}</div>}{notice && <div className="form-success">{notice}</div>}
      <input className="work-search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm mã hoặc tên sách để thêm vào giỏ" />
      {query && <div className="search-results">{books.filter(b => b.available > 0 && `${b.sku} ${b.name}`.toLowerCase().includes(query.toLowerCase())).slice(0, 8).map(b => <button key={b.id} onClick={() => add(b)}>{b.name} · {moneyText(b.price)} · Còn {b.available} cuốn</button>)}</div>}
      <div className="cart-list">{cart.map(item => <div key={item.id}>
        <strong>{item.name}</strong><span>{moneyText(item.price)}</span>
        <input aria-label={`Số lượng ${item.name}`} type="number" min="1" max={books.find(b => b.id === item.id)?.available || 1} value={item.quantity} onChange={e => { const max = books.find(b => b.id === item.id)?.available || 1; setCart(cart.map(line => line.id === item.id ? { ...line, quantity: Math.max(1, Math.min(max, Number(e.target.value) || 1)) } : line)); }} />
        <button aria-label={`Xóa ${item.name}`} onClick={() => setCart(cart.filter(line => line.id !== item.id))}>×</button>
      </div>)}{!cart.length && <p>Giỏ hàng đang trống.</p>}</div>
    </section>
    <section className="work-card payment-card">
      <h2>Thanh toán</h2>
      <div className="buyer-mode"><button className={buyerMode === 'guest' ? 'chosen' : ''} onClick={() => setBuyerMode('guest')}>Khách lẻ</button><button className={buyerMode === 'member' ? 'chosen' : ''} onClick={() => setBuyerMode('member')}>Khách hàng thành viên</button></div>
      {buyerMode === 'member' ? <>
        <label>Họ và tên khách hàng<input required autoComplete="name" value={buyerName} onChange={e => setBuyerName(e.target.value)} placeholder="Nhập họ và tên" /></label>
        <label>Số điện thoại<input required type="tel" inputMode="tel" autoComplete="tel" value={buyerPhone} onChange={e => setBuyerPhone(e.target.value)} placeholder="Nhập số điện thoại" /></label>
        {nameMismatch && <div className="form-error">Tên chưa khớp với khách đã đăng ký bằng số điện thoại này.</div>}
        <div className="customer-receipt"><p><span>Điểm hiện có</span><strong>{customer?.points || 0}</strong></p><p><span>Điểm nhận sau hóa đơn (5%)</span><strong>+{earnedPoints}</strong></p></div>
        {customer && <label>Điểm muốn sử dụng (1 điểm = 1đ)<input type="number" min="0" max={customer.points || 0} step="1" value={redeemPoints} onChange={e => setRedeemPoints(Math.max(0, Number(e.target.value) || 0))} /></label>}
        {customer && Number(redeemPoints) > 0 && <p className="work-hint">Giảm giá: {moneyText(discount)} · Còn lại: {moneyText(payable)}</p>}
      </> : <p className="work-hint">Khách lẻ không tích điểm.</p>}
      <div className="payment-method-picker">
        <span>Phương thức thanh toán</span>
        <div>
          <button type="button" className={paymentMethod === 'cash' ? 'chosen' : ''} aria-pressed={paymentMethod === 'cash'} onClick={() => setPaymentMethod('cash')}>Tiền mặt</button>
          <button type="button" className={paymentMethod === 'bank_transfer' ? 'chosen' : ''} aria-pressed={paymentMethod === 'bank_transfer'} onClick={() => setPaymentMethod('bank_transfer')}>Chuyển khoản</button>
        </div>
      </div>
      <p className="grand-total">Tổng thanh toán <strong>{moneyText(payable)}</strong></p>
      <button className="primary" disabled={demo || !cart.length || (buyerMode === 'member' && (!validMember || discount > total || Number(redeemPoints) > Number(customer?.points || 0)))} onClick={pay}>Thanh toán</button>
      <p className="work-hint">Đăng ký thành viên chỉ cần họ tên và số điện thoại. Thành viên nhận điểm bằng 5% giá trị thanh toán (làm tròn xuống); mỗi điểm đổi được 1đ.</p>
    </section>
    <section className="work-card invoice-management">
      <div className="work-toolbar">
        <div><h2>Quản lý hóa đơn bán tại quầy</h2><p className="work-hint">Hóa đơn đã hủy vẫn được lưu để đối chiếu; tồn kho và điểm thành viên được cập nhật tương ứng.</p></div>
        <strong>{invoices.length} hóa đơn</strong>
      </div>
      {invoices.length === 0 ? <p className="work-hint">Chưa có hóa đơn bán tại quầy.</p> : <div className="invoice-table-wrap">
        <table className="invoice-table">
          <thead><tr><th>Mã hóa đơn</th><th>Khách hàng</th><th>Ngày bán</th><th>Tổng tiền</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>{invoices.map(invoice => {
            const cancelled = invoice.status === 'cancelled';
            return <tr key={invoice.id}>
              <td><button type="button" className="invoice-open" onClick={() => setSelectedInvoice(invoice)}>#{invoice.id}<small>Xem chi tiết</small></button></td>
              <td>{invoice.recipient || invoice.customer_name || 'Khách lẻ'}</td>
              <td>{invoice.created_at ? new Date(invoice.created_at).toLocaleString('vi-VN') : '—'}</td>
              <td>{moneyText(invoice.total)}</td>
              <td><span className={`invoice-status ${cancelled ? 'is-cancelled' : 'is-paid'}`}>{cancelled ? 'Đã hủy' : 'Đã thanh toán'}</span></td>
              <td>{cancelled ? <span className="work-hint">Không thể hủy lại</span> : <button className="invoice-cancel" onClick={() => cancelInvoice(invoice)}>Hủy hóa đơn</button>}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
    </section>
    {selectedInvoice && <div className="invoice-detail-backdrop" onClick={() => setSelectedInvoice(null)}>
      <section className="invoice-detail-modal" role="dialog" aria-modal="true" aria-label={`Chi tiết hóa đơn #${selectedInvoice.id}`} onClick={event => event.stopPropagation()}>
        <button type="button" className="invoice-detail-close" onClick={() => setSelectedInvoice(null)}>Đóng ×</button>
        <div className="invoice-detail-heading">
          <span>HÓA ĐƠN BÁN HÀNG</span>
          <h2>Hóa đơn #{selectedInvoice.id}</h2>
          <span className={`invoice-status ${selectedInvoice.status === 'cancelled' ? 'is-cancelled' : 'is-paid'}`}>{selectedInvoice.status === 'cancelled' ? 'Đã hủy' : 'Đã thanh toán'}</span>
        </div>
        <div className="invoice-detail-meta">
          <div><small>Ngày xuất hóa đơn</small><strong>{selectedInvoice.created_at ? new Date(selectedInvoice.created_at).toLocaleString('vi-VN') : '—'}</strong></div>
          <div><small>Ngày thanh toán</small><strong>{selectedInvoice.completed_at ? new Date(selectedInvoice.completed_at).toLocaleString('vi-VN') : '—'}</strong></div>
          <div><small>Khách hàng</small><strong>{selectedInvoice.recipient || selectedInvoice.customer_name || 'Khách lẻ'}</strong></div>
          <div><small>Số điện thoại</small><strong>{selectedInvoice.phone || '—'}</strong></div>
          <div><small>Phương thức thanh toán</small><strong>{selectedInvoice.payment_method === 'cash' ? 'Tiền mặt' : selectedInvoice.payment_method === 'bank_transfer' ? 'Chuyển khoản' : 'Chưa lưu (hóa đơn cũ)'}</strong></div>
          <div><small>Địa điểm</small><strong>{selectedInvoice.address || 'Tại cửa hàng'}</strong></div>
        </div>
        <h3>Sản phẩm trong hóa đơn</h3>
        <div className="invoice-detail-table-wrap"><table className="invoice-detail-table">
          <thead><tr><th>Sản phẩm</th><th>Mã sách</th><th>Đơn giá</th><th>Số lượng</th><th>Thành tiền</th></tr></thead>
          <tbody>{(selectedInvoice.lines || []).map((line, index) => <tr key={`${line.product_id}-${index}`}><td>{line.name}</td><td>{line.sku || '—'}</td><td>{moneyText(line.price)}</td><td>{line.quantity}</td><td>{moneyText(Number(line.price) * Number(line.quantity))}</td></tr>)}</tbody>
        </table></div>
        <div className="invoice-detail-total">
          <p><span>Tiền hàng</span><strong>{moneyText((selectedInvoice.lines || []).reduce((sum, line) => sum + Number(line.price) * Number(line.quantity), 0))}</strong></p>
          <p><span>Giảm giá / điểm đã dùng</span><strong>−{moneyText(Math.max(0, (selectedInvoice.lines || []).reduce((sum, line) => sum + Number(line.price) * Number(line.quantity), 0) - Number(selectedInvoice.total || 0)))}</strong></p>
          <p className="invoice-detail-grand"><span>Tổng thanh toán</span><strong>{moneyText(selectedInvoice.total)}</strong></p>
        </div>
      </section>
    </div>}
  </div>;
}
