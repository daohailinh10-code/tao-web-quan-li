import React, { useEffect, useState } from 'react';
import { BarChart3, BookOpen, CalendarCheck, Home, ChevronRight, CircleHelp, FileSpreadsheet, KeyRound, LogOut, Menu, ShoppingCart, Truck, UserCheck, Users, X, Layers } from 'lucide-react';
import BookWorkspace from './book_workspace.jsx';
import SalesWorkspace from './sales_workspace.jsx';
import StaffWorkspace from './staff_workspace.jsx';
import QuanLyKhachHang from './quan_li_khach_hang.jsx';
import ThongKe from './thong_ke.jsx';
import ReceivingWorkspace from './receiving_workspace.jsx';
import ShelfWorkspace from './shelf_workspace.jsx';
import './app.css';

const sections = [
  { id: 'trangchu', label: 'Trang chủ', description: 'Tổng quan hoạt động cửa hàng', icon: Home },
  { id: 'sach', label: 'Quản lý sách', description: 'Danh mục, giá bán và tồn kho', icon: BookOpen },
  { id: 'banhang', label: 'Bán hàng', description: 'Đơn hàng và thanh toán', icon: ShoppingCart },
  { id: 'nhaphang', label: 'Nhập hàng', description: 'Phiếu nhập và cập nhật tồn kho', icon: Truck },
  { id: 'sokeo', label: 'Sơ đồ kệ sách', description: 'Vị trí và số lượng sách trên từng kệ', icon: Layers },
  { id: 'khachhang', label: 'Khách hàng', description: 'Thông tin và thành viên', icon: Users },
  { id: 'nhanvien', label: 'Nhân viên', description: 'Nhân sự và ca làm', icon: UserCheck },
  { id: 'thongke', label: 'Thống kê', description: 'Tổng quan hoạt động', icon: BarChart3 }
  ,{ id: 'chamcong', label: 'Chấm công', description: 'Nhiệm vụ, giờ vào và giờ ra', icon: CalendarCheck },
  { id: 'matkhau', label: 'Đổi mật khẩu', description: 'Bảo vệ tài khoản của bạn', icon: KeyRound }
];

const request = async (path, options = {}) => {
  const response = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Không thể kết nối với máy chủ.');
  return data;
};

function Login({ onLogin, initialError }) {
  const [registering, setRegistering] = useState(false);
  const [loginRole, setLoginRole] = useState('owner');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (registering) {
        const data = await request('/api/register', { method: 'POST', body: JSON.stringify({ name: name.trim(), phone: phone.trim(), password }) });
        setNotice(data.message);
        setRegistering(false);
        setLoginRole('employee');
        setPassword('');
        return;
      }
      const data = await request('/api/login', {
        method: 'POST', body: JSON.stringify({ phone: phone.trim(), password })
      });
      if (data.user?.role !== loginRole) {
        await request('/api/logout', { method: 'POST' });
        if (data.user?.role === 'customer') throw new Error('Tài khoản khách hàng không dùng được tại khu vực quản lý.');
        throw new Error(loginRole === 'owner' ? 'Tài khoản này không có quyền quản lý. Hãy chọn đăng nhập Nhân viên.' : 'Đây là tài khoản quản lý. Hãy chọn đăng nhập Quản lý.');
      }
      onLogin(data.user);
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-intro">
        <div className="login-brand"><BookOpen size={26} /> <span>PinkBook<span className="brand-light"> Manager</span></span></div>
        <div className="login-copy">
          <span className="eyebrow">KHÔNG GIAN QUẢN LÝ CỬA HÀNG SÁCH</span>
          <h1>Mỗi cuốn sách,<br />một hành trình mới.</h1>
          <p>Quản lý danh mục, bán hàng và đội ngũ của bạn trong một không gian gọn gàng, dễ sử dụng.</p>
        </div>
        <div className="login-art" aria-hidden="true"><span /><span /><span /></div>
        <div className="login-foot">PinkBook · Nhóm 33</div>
      </div>
      <div className="login-form-wrap">
        <form className="login-card" onSubmit={submit}>
          <div className="login-mobile-brand"><BookOpen size={22} /> PinkBook Manager</div>
          <span className="eyebrow">CHÀO MỪNG TRỞ LẠI</span>
          <h2>{registering ? 'Đăng ký nhân viên' : `Đăng nhập ${loginRole === 'owner' ? 'chủ cửa hàng / quản lý' : 'nhân viên'}`}</h2>
          <p>{registering ? 'Tạo tài khoản nhân viên. Quản lý sẽ duyệt và cấp quyền trước khi bạn đăng nhập.' : 'Chọn đúng vai trò, sau đó nhập số điện thoại và mật khẩu.'}</p>
          {!registering && <div className="role-switch" role="group" aria-label="Vai trò đăng nhập"><button type="button" className={loginRole === 'owner' ? 'selected' : ''} aria-pressed={loginRole === 'owner'} onClick={() => { setLoginRole('owner'); setError(''); setNotice(''); }}>Chủ cửa hàng / Quản lý</button><button type="button" className={loginRole === 'employee' ? 'selected' : ''} aria-pressed={loginRole === 'employee'} onClick={() => { setLoginRole('employee'); setError(''); setNotice(''); }}>Nhân viên</button></div>}
          {registering && <><label htmlFor="register-name">Họ và tên</label><input id="register-name" value={name} onChange={e => setName(e.target.value)} placeholder="Nhập họ và tên" required /></>}
          <label htmlFor="login-phone">Số điện thoại</label>
          <input id="login-phone" type="tel" inputMode="tel" autoComplete="username" value={phone} onChange={e => setPhone(e.target.value)} placeholder="Nhập số điện thoại" required />
          <label htmlFor="login-password">Mật khẩu</label>
          <input id="login-password" type="password" minLength={registering ? 10 : undefined} autoComplete={registering ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="Nhập mật khẩu" required />
          {(error || initialError) && <div className="form-error" role="alert">{error || initialError}</div>}
          {notice && <div className="form-success" role="status">{notice}</div>}
          <button className="login-submit" type="submit" disabled={busy}>{busy ? 'Đang xử lý…' : registering ? 'Gửi đăng ký' : 'Đăng nhập'} <ChevronRight size={18} /></button>
          <button className="auth-switch" type="button" onClick={() => { setRegistering(!registering); setError(''); setNotice(''); }}>{registering ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản nhân viên? Đăng ký'}</button>
          {!registering && <button className="demo-login" type="button" disabled={busy} onClick={async () => { setBusy(true); setError(''); try { const data = await request('/api/demo-login', { method: 'POST' }); onLogin(data.user); } catch (cause) { setError(cause.message); } finally { setBusy(false); } }}>Dùng thử giao diện nhân viên</button>}
        </form>
      </div>
    </div>
  );
}

function ChangePassword({ onChanged }) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async event => {
    event.preventDefault(); setError('');
    if (newPassword !== confirm) { setError('Mật khẩu xác nhận không khớp.'); return; }
    setBusy(true);
    try {
      await request('/api/action/password.change', { method: 'POST', body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }) });
      onChanged();
    } catch (cause) { setError(cause.message); } finally { setBusy(false); }
  };
  return <section className="work-card password-panel"><h2>Đổi mật khẩu tài khoản</h2><p>Mật khẩu mới cần ít nhất 10 ký tự. Sau khi đổi, bạn đăng nhập lại bằng mật khẩu mới.</p><form onSubmit={submit}><label>Mật khẩu hiện tại<input type="password" autoComplete="current-password" required value={oldPassword} onChange={e => setOldPassword(e.target.value)} /></label><label>Mật khẩu mới<input type="password" autoComplete="new-password" minLength={10} required value={newPassword} onChange={e => setNewPassword(e.target.value)} /></label><label>Nhập lại mật khẩu mới<input type="password" autoComplete="new-password" minLength={10} required value={confirm} onChange={e => setConfirm(e.target.value)} /></label>{error && <div className="form-error" role="alert">{error}</div>}<button className="primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu mật khẩu mới'}</button></form></section>;
}

function AccountApproval({ accounts, refreshPeople, request }) {
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const employees = accounts.filter(account => account.role === 'employee');
  const setActive = async (account, active) => {
    setBusyId(account.id);
    setError('');
    try {
      await request('/api/action/user.active', { method: 'POST', body: JSON.stringify({ id: account.id, version: account.version, active, reason: active ? 'Duyệt đăng ký nhân viên' : 'Khóa tài khoản nhân viên' }) });
      await refreshPeople();
    } catch (cause) { setError(cause.message); }
    finally { setBusyId(null); }
  };
  return <section className="accounts-panel">
    <h2>Tài khoản nhân viên</h2><p>Chủ cửa hàng duyệt tài khoản. Mọi nhân viên đều sử dụng các mục Sách, Bán hàng và Khách hàng.</p>
    {error && <div className="form-error" role="alert">{error}</div>}
    {employees.length === 0 ? <p>Chưa có tài khoản nhân viên.</p> : employees.map(account => <div className="account-row" key={account.id}>
      <div><strong>{account.name}</strong><span>{account.phone} · {account.active ? 'Đang hoạt động' : 'Chờ duyệt / đã khóa'}</span></div>
      <div className="account-actions"><button disabled={busyId === account.id} onClick={() => setActive(account, !account.active)}>{account.active ? 'Khóa' : 'Duyệt tài khoản'}</button></div>
    </div>)}
  </section>;
}

function HomeWorkspace({ books, invoices, customers, employees, stock, locations, onNavigate }) {
  const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value) || 0);
  const today = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  const activeLocations = locations.filter(item => item.active);
  const lowStock = books.filter(book => {
    const quantity = stock.filter(row => Number(row.product_id) === Number(book.id)).reduce((sum, row) => sum + Number(row.quantity || 0), 0);
    return quantity > 0 && quantity <= 5;
  });
  const recent = [...invoices].sort((a,b) => String(b.created_at || b.date || '').localeCompare(String(a.created_at || a.date || ''))).slice(0,5);
  const revenue = invoices.filter(order => !['cancelled','canceled','đã hủy','huy'].includes(String(order.status || '').toLowerCase())).reduce((sum, order) => sum + Number(order.total || order.grand_total || order.amount || 0), 0);
  const shortcuts = [{id:'sach',title:'Quản lý sách',desc:'Danh mục và tồn kho',icon:BookOpen},{id:'banhang',title:'Bán hàng',desc:'Tạo đơn và thanh toán',icon:ShoppingCart},{id:'nhaphang',title:'Nhập hàng',desc:'Cập nhật sách nhập',icon:Truck},{id:'sokeo',title:'Vị trí kệ sách',desc:'Theo dõi sơ đồ kho',icon:Layers}];
  return <div className="home-dashboard">
    <section className="home-welcome"><div><span className="eyebrow">PINKBOOK MANAGER</span><h2>Chào mừng trở lại!</h2><p>Đây là tình hình hoạt động cửa hàng của bạn hôm nay.</p></div><div className="home-date">{today}</div></section>
    <div className="home-metrics">
      <article><span>Tổng đầu sách</span><strong>{books.length}</strong><small>Đầu sách đang quản lý</small><BookOpen /></article>
      <article><span>Đơn hàng</span><strong>{invoices.length}</strong><small>Tổng đơn đã ghi nhận</small><ShoppingCart /></article>
      <article><span>Khách hàng</span><strong>{customers.length}</strong><small>Hồ sơ khách hàng</small><Users /></article>
      <article><span>Nhân viên</span><strong>{employees.length}</strong><small>Tài khoản nhân viên</small><UserCheck /></article>
    </div>
    <section className="home-shortcuts"><div className="home-section-title"><div><h3>Truy cập nhanh</h3><p>Đi đến chức năng thường dùng</p></div></div><div className="home-shortcut-grid">{shortcuts.map(item=>{const Icon=item.icon;return <button key={item.id} onClick={()=>onNavigate(item.id)}><span><Icon size={20}/></span><strong>{item.title}</strong><small>{item.desc}</small><ChevronRight size={17}/></button>;})}</div></section>
    <div className="home-lower-grid">
      <section className="home-panel"><div className="home-section-title"><div><h3>Tình hình kho</h3><p>Thông tin vị trí và cảnh báo tồn kho</p></div><button onClick={()=>onNavigate('sokeo')}>Xem sơ đồ</button></div><div className="home-stock-summary"><div><strong>{activeLocations.length}</strong><span>Vị trí đang hoạt động</span></div><div><strong>{stock.reduce((sum,row)=>sum+Number(row.quantity||0),0)}</strong><span>Tổng số cuốn trong kho</span></div><div><strong>{lowStock.length}</strong><span>Đầu sách sắp hết</span></div></div>{lowStock.length>0?<div className="home-alert"><strong>Cần chú ý tồn kho</strong><span>{lowStock.slice(0,4).map(book=>book.name).join(' · ')}</span></div>:<div className="home-ok">Chưa có đầu sách nào ở mức tồn kho thấp (≤ 5 cuốn).</div>}</section>
      <section className="home-panel"><div className="home-section-title"><div><h3>Tổng quan doanh thu</h3><p>Giá trị đơn hàng hiện có</p></div></div><strong className="home-revenue">{money(revenue)}</strong><p className="home-muted">Tổng hợp từ dữ liệu hóa đơn đang lưu trong hệ thống.</p></section>
    </div>
    <section className="home-panel home-recent"><div className="home-section-title"><div><h3>Đơn hàng gần đây</h3><p>5 hóa đơn mới nhất</p></div><button onClick={()=>onNavigate('banhang')}>Mở bán hàng</button></div>{recent.length?<div className="home-table-wrap"><table><thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Ngày tạo</th><th>Giá trị</th><th>Trạng thái</th></tr></thead><tbody>{recent.map((order,index)=><tr key={order.id||index}><td>{order.code||order.invoice_code||order.id||'—'}</td><td>{order.customer_name||order.buyer_name||'Khách lẻ'}</td><td>{order.created_at||order.date?new Date(order.created_at||order.date).toLocaleDateString('vi-VN'):'—'}</td><td>{money(order.total||order.grand_total||order.amount)}</td><td>{order.status||'Hoàn thành'}</td></tr>)}</tbody></table></div>:<div className="home-empty">Chưa có hóa đơn. Đơn hàng mới sẽ xuất hiện tại đây.</div>}</section>
  </div>;
}

export default function App() {
  const [activeTab, setActiveTab] = useState('trangchu');
  const navigateToSection = section => {
    if (activeTab === 'banhang' && section.id !== 'banhang') {
      let hasDraft = false;
      try {
        const draft = JSON.parse(localStorage.getItem(posDraftKey) || 'null');
        hasDraft = Boolean(draft && (draft.cart?.length || draft.buyerName || draft.buyerPhone || Number(draft.redeemPoints || 0) > 0));
      } catch { localStorage.removeItem(posDraftKey); }
      if (hasDraft) {
        const keep = window.confirm('Bạn có muốn lưu đơn hàng này không?\
\
Chọn OK để lưu tiến trình và tiếp tục khi quay lại trang Thanh toán.\
Chọn Hủy để bỏ đơn đang làm.');
        if (!keep) localStorage.removeItem(posDraftKey);
      }
    }
    setActiveTab(section.id);
    setMenuOpen(false);
    if (section.id === 'thongke') refreshPeople().catch(error => setWorkspaceError(error.message));
  };
  const [currentUser, setCurrentUser] = useState(null);
  const posDraftKey = `pinkbook:pos-draft:${currentUser?.id || 'guest'}`;
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [workspaceError, setWorkspaceError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [books, setBooks] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [stock, setStock] = useState([]);
  const [locations, setLocations] = useState([]);

  const refreshPeople = async () => {
    const data = await request('/api/state');
    setCustomers(data.customers || []);
    setAccounts(data.users || []);
    setBooks(data.products || []);
    setInvoices(data.orders || []);
    setStock(data.stock || []);
    setLocations(data.locations || []);
    setEmployees((data.users || []).filter(user => user.role === 'employee'));
    return data;
  };

  // Kiểm tra session nhẹ thường xuyên; chỉ tải toàn bộ dữ liệu định kỳ/ khi quay lại tab.
  useEffect(() => {
    if (!currentUser) return undefined;
    let alive = true;
    let syncing = false;
    let verifying = false;
    const verifySession = async () => {
      if (verifying || document.visibilityState === 'hidden') return;
      verifying = true;
      try {
        const data = await request('/api/session');
        if (!alive) return;
        if (!data.user || data.user.id !== currentUser.id || !data.user.active) {
          setCurrentUser(null);
          setActiveTab('sach');
          setCustomers([]);
          setAccounts([]);
          setBooks([]);
          setInvoices([]);
          setEmployees([]);
          setAuthError('Tài khoản đã bị khóa hoặc phiên đăng nhập hết hạn. Vui lòng liên hệ quản lý.');
        }
        else if (data.user.version !== currentUser.version) {
          setCurrentUser(data.user);
        }
      } catch {
        // Không đăng xuất khi mạng tạm thời gián đoạn.
      } finally {
        verifying = false;
      }
    };
    const syncData = async () => {
      if (syncing || document.visibilityState === 'hidden') return;
      syncing = true;
      await verifySession();
      if (!alive) { syncing = false; return; }
      try {
        const data = await request('/api/state');
        if (!alive || !data.user || data.user.id !== currentUser.id) return;
        setCustomers(data.customers || []);
        setAccounts(data.users || []);
        setBooks(data.products || []);
        setInvoices(data.orders || []);
    setStock(data.stock || []);
    setLocations(data.locations || []);
        setEmployees((data.users || []).filter(user => user.role === 'employee'));
      } catch {
        // Giữ dữ liệu đang hiển thị khi mạng chập chờn; lần đồng bộ tiếp theo sẽ thử lại.
      } finally {
        syncing = false;
      }
    };
    const sessionTimer = window.setInterval(verifySession, 15000);
    const dataTimer = window.setInterval(syncData, 30000);
    window.addEventListener('focus', syncData);
    document.addEventListener('visibilitychange', syncData);
    return () => {
      alive = false;
      window.clearInterval(sessionTimer);
      window.clearInterval(dataTimer);
      window.removeEventListener('focus', syncData);
      document.removeEventListener('visibilitychange', syncData);
    };
  }, [currentUser?.id]);

  useEffect(() => {
    let alive = true;
    request('/api/state').then(data => {
      if (alive) {
        setCurrentUser(['owner', 'employee'].includes(data.user?.role) ? data.user : null);
        setCustomers(data.customers || []);
        setAccounts(data.users || []);
        setBooks(data.products || []);
        setInvoices(data.orders || []);
    setStock(data.stock || []);
    setLocations(data.locations || []);
        setEmployees((data.users || []).filter(user => user.role === 'employee'));
      }
    }).catch(error => {
      if (alive) setAuthError(error.message);
    }).finally(() => {
      if (alive) setLoading(false);
    });
    return () => { alive = false; };
  }, []);

  const logout = async () => {
    setSigningOut(true);
    setAuthError('');
    try {
      await request('/api/logout', { method: 'POST' });
      setCurrentUser(null);
      setActiveTab('sach');
      setMenuOpen(false);
      setBooks([]);
      setCustomers([]);
      setInvoices([]);
      setEmployees([]);
      setAccounts([]);
    } catch (error) {
      setWorkspaceError(error.message);
    } finally {
      setSigningOut(false);
    }
  };

  if (loading) return <div className="app-loading"><BookOpen size={32} /> Đang mở PinkBook…</div>;
  if (!currentUser) return <Login initialError={authError} onLogin={async user => { setCurrentUser(user); setAuthError(''); try { await refreshPeople(); } catch (error) { setAuthError(error.message); } }} />;

  const sectionPermission = { sach: 'products', banhang: 'orders', nhaphang: 'receiving', khachhang: 'customers', thongke: 'orders' };
  const demoSections = ['trangchu', 'sach', 'banhang', 'nhaphang', 'sokeo', 'chamcong'];
  const visibleSections = currentUser.demo
    ? sections.filter(section => demoSections.includes(section.id))
    : (currentUser.role === 'owner' ? sections.filter(section => section.id !== 'chamcong') : sections.filter(section => section.id !== 'nhanvien' && (!currentUser.demo || section.id !== 'matkhau'))).filter(section => section.id !== 'nhaphang' || currentUser.role === 'owner' || (currentUser.role === 'employee' && !currentUser.demo)).filter(section => section.id !== 'sokeo' || (currentUser.role === 'owner' || (currentUser.role === 'employee' && Array.isArray(currentUser.permissions) && ['products', 'inventory', 'receiving', 'shipping'].some(permission => currentUser.permissions.includes(permission))))).filter(section => currentUser.role !== 'employee' || section.id !== 'thongke').filter(section => currentUser.role !== 'employee' || section.id === 'nhaphang' || !sectionPermission[section.id] || (Array.isArray(currentUser.permissions) && currentUser.permissions.includes(sectionPermission[section.id])));
  const active = visibleSections.find(section => section.id === activeTab) || visibleSections[0];
  if (!active) return <div className="app-loading">Tài khoản chưa được cấp quyền. Vui lòng liên hệ quản lý. <button onClick={logout}>Đăng xuất</button></div>;
  const initials = currentUser.name?.trim().split(/\s+/).slice(-2).map(part => part[0]).join('').toUpperCase() || 'PB';
  const ActiveIcon = active.icon;

  return (
    <div className="app-shell">
      {menuOpen && <button className="mobile-scrim" aria-label="Đóng menu" onClick={() => setMenuOpen(false)} />}
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-top">
          <div className="brand"><div className="brand-mark"><BookOpen size={23} strokeWidth={2.2} /></div><div><strong>PinkBook</strong><small>MANAGER</small></div></div>
          <button className="mobile-close" aria-label="Đóng menu" onClick={() => setMenuOpen(false)}><X size={20} /></button>
        </div>
        <div className="nav-caption">KHÔNG GIAN LÀM VIỆC</div>
        <nav className="side-nav" aria-label="Điều hướng chính">
          {visibleSections.map(section => {
            const Icon = section.icon;
            return <button key={section.id} className={`nav-item ${activeTab === section.id ? 'is-active' : ''}`} aria-current={activeTab === section.id ? 'page' : undefined} onClick={() => navigateToSection(section)}><Icon size={19} strokeWidth={1.9} /><span>{section.label}</span>{activeTab === section.id && <ChevronRight size={16} className="nav-arrow" />}</button>;
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note"><BookOpen size={19} /><div><strong>Một ngày bán sách tốt</strong><span>bắt đầu từ một góc làm việc ngăn nắp.</span></div></div>
          <button className="logout-button" onClick={logout} disabled={signingOut}><LogOut size={18} /> {signingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}</button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-leading"><button className="menu-button" aria-label="Mở menu" onClick={() => setMenuOpen(true)}><Menu size={22} /></button><span>Không gian quản lý</span><ChevronRight size={15} /><strong>{active.label}</strong></div>
          <div className="user-chip"><div className="avatar">{initials}</div><div><strong>{currentUser.name}</strong><span>{currentUser.role === 'owner' ? 'Chủ cửa hàng / Quản lý' : 'Nhân viên'}</span></div></div>
        </header>
        <main className="main-content">
          <div className="page-heading"><div><span className="eyebrow">PINKBOOK / QUẢN LÝ</span><h1>{active.label}</h1><p>{active.description}</p></div><div className="heading-actions">{currentUser.role === 'owner' && <a className="primary backup-download" href="/api/backup/excel"><FileSpreadsheet size={17} /> Sao lưu Excel</a>}<div className="heading-icon"><ActiveIcon size={26} strokeWidth={1.8} /></div></div></div>
          {workspaceError && <div className="form-error workspace-error" role="alert">{workspaceError}</div>}
          {currentUser.demo && <div className="demo-banner">Bạn đang xem bản dùng thử nhân viên. Thao tác lưu dữ liệu và thanh toán được khóa; hãy đăng ký tài khoản để sử dụng thật.</div>}
          {active.id === 'trangchu' && <HomeWorkspace books={books} invoices={invoices} customers={customers} employees={employees} stock={stock} locations={locations} onNavigate={id => setActiveTab(id)} />}
          {active.id === 'sach' && <BookWorkspace user={currentUser} />}
          {active.id === 'banhang' && <SalesWorkspace demo={currentUser.demo} draftKey={posDraftKey} />}
          {active.id === 'nhaphang' && <ReceivingWorkspace demo={currentUser.demo} />}
          {active.id === 'sokeo' && <ShelfWorkspace user={currentUser} />}
          {active.id === 'khachhang' && <QuanLyKhachHang customers={customers} refreshPeople={refreshPeople} request={request} canManage={!currentUser.demo} />}
          {active.id === 'nhanvien' && <><AccountApproval accounts={accounts} refreshPeople={refreshPeople} request={request} /><StaffWorkspace /></>}
          {active.id === 'chamcong' && <StaffWorkspace self currentUser={currentUser} demo={currentUser.demo} />}
          {active.id === 'thongke' && <ThongKe books={books} invoices={invoices} customers={customers} employees={employees} />}
          {active.id === 'matkhau' && <ChangePassword onChanged={() => { setCurrentUser(null); setActiveTab('sach'); setAuthError('Đã đổi mật khẩu. Vui lòng đăng nhập lại.'); }} />}
        </main>
      </div>
    </div>
  );
}
