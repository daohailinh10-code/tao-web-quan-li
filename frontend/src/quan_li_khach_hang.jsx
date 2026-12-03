import React, { useMemo, useState } from 'react';
import { Search, UserPlus } from 'lucide-react';

const blank = { name: '', phone: '', email: '', address: '' };

export default function QuanLyKhachHang({ customers = [], refreshPeople, request, canManage }) {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const filtered = useMemo(() => customers.filter(customer => `${customer.name} ${customer.phone} ${customer.email || ''}`.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi'))), [customers, search]);
  const memberCount = customers.filter(customer => customer.is_member).length;
  const pointTotal = customers.reduce((sum, customer) => sum + Number(customer.points || 0), 0);

  const edit = customer => {
    setEditing(customer);
    setForm({ name: customer.name || '', phone: customer.phone || '', email: customer.email || '', address: customer.address || '' });
    setError(''); setMessage('');
  };
  const save = async event => {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      await request('/api/action/customer.save', { method: 'POST', body: JSON.stringify({ ...form, id: editing?.id, version: editing?.version }) });
      await refreshPeople();
      setEditing(null); setForm(blank);
      setMessage('Đã lưu thông tin thành viên.');
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  };

  return <div className="customer-page">
    <div className="customer-toolbar">
      <div><span className="customer-kicker">CHĂM SÓC KHÁCH HÀNG</span><h2>Quản lý thành viên</h2><p>Lưu thông tin, theo dõi điểm tích lũy và chăm sóc khách hàng thân thiết.</p></div>
      {canManage && <button className="customer-add-button" onClick={() => { setEditing({ id: null }); setForm(blank); setError(''); setMessage(''); }}><UserPlus size={17} /> Thêm thành viên</button>}
    </div>
    <div className="customer-stats">
      <div><span>Tổng khách hàng</span><strong>{customers.length.toLocaleString('vi-VN')}</strong><small>Hồ sơ đang quản lý</small></div>
      <div><span>Thành viên</span><strong>{memberCount.toLocaleString('vi-VN')}</strong><small>Được tích lũy điểm</small></div>
      <div><span>Tổng điểm tích lũy</span><strong>{pointTotal.toLocaleString('vi-VN')}</strong><small>Điểm hiện có</small></div>
    </div>
    <div className="customer-search"><Search size={18} /><input aria-label="Tìm khách hàng" value={search} onChange={event => setSearch(event.target.value)} placeholder="Tìm theo tên, số điện thoại hoặc email" /><span>{filtered.length} kết quả</span></div>
    {message && <div className="form-success" role="status">{message}</div>}
    {error && <div className="form-error" role="alert">{error}</div>}
    <div className="customer-table-wrap"><table><thead><tr><th>Họ tên</th><th>Số điện thoại</th><th>Email</th><th>Phân loại</th><th>Điểm</th><th>Địa chỉ</th><th></th></tr></thead><tbody>{filtered.map(customer => <tr key={customer.id}><td><strong>{customer.name}</strong></td><td>{customer.phone}</td><td>{customer.email || '—'}</td><td><span className={customer.is_member ? 'member-pill' : 'guest-pill'}>{customer.is_member ? 'Thành viên' : 'Khách hàng'}</span></td><td>{Number(customer.points || 0).toLocaleString('vi-VN')}</td><td>{customer.address || '—'}</td><td>{canManage && <button onClick={() => edit(customer)}>Cập nhật</button>}</td></tr>)}{filtered.length === 0 && <tr><td colSpan="7" className="customer-empty">{search ? 'Không tìm thấy khách hàng phù hợp.' : 'Chưa có khách hàng trong hệ thống.'}</td></tr>}</tbody></table></div>
    {editing && canManage && <form className="customer-form" onSubmit={save}>
      <div><h3>{editing.id ? 'Cập nhật thông tin thành viên' : 'Thêm thành viên mới'}</h3><button type="button" onClick={() => { setEditing(null); setError(''); }}>Đóng</button></div>
      <label>Họ và tên<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required maxLength={100} /></label>
      <label>Số điện thoại<input type="tel" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} required /></label>
      <label>Email<input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
      <label>Địa chỉ<input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} maxLength={500} /></label>
      <button type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu thành viên'}</button>
    </form>}
  </div>;
}
