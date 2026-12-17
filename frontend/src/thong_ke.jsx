
import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  TrendingUp,
  Package,
  Users,
  UserCheck,
  ShoppingCart,
  Wallet,
  BookOpen,
  Award,
  AlertTriangle
} from 'lucide-react';

const formatMoney = (value) =>
  new Intl.NumberFormat('vi-VN').format(value || 0) + 'đ';

const getValue = (object, keys, fallback = 0) => {
  for (const key of keys) {
    if (object?.[key] !== undefined && object?.[key] !== null) {
      return object[key];
    }
  }
  return fallback;
};

const isCancelled = (invoice) => {
  const status = String(
    getValue(invoice, ['status', 'trangThai'], '')
  ).toLowerCase();

  return status.includes('hủy') || status.includes('cancel');
};

const getInvoiceTotal = (invoice) =>
  Number(getValue(invoice, [
    'total',
    'tongTien',
    'totalAmount',
    'amount',
    'thanhTien'
  ], 0)) || 0;

const getBookStock = (book) =>
  Number(getValue(book, [
    'actual',
    'quantity',
    'stock',
    'soLuongTon',
    'tonKho',
    'soLuong'
  ], 0)) || 0;

const getDate = (object) => {
  const value = getValue(object, [
    'created_at',
    'createdAt',
    'date',
    'ngayTao',
    'invoiceDate',
    'ngayBan'
  ], null);

  if (!value) return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

function StatCard({ title, value, description, icon: Icon }) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-[#f7d6de] shadow-sm">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-sm text-gray-500">{title}</p>
          <h3 className="text-2xl font-bold text-[#d81b60] mt-2">
            {value}
          </h3>
          <p className="text-xs text-gray-400 mt-2">{description}</p>
        </div>
        <div className="bg-[#fff0f3] p-3 rounded-xl">
          <Icon size={25} className="text-[#ff5e83]" />
        </div>
      </div>
    </div>
  );
}

function EmptyData({ message }) {
  return (
    <div className="text-center py-12 bg-white rounded-2xl border border-[#f7d6de]">
      <BarChart3 size={40} className="mx-auto text-[#ff9bb2] mb-3" />
      <p className="text-gray-500">{message}</p>
    </div>
  );
}

function PieChart({ title, items, formatter = value => value.toLocaleString('vi-VN') }) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const colors = ['#f05b87', '#f5a0b7', '#f6c66b', '#8fc8ad', '#9aa8df', '#c4a1d8', '#e58c72'];
  let cursor = 0;
  const stops = items.map((item, index) => {
    const start = cursor;
    cursor += total ? item.value / total * 100 : 0;
    return `${colors[index % colors.length]} ${start}% ${cursor}%`;
  });
  return <section className="bg-white p-5 rounded-2xl border border-[#f7d6de]">
    <h3 className="font-bold text-gray-700 mb-4">{title}</h3>
    {!total ? <EmptyData message="Chưa có dữ liệu để vẽ biểu đồ." /> : <div className="pie-chart-layout">
      <div className="pie-chart" style={{ background: `conic-gradient(${stops.join(', ')})` }}><div className="pie-chart-hole"><strong>{total.toLocaleString('vi-VN')}</strong><span>Tổng</span></div></div>
      <div className="pie-legend">{items.filter(item => item.value > 0).map((item, index) => <div className="pie-legend-row" key={item.label}><span className="pie-dot" style={{ background: colors[items.indexOf(item) % colors.length] }} /><span>{item.label}</span><strong>{formatter(item.value)}</strong><small>{Math.round(item.value / total * 100)}%</small></div>)}</div>
    </div>}
  </section>;
}

export default function ThongKe({
  books = [],
  invoices = [],
  customers = [],
  employees = []
}) {
  const [subTab, setSubTab] = useState('banhang');
  const [period, setPeriod] = useState('day');
  const [anchorDate, setAnchorDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  });

  const validInvoices = useMemo(
    () => invoices.filter(invoice => !isCancelled(invoice)),
    [invoices]
  );

  const now = new Date();

  const monthlyInvoices = validInvoices.filter(invoice => {
    const date = getDate(invoice);
    return date &&
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear();
  });

  const monthlyRevenue = monthlyInvoices.reduce(
    (sum, invoice) => sum + getInvoiceTotal(invoice), 0
  );

  const totalRevenue = validInvoices.reduce(
    (sum, invoice) => sum + getInvoiceTotal(invoice), 0
  );

  const cancelledInvoices = invoices.filter(isCancelled);
  const paidInvoices = invoices.filter(invoice => invoice.paid === true || invoice.status === 'completed');
  const waitingInvoices = invoices.filter(invoice => !isCancelled(invoice) && !paidInvoices.includes(invoice));
  const invoiceStatusSlices = [
    { label: 'Đã thanh toán', value: paidInvoices.length },
    { label: 'Chưa hoàn tất', value: waitingInvoices.length },
    { label: 'Đã hủy', value: cancelledInvoices.length }
  ];
  const revenueByCategory = (() => {
    const totals = new Map();
    const byId = new Map(books.map(book => [Number(book.id), book]));
    validInvoices.forEach(invoice => (invoice.lines || []).forEach(line => {
      const book = byId.get(Number(line.product_id));
      const category = book?.category || 'Khác';
      const amount = Number(line.price || book?.price || 0) * Number(line.quantity || 0);
      totals.set(category, (totals.get(category) || 0) + amount);
    }));
    return [...totals.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 7);
  })();

  const totalBooks = books.reduce(
    (sum, book) => sum + getBookStock(book), 0
  );

  const lowStockBooks = books.filter(
    book => getBookStock(book) <= 5
  );

  const newCustomers = customers.filter(customer => {
    const date = getDate(customer);
    return date &&
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear();
  });

  const tabs = [
    { id: 'banhang', label: 'Bán hàng', icon: ShoppingCart },
    { id: 'kho', label: 'Kho sách', icon: Package },
    { id: 'khachhang', label: 'Khách hàng', icon: Users },
  ];

  const tabClass = (id) =>
    `flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition ${
      subTab === id
        ? 'bg-[#ff5e83] text-white shadow-sm'
        : 'bg-[#fff0f3] text-[#d81b60] hover:bg-[#ffe0e8]'
    }`;

  return (
    <div className="space-y-6">

      {/* TIÊU ĐỀ */}
      <div className="bg-white p-5 rounded-2xl border border-[#f7d6de]">
        <div className="flex items-center gap-3 mb-5">
          <div className="bg-[#fff0f3] p-3 rounded-xl">
            <BarChart3 className="text-[#d81b60]" size={27} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#d81b60]">
              Báo Cáo & Thống Kê
            </h2>
            <p className="text-sm text-gray-500">
              Theo dõi tình hình hoạt động của cửa hàng sách
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {tabs.map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setSubTab(tab.id)}
                className={tabClass(tab.id)}
              >
                <Icon size={17} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* THỐNG KÊ BÁN HÀNG */}
      {subTab === 'banhang' && (
        <div className="space-y-5">
          <h3 className="font-bold text-lg text-gray-700">
            Tổng quan bán hàng
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              title="Doanh thu tháng này"
              value={formatMoney(monthlyRevenue)}
              description="Doanh thu trong tháng hiện tại"
              icon={Wallet}
            />
            <StatCard
              title="Tổng doanh thu"
              value={formatMoney(totalRevenue)}
              description="Tất cả hóa đơn hợp lệ"
              icon={TrendingUp}
            />
            <StatCard
              title="Số hóa đơn"
              value={validInvoices.length}
              description="Không tính hóa đơn đã hủy"
              icon={ShoppingCart}
            />
            <StatCard
              title="Hóa đơn tháng này"
              value={monthlyInvoices.length}
              description="Số đơn trong tháng hiện tại"
              icon={BarChart3}
            />
          </div>

          <section className="bg-white p-5 rounded-2xl border border-[#f7d6de] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="font-bold text-gray-700">Doanh thu theo thời gian</h3><p className="text-sm text-gray-500">Chỉ tính đơn đã thanh toán hoặc hoàn thành; không tính đơn hủy.</p></div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Chọn chu kỳ thống kê">
                {[['day','Theo ngày'],['week','Theo tuần'],['month','Theo tháng']].map(([key,label]) =>
                  <button key={key} type="button" onClick={() => setPeriod(key)} className={`px-3 py-2 rounded-xl text-sm font-semibold ${period===key?'bg-[#ff5e83] text-white':'bg-[#fff0f3] text-[#d81b60]'}`}>{label}</button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <label className="text-sm text-gray-600">Mốc thời gian
                <input type="date" value={anchorDate} max={new Date().toLocaleDateString('en-CA')} onChange={event => setAnchorDate(event.target.value)} className="block mt-1 rounded-lg border border-[#f3cbd6] px-3 py-2 text-gray-700" />
              </label>
              <p className="text-xs text-gray-400">{period==='day'?'14 ngày kết thúc tại ngày đã chọn':period==='week'?'8 tuần kết thúc tại tuần đã chọn':'12 tháng kết thúc tại tháng đã chọn'}</p>
            </div>
            {(() => {
              const anchor = new Date(`${anchorDate}T12:00:00`);
              const pad = n => String(n).padStart(2,'0');
              const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
              const monday = d => { const x=new Date(d); x.setDate(x.getDate()-((x.getDay()+6)%7)); x.setHours(12,0,0,0); return x; };
              let buckets=[];
              if(period==='day') {
                const first=new Date(anchor); first.setDate(first.getDate()-13);
                for(let i=0;i<14;i++){const d=new Date(first);d.setDate(d.getDate()+i);buckets.push({key:keyOf(d),label:`${pad(d.getDate())}/${pad(d.getMonth()+1)}`,revenue:0,count:0});}
              } else if(period==='week') {
                const first=monday(anchor); first.setDate(first.getDate()-49);
                for(let i=0;i<8;i++){const d=new Date(first);d.setDate(d.getDate()+i*7);buckets.push({key:keyOf(d),label:`Tuần ${pad(d.getDate())}/${pad(d.getMonth()+1)}`,revenue:0,count:0});}
              } else {
                const first=new Date(anchor.getFullYear(),anchor.getMonth()-11,1,12);
                for(let i=0;i<12;i++){const d=new Date(first.getFullYear(),first.getMonth()+i,1,12);buckets.push({key:`${d.getFullYear()}-${pad(d.getMonth()+1)}`,label:`${pad(d.getMonth()+1)}/${d.getFullYear()}`,revenue:0,count:0});}
              }
              const completed=validInvoices.filter(order=>order.paid===true || String(order.status||'').toLowerCase()==='completed');
              completed.forEach(order=>{
                const raw=order.completed_at||order.completedAt||order.created_at||order.createdAt||order.date;
                if(!raw)return;
                const date=new Date(raw);
                if(Number.isNaN(date.getTime()))return;
                const key=period==='month'? `${date.getFullYear()}-${pad(date.getMonth()+1)}` : period==='week'?keyOf(monday(date)):keyOf(date);
                const bucket=buckets.find(item=>item.key===key);
                if(bucket){bucket.revenue+=getInvoiceTotal(order);bucket.count+=1;}
              });
              const total=buckets.reduce((sum,item)=>sum+item.revenue,0);
              const count=buckets.reduce((sum,item)=>sum+item.count,0);
              const max=Math.max(1,...buckets.map(item=>item.revenue));
              return <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#fff6f8] p-4"><p className="text-sm text-gray-500">Doanh thu trong kỳ hiển thị</p><strong className="block mt-1 text-xl text-[#d81b60]">{formatMoney(total)}</strong></div>
                  <div className="rounded-xl bg-[#fff6f8] p-4"><p className="text-sm text-gray-500">Đơn hoàn thành trong kỳ</p><strong className="block mt-1 text-xl text-[#d81b60]">{count.toLocaleString('vi-VN')}</strong></div>
                </div>
                {count===0 ? <EmptyData message="Chưa có đơn hàng hoàn thành trong khoảng thời gian này." /> :
                  <div className="overflow-x-auto"><div className="flex items-end gap-2 min-w-[620px] h-56 border-b border-l border-[#f3dce2] px-2 pt-3">
                    {buckets.map(item=><div key={item.key} className="flex-1 h-full flex flex-col justify-end items-center gap-2 min-w-0">
                      <span className="text-[10px] text-gray-500 whitespace-nowrap">{item.revenue?formatMoney(item.revenue):''}</span>
                      <div title={`${item.label}: ${formatMoney(item.revenue)} · ${item.count} đơn`} className="w-full max-w-12 rounded-t-md bg-[#ff8eaa] hover:bg-[#e85b82] transition-colors" style={{height:`${item.revenue?Math.max(4,item.revenue/max*145):0}px`}} />
                      <span className="text-[10px] text-gray-500 whitespace-nowrap">{item.label}</span>
                    </div>)}
                  </div></div>}
              </>;
            })()}
          </section>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <PieChart title="Tỷ lệ trạng thái hóa đơn" items={invoiceStatusSlices} />
            <PieChart title="Cơ cấu doanh thu theo thể loại sách" items={revenueByCategory} formatter={formatMoney} />
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#f7d6de]">
            <h3 className="font-bold text-gray-700 mb-4">
              Danh sách hóa đơn gần đây
            </h3>

            {validInvoices.length === 0 ? (
              <EmptyData message="Chưa có dữ liệu bán hàng." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#fff0f3] text-[#d81b60]">
                    <tr>
                      <th className="p-3">Mã hóa đơn</th>
                      <th className="p-3">Khách hàng</th>
                      <th className="p-3">Ngày bán</th>
                      <th className="p-3 text-right">Tổng tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {validInvoices.slice(-8).reverse().map((invoice, index) => (
                      <tr key={invoice.id || invoice.maHD || index}
                        className="border-b border-gray-100">
                        <td className="p-3">
                          {getValue(invoice, ['id', 'maHD', 'invoiceId'], '---')}
                        </td>
                        <td className="p-3">
                          <div>{getValue(invoice, ['customer_name', 'customerName', 'tenKhachHang'], 'Khách lẻ')}</div><span className="text-xs text-gray-400">{getValue(invoice, ['customer_type'], 'Khách lẻ')}</span>
                        </td>
                        <td className="p-3">
                          {getDate(invoice)?.toLocaleDateString('vi-VN') || '---'}
                        </td>
                        <td className="p-3 text-right font-semibold text-[#d81b60]">
                          {formatMoney(getInvoiceTotal(invoice))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* THỐNG KÊ KHO SÁCH */}
      {subTab === 'kho' && (
        <div className="space-y-5">
          <h3 className="font-bold text-lg text-gray-700">
            Tổng quan kho sách
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <StatCard
              title="Số đầu sách"
              value={books.length}
              description="Tổng số loại sách"
              icon={BookOpen}
            />
            <StatCard
              title="Tổng sách tồn kho"
              value={totalBooks.toLocaleString('vi-VN')}
              description="Tổng số lượng sách còn lại"
              icon={Package}
            />
            <StatCard
              title="Sách sắp hết"
              value={lowStockBooks.length}
              description="Sách còn không quá 5 cuốn"
              icon={AlertTriangle}
            />
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#f7d6de]">
            <h3 className="font-bold text-gray-700 mb-4">
              Chi tiết tồn kho
            </h3>

            {books.length === 0 ? (
              <EmptyData message="Chưa có dữ liệu kho sách." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#fff0f3] text-[#d81b60]">
                    <tr>
                      <th className="p-3">Tên sách</th>
                      <th className="p-3">Mã sách</th>
                      <th className="p-3 text-center">Số lượng tồn</th>
                      <th className="p-3 text-center">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {books.map((book, index) => {
                      const stock = getBookStock(book);
                      return (
                        <tr key={book.id || book.maSach || index}
                          className="border-b border-gray-100">
                          <td className="p-3 font-medium">
                            {getValue(book, ['name', 'tenSach', 'title'], 'Chưa có tên')}
                          </td>
                          <td className="p-3">
                            {getValue(book, ['id', 'maSach'], '---')}
                          </td>
                          <td className="p-3 text-center">{stock}</td>
                          <td className="p-3 text-center">
                            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                              stock <= 5
                                ? 'bg-red-100 text-red-600'
                                : 'bg-green-100 text-green-600'
                            }`}>
                              {stock <= 5 ? 'Sắp hết hàng' : 'Còn hàng'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* THỐNG KÊ KHÁCH HÀNG */}
      {subTab === 'khachhang' && (
        <div className="space-y-5">
          <h3 className="font-bold text-lg text-gray-700">
            Tổng quan khách hàng
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <StatCard
              title="Tổng khách hàng"
              value={customers.length}
              description="Số khách hàng trong hệ thống"
              icon={Users}
            />
            <StatCard
              title="Khách hàng mới"
              value={newCustomers.length}
              description="Khách đăng ký trong tháng này"
              icon={UserCheck}
            />
            <StatCard
              title="Tổng điểm tích lũy"
              value={customers.reduce((sum, customer) =>
                sum + Number(getValue(customer, ['points', 'diem'], 0) || 0), 0
              ).toLocaleString('vi-VN')}
              description="Điểm của tất cả khách hàng"
              icon={Award}
            />
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#f7d6de]">
            <h3 className="font-bold text-gray-700 mb-4">
              Danh sách khách hàng
            </h3>

            {customers.length === 0 ? (
              <EmptyData message="Chưa có dữ liệu khách hàng." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#fff0f3] text-[#d81b60]">
                    <tr>
                      <th className="p-3">Mã khách hàng</th>
                      <th className="p-3">Họ tên</th>
                      <th className="p-3">Số điện thoại</th>
                      <th className="p-3 text-center">Điểm tích lũy</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((customer, index) => (
                      <tr key={customer.id || index}
                        className="border-b border-gray-100">
                        <td className="p-3">
                          {getValue(customer, ['id', 'maKH'], '---')}
                        </td>
                        <td className="p-3 font-medium">
                          {getValue(customer, ['name', 'ten'], '---')}
                        </td>
                        <td className="p-3">
                          {getValue(customer, ['phone', 'sdt'], '---')}
                        </td>
                        <td className="p-3 text-center font-semibold text-[#d81b60]">
                          {getValue(customer, ['points', 'diem'], 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* THỐNG KÊ NHÂN VIÊN */}
      {subTab === 'nhanvien' && (
        <div className="space-y-5">
          <h3 className="font-bold text-lg text-gray-700">
            Tổng quan nhân viên
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <StatCard
              title="Tổng nhân viên"
              value={employees.length}
              description="Số nhân viên trong hệ thống"
              icon={Users}
            />
            <StatCard
              title="Hóa đơn đã xử lý"
              value={validInvoices.length}
              description="Tổng hóa đơn bán hàng hợp lệ"
              icon={ShoppingCart}
            />
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#f7d6de]">
            <h3 className="font-bold text-gray-700 mb-4">
              Danh sách nhân viên
            </h3>

            {employees.length === 0 ? (
              <EmptyData message="Chưa có dữ liệu nhân viên." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#fff0f3] text-[#d81b60]">
                    <tr>
                      <th className="p-3">Mã nhân viên</th>
                      <th className="p-3">Họ tên</th>
                      <th className="p-3">Chức vụ</th>
                      <th className="p-3">Số điện thoại</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employees.map((employee, index) => (
                      <tr key={employee.id || employee.maNV || index}
                        className="border-b border-gray-100">
                        <td className="p-3">
                          {getValue(employee, ['id', 'maNV'], '---')}
                        </td>
                        <td className="p-3 font-medium">
                          {getValue(employee, ['name', 'ten', 'hoTen'], '---')}
                        </td>
                        <td className="p-3">
                          {getValue(employee, ['position', 'chucVu'], '---')}
                        </td>
                        <td className="p-3">
                          {getValue(employee, ['phone', 'sdt'], '---')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
