import React, { useEffect, useMemo, useState } from 'react';
import { api, moneyText } from './store_api.js';

const empty = { sku: '', name: '', category_id: '', author: '', publisher: '', description: '', image: '', price: '' };
const authorOf = book => book.specs?.author || book.specs?.['Tác giả'] || '';
const publisherOf = book => book.specs?.publisher || book.specs?.['Nhà xuất bản'] || '';
export default function BookWorkspace({ user }) {
  const [data, setData] = useState({ products: [], categories: [], locations: [], stock: [] });
  const [tab, setTab] = useState('list');
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [authorFilter, setAuthorFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [publisherFilter, setPublisherFilter] = useState('all');
  const [shelfFilter, setShelfFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name');
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(empty);
  const [newCategory, setNewCategory] = useState('');
  const [receipt, setReceipt] = useState({ product_id: '', quantity: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = async () => setData(await api('/api/state'));
  useEffect(() => { load().catch(e => setError(e.message)); }, []);
  const perform = async fn => { setError(''); setNotice(''); try { await fn(); await load(); } catch (e) { setError(e.message); } };
  const categories = data.categories || [], books = data.products || [];
  const authors = useMemo(() => [...new Set(books.map(authorOf).map(value => String(value).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')), [books]);
  const publishers = useMemo(() => [...new Set(books.map(publisherOf).map(value => String(value).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')), [books]);
  const locations = data.locations || [];
  const stockFor = id => (data.stock || []).filter(row => Number(row.product_id) === Number(id) && Number(row.quantity) > 0).map(row => ({ ...row, location: locations.find(location => Number(location.id) === Number(row.location_id)) }));
  const shown = useMemo(() => books.filter(b => {
    const matchesCategory = category === 'all' || String(b.category_id) === category;
    const matchesAuthor = authorFilter === 'all' || authorOf(b) === authorFilter;
    const matchesStock = stockFilter === 'all' || (stockFilter === 'available' ? Number(b.available) > 0 : Number(b.available) <= 0);
    const matchesPublisher = publisherFilter === 'all' || publisherOf(b) === publisherFilter;
    const matchesShelf = shelfFilter === 'all' || stockFor(b.id).some(row => String(row.location_id) === shelfFilter);
    const matchesQuery = `${b.sku} ${b.name} ${authorOf(b)} ${publisherOf(b)}`.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi'));
    return matchesCategory && matchesAuthor && matchesStock && matchesPublisher && matchesShelf && matchesQuery;
  }).sort((a, b) => sortBy === 'price-asc' ? Number(a.price) - Number(b.price) : sortBy === 'price-desc' ? Number(b.price) - Number(a.price) : sortBy === 'stock-desc' ? Number(b.available) - Number(a.available) : String(a.name).localeCompare(String(b.name), 'vi')), [books, category, authorFilter, stockFilter, publisherFilter, shelfFilter, query, sortBy, data.stock, data.locations]);
  const resetFilters = () => { setCategory('all'); setAuthorFilter('all'); setStockFilter('all'); setPublisherFilter('all'); setShelfFilter('all'); setQuery(''); setSortBy('name'); };
  const edit = b => { setForm({ id: b.id, sku: b.sku, name: b.name, category_id: b.category_id, author: authorOf(b), publisher: publisherOf(b), description: b.description, image: b.image, price: String(b.price) }); setTab('edit'); };
  const save = e => { e.preventDefault(); perform(async () => { const body = { id: form.id, sku: form.sku, name: form.name, category_id: Number(form.category_id), description: form.description, image: form.image, specs: { ...(books.find(book => book.id === form.id)?.specs || {}), author: form.author, publisher: form.publisher } }; const result = await api('/api/action/product.save', body); if (user.role === 'owner') await api('/api/action/price.save', { id: result.id, price: Number(form.price) }); setForm(empty); setTab('list'); setNotice('Đã lưu sách. Tồn kho được tính tự động từ nhập hàng và bán hàng.'); }); };
  const addCategory = e => { e.preventDefault(); perform(async () => { await api('/api/action/category.save', { name: newCategory, attributes: [] }); setNewCategory(''); setNotice('Đã thêm thể loại.'); }); };
  return <div className="work-card">
    <div className="work-toolbar"><h2>Danh mục sách</h2><div><button className={tab === 'list' ? 'chosen' : ''} onClick={() => setTab('list')}>Xem sách</button><button className={tab === 'edit' ? 'chosen' : ''} onClick={() => { setForm(empty); setTab('edit'); }}>Thêm sách</button></div></div>
    {error && <div className="form-error">{error}</div>}{notice && <div className="form-success">{notice}</div>}
    {tab === 'list' ? <>
      <div className="book-filter-panel">
        <div className="book-filter-search"><input className="work-search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm tên, mã sách, tác giả hoặc nhà xuất bản..." aria-label="Tìm sách" /><span>{shown.length} / {books.length} đầu sách</span></div>
        <div className="book-filter-controls">
          <label>Thể loại<select value={category} onChange={e => setCategory(e.target.value)}><option value="all">Tất cả thể loại</option>{categories.filter(c => c.active).map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}</select></label>
          <label>Nhà xuất bản<select value={publisherFilter} onChange={e => setPublisherFilter(e.target.value)}><option value="all">Tất cả nhà xuất bản</option>{publishers.map(name => <option key={name} value={name}>{name}</option>)}</select></label>
          <label>Kệ sách<select value={shelfFilter} onChange={e => setShelfFilter(e.target.value)}><option value="all">Tất cả kệ</option>{locations.filter(l => l.active).map(location => <option key={location.id} value={String(location.id)}>{location.name}</option>)}</select></label>
          <label>Tác giả<select value={authorFilter} onChange={e => setAuthorFilter(e.target.value)}><option value="all">Tất cả tác giả</option>{authors.map(author => <option key={author} value={author}>{author}</option>)}</select></label>
          <label>Tình trạng kho<select value={stockFilter} onChange={e => setStockFilter(e.target.value)}><option value="all">Tất cả</option><option value="available">Còn hàng</option><option value="out">Hết hàng</option></select></label>
          <label>Sắp xếp<select value={sortBy} onChange={e => setSortBy(e.target.value)}><option value="name">Tên A–Z</option><option value="price-asc">Giá tăng dần</option><option value="price-desc">Giá giảm dần</option><option value="stock-desc">Tồn kho nhiều nhất</option></select></label>
          <button type="button" className="book-filter-reset" onClick={resetFilters}>Xóa bộ lọc</button>
        </div>
      </div>
      <div className="book-table-wrap"><table className="book-table"><thead><tr><th>Mã sách</th><th>Tên sách</th><th>Tác giả</th><th>Nhà xuất bản</th><th>Thể loại</th><th>Giá bán</th><th>Tồn kho</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>
        {shown.map(b => <tr key={b.id}><td className="book-code">{b.sku}</td><td><button type="button" className="book-name-link" onClick={() => setSelected(b)}>{b.name}</button></td><td>{authorOf(b) || '—'}</td><td>{publisherOf(b) || '—'}</td><td>{b.category || '—'}</td><td className="book-price">{moneyText(b.price)}</td><td>{b.actual ?? 0}</td><td><span className={Number(b.available) > 0 ? 'book-stock-in' : 'book-stock-out'}>{Number(b.available) > 0 ? 'Còn hàng' : 'Hết hàng'}</span></td><td><button type="button" className="book-edit-button" onClick={() => edit(b)}>Sửa</button></td></tr>)}
        {shown.length === 0 && <tr><td colSpan="9" className="book-table-empty">Không tìm thấy sách phù hợp với bộ lọc.</td></tr>}
      </tbody></table></div>
    </> : <><form className="work-form" onSubmit={save}><label>Mã sách<input required value={form.sku} onChange={e => setForm({ ...form, sku: e.target.value })} /></label><label>Tên sách<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label><label>Thể loại<select required value={form.category_id} onChange={e => setForm({ ...form, category_id: e.target.value })}><option value="">Chọn thể loại</option>{categories.filter(c => c.active).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Tác giả<input value={form.author} onChange={e => setForm({ ...form, author: e.target.value })} /></label><label>Nhà xuất bản<input list="pinkbook-publishers" value={form.publisher} onChange={e => setForm({ ...form, publisher: e.target.value })} placeholder="Nhập tên nhà xuất bản" /><datalist id="pinkbook-publishers">{publishers.map(name => <option key={name} value={name} />)}</datalist></label>{user.role === 'owner' && <label>Giá bán (VNĐ)<input type="number" min="0" required value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} /></label>}<label>Ảnh bìa (URL http/https)<input type="url" value={form.image} onChange={e => setForm({ ...form, image: e.target.value })} /></label><label className="wide">Mô tả<textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label><div className="wide stock-note">Tồn kho hiện tại: {form.id ? books.find(b => b.id === form.id)?.actual || 0 : 0} cuốn. Số này tự cập nhật qua Nhập hàng và Bán hàng.</div><button className="primary" type="submit">Lưu thông tin sách</button></form>{user.role === 'owner' && <><form className="inline-form" onSubmit={addCategory}><label>Thêm thể loại mới<input required value={newCategory} onChange={e => setNewCategory(e.target.value)} placeholder="Ví dụ: Truyện tranh" /></label><button type="submit">Thêm thể loại</button></form><form className="inline-form" onSubmit={e => { e.preventDefault(); perform(async () => { const r = await api('/api/action/stock.receive', { product_id: Number(receipt.product_id), quantity: Number(receipt.quantity) }); setNotice(r.message); setReceipt({ product_id: '', quantity: '' }); }); }}><label>Nhập sách vào kho<select required value={receipt.product_id} onChange={e => setReceipt({ ...receipt, product_id: e.target.value })}><option value="">Chọn sách</option>{books.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label><label>Số lượng nhập<input required type="number" min="1" value={receipt.quantity} onChange={e => setReceipt({ ...receipt, quantity: e.target.value })} /></label><button type="submit">Ghi nhận nhập kho</button></form></>}</>}
    {selected && <div className="detail-backdrop" onClick={() => setSelected(null)}><div className="detail-modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setSelected(null)}>Đóng ×</button>{selected.image ? <img src={selected.image} alt={`Bìa ${selected.name}`} /> : <div className="book-placeholder">📖</div>}<div><small>{selected.category} · {selected.sku}</small><h2>{selected.name}</h2><p>Tác giả: {authorOf(selected) || 'Chưa cập nhật'}</p><p>Nhà xuất bản: {publisherOf(selected) || 'Chưa cập nhật'}</p><p>{selected.description || 'Chưa có mô tả.'}</p><strong>{moneyText(selected.price)}</strong><p>Tồn kho: {selected.actual} cuốn · Có thể bán: {selected.available} cuốn</p><div className="book-shelf-list"><strong>Vị trí trên các kệ</strong>{stockFor(selected.id).length ? stockFor(selected.id).map(row => <span key={row.location_id}>{row.location?.name || `Kệ #${row.location_id}`}: <b>{row.quantity} cuốn</b></span>) : <span>Chưa xếp sách lên kệ nào.</span>}</div><button className="primary" onClick={() => { edit(selected); setSelected(null); }}>Chỉnh sửa</button></div></div></div>}
  </div>;
}
