import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { createApp } from '../server/app.js';
import { openDb } from '../server/db.js';
import { initialize } from '../server/seed.js';

test('Node 22 chạy được đăng ký nhân viên, quản lý khách hàng và đăng xuất', { timeout: 60_000 }, async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'pinkbook-node22-'));
  const db = await openDb({ dir: join(dataDir, 'db') });
  let server;

  try {
    const password = 'PinkBook-Test-22!';
    await initialize(db, { password, credentialDir: null, demo: false });

    const app = createApp(db);
    server = await new Promise((resolve, reject) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
      instance.once('error', reject);
    });

    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const mutationHeaders = {
      'Content-Type': 'application/json'
    };

    const healthResponse = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthResponse.status, 200);
    assert.deepEqual(await healthResponse.json(), { ok: true });

    const loginResponse = await fetch(`${baseUrl}/api/login`, {
      method: 'POST',
      headers: mutationHeaders,
      body: JSON.stringify({ phone: '0901234567', password })
    });
    assert.equal(loginResponse.status, 200);
    const loginData = await loginResponse.json();
    assert.equal(loginData.user.role, 'owner');

    const cookie = loginResponse.headers.get('set-cookie')?.split(';')[0];
    assert.match(cookie || '', /^session=/);

    const registered = await fetch(`${baseUrl}/api/register`, {
      method: 'POST', headers: mutationHeaders,
      body: JSON.stringify({ name: 'Nhân viên thử', phone: '0912345678', password: 'Employee-Test-22!' })
    });
    assert.equal(registered.status, 200);
    const beforeApproval = await fetch(`${baseUrl}/api/login`, {
      method: 'POST', headers: mutationHeaders,
      body: JSON.stringify({ phone: '0912345678', password: 'Employee-Test-22!' })
    });
    assert.equal(beforeApproval.status, 403);

    let ownerState = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: cookie } })).json();
    const employee = ownerState.users.find(user => user.phone === '0912345678');
    assert.equal(employee.role, 'employee');
    assert.equal(employee.active, false);
    const approval = await fetch(`${baseUrl}/api/action/user.active`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: cookie },
      body: JSON.stringify({ id: employee.id, version: employee.version, active: true, reason: 'Duyệt thử nghiệm' })
    });
    assert.equal(approval.status, 200);
    const employeeLogin = await fetch(`${baseUrl}/api/login`, {
      method: 'POST', headers: mutationHeaders,
      body: JSON.stringify({ phone: '0912345678', password: 'Employee-Test-22!' })
    });
    assert.equal(employeeLogin.status, 200);
    const employeeData = await employeeLogin.json();
    assert.equal(employeeData.user.role, 'employee');
    assert.deepEqual(employeeData.user.permissions, ['products', 'orders', 'customers']);
    const employeeCookie = employeeLogin.headers.get('set-cookie')?.split(';')[0];
    const missingJsonType = await fetch(`${baseUrl}/api/logout`, { method: 'POST', headers: { Cookie: employeeCookie }, body: '{}' });
    assert.equal(missingJsonType.status, 415);
    const foreignOrigin = await fetch(`${baseUrl}/api/logout`, { method: 'POST', headers: { ...mutationHeaders, Cookie: employeeCookie, Origin: 'https://attacker.example' }, body: '{}' });
    assert.equal(foreignOrigin.status, 403);

    const workDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
    const assigned = await fetch(`${baseUrl}/api/action/shift.assign`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: cookie },
      body: JSON.stringify({ employee_id: employee.id, work_date: workDate, shift: 'full', starts_at: '00:00', ends_at: '23:59' })
    });
    assert.equal(assigned.status, 200);
    const assignment = await assigned.json();
    const employeeSchedule = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: employeeCookie } })).json();
    assert.equal(employeeSchedule.work_shifts.length, 1);
    assert.equal(employeeSchedule.work_shifts[0].task, 'Ca làm việc tại cửa hàng');
    const monthly = await fetch(`${baseUrl}/api/shifts?month=${workDate.slice(0,7)}&employee_id=${employee.id}`, { headers: { Cookie: employeeCookie } });
    assert.equal(monthly.status, 200);
    assert.equal((await monthly.json()).length, 1);
    const clocked = await fetch(`${baseUrl}/api/action/shift.clock`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: employeeCookie },
      body: JSON.stringify({ id: assignment.id })
    });
    assert.equal(clocked.status, 200);
    const visibleToOwner = await (await fetch(`${baseUrl}/api/shifts?month=${workDate.slice(0,7)}&employee_id=${employee.id}`, { headers: { Cookie: cookie } })).json();
    assert.ok(visibleToOwner[0].check_in);
    const excelResponse = await fetch(`${baseUrl}/api/backup/excel`, { headers: { Cookie: cookie } });
    assert.equal(excelResponse.status, 200);
    assert.match(excelResponse.headers.get('content-type') || '', /application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet/);
    assert.match(excelResponse.headers.get('content-disposition') || '', /filename="pinkbook-backup-\d{4}-\d{2}-\d{2}\.xlsx"/);
    const excel = Buffer.from(await excelResponse.arrayBuffer());
    assert.equal(excel.subarray(0, 4).toString('hex'), '504b0304', 'Tệp xuất phải là ZIP container của workbook XLSX');

    const secondEmployee = await fetch(`${baseUrl}/api/action/user.save`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: cookie },
      body: JSON.stringify({ name: 'Nhân viên tự chấm', phone: '0912345679', password: 'Employee-Second-22!' })
    });
    assert.equal(secondEmployee.status, 200);
    const secondId = (await secondEmployee.json()).id;
    const secondLogin = await fetch(`${baseUrl}/api/login`, {
      method: 'POST', headers: mutationHeaders,
      body: JSON.stringify({ phone: '0912345679', password: 'Employee-Second-22!' })
    });
    const secondCookie = secondLogin.headers.get('set-cookie')?.split(';')[0];
    const secondState = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: secondCookie } })).json();
    assert.ok(secondState.products);
    assert.ok(secondState.customers);
    assert.ok(secondState.pos_customers);
    const selfClock = await fetch(`${baseUrl}/api/action/shift.clock`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: secondCookie }, body: JSON.stringify({})
    });
    assert.equal(selfClock.status, 200);
    const selfVisibleToOwner = await (await fetch(`${baseUrl}/api/shifts?month=${workDate.slice(0,7)}&employee_id=${secondId}`, { headers: { Cookie: cookie } })).json();
    assert.equal(selfVisibleToOwner[0].task, 'Ca tự chấm công');
    assert.ok(selfVisibleToOwner[0].check_in);

    const savedCustomer = await fetch(`${baseUrl}/api/action/customer.save`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: cookie },
      body: JSON.stringify({ name: 'Khách thử', phone: '0987654321', email: '', address: 'Hà Nội' })
    });
    assert.equal(savedCustomer.status, 200);
    const customer = await savedCustomer.json();
    const initialState = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: cookie } })).json();
    const bookSaved = await fetch(`${baseUrl}/api/action/product.save`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: cookie },
      body: JSON.stringify({ sku: 'TEST-01', name: 'Sách thử', category_id: initialState.categories[0].id, specs: { author: 'Tác giả thử' } })
    });
    assert.equal(bookSaved.status, 200);
    const book = await bookSaved.json();
    const priceSaved = await fetch(`${baseUrl}/api/action/price.save`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: cookie },
      body: JSON.stringify({ id: book.id, price: 50000 })
    });
    assert.equal(priceSaved.status, 200);
    const received = await fetch(`${baseUrl}/api/action/stock.receive`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: cookie },
      body: JSON.stringify({ product_id: book.id, quantity: 5 })
    });
    assert.equal(received.status, 200);
    const sold = await fetch(`${baseUrl}/api/action/pos.sale`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: employeeCookie },
      body: JSON.stringify({ request_key: 'pos-test-sale-001', buyer_name: customer.name, buyer_phone: customer.phone, payment_method: 'cash', lines: [{ product_id: book.id, quantity: 2 }] })
    });
    assert.equal(sold.status, 200);
    const firstSaleReceipt = await sold.json();
    assert.equal(firstSaleReceipt.earned, 5000);
    const duplicateSale = await fetch(`${baseUrl}/api/action/pos.sale`, { method: 'POST', headers: { ...mutationHeaders, Cookie: employeeCookie }, body: JSON.stringify({ request_key: 'pos-test-sale-001', buyer_name: customer.name, buyer_phone: customer.phone, payment_method: 'cash', lines: [{ product_id: book.id, quantity: 2 }] }) });
    assert.equal(duplicateSale.status, 200);
    assert.equal((await duplicateSale.json()).id, firstSaleReceipt.id);
    const conflictingDuplicate = await fetch(`${baseUrl}/api/action/pos.sale`, { method: 'POST', headers: { ...mutationHeaders, Cookie: employeeCookie }, body: JSON.stringify({ request_key: 'pos-test-sale-001', buyer_name: customer.name, buyer_phone: customer.phone, payment_method: 'cash', lines: [{ product_id: book.id, quantity: 1 }] }) });
    assert.equal(conflictingDuplicate.status, 409);
    const guestSold = await fetch(`${baseUrl}/api/action/pos.sale`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: employeeCookie },
      body: JSON.stringify({ request_key: 'pos-test-sale-guest-001', payment_method: 'cash', lines: [{ product_id: book.id, quantity: 1 }] })
    });
    assert.equal(guestSold.status, 200);
    const guestSale = await guestSold.json();
    assert.equal(guestSale.earned, 0);
    const afterSale = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: cookie } })).json();
    assert.equal(afterSale.products.find(item => item.id === book.id).actual, 2);
    assert.equal(afterSale.customers.find(item => item.id === customer.id).points, 5000);
    assert.equal(afterSale.orders.find(order => order.id === guestSale.id)?.customer_name, 'Khách lẻ');
    assert.equal(afterSale.orders.find(order => order.id === guestSale.id)?.payment_method, 'cash');
    const newMemberSale = await fetch(`${baseUrl}/api/action/pos.sale`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: secondCookie },
      body: JSON.stringify({ request_key: 'pos-test-sale-member-001', buyer_name: 'Khách tích điểm mới', buyer_phone: '0934567890', payment_method: 'bank_transfer', lines: [{ product_id: book.id, quantity: 1 }] })
    });
    assert.equal(newMemberSale.status, 200);
    const newMemberReceipt = await newMemberSale.json();
    assert.equal(newMemberReceipt.earned, 2500);
    const transferState = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: cookie } })).json();
    assert.equal(transferState.orders.find(order => order.id === newMemberReceipt.id)?.payment_method, 'bank_transfer');
    const createdMemberState = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: cookie } })).json();
    assert.equal(createdMemberState.customers.find(user => user.phone === '0934567890').points, 2500);
    const redeemedSale = await fetch(`${baseUrl}/api/action/pos.sale`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: employeeCookie },
      body: JSON.stringify({ request_key: 'pos-test-sale-redeem-001', buyer_name: customer.name, buyer_phone: customer.phone, redeem_points: 2000, payment_method: 'bank_transfer', lines: [{ product_id: book.id, quantity: 1 }] })
    });
    assert.equal(redeemedSale.status, 200);
    const redeemedReceipt = await redeemedSale.json();
    assert.equal(redeemedReceipt.subtotal, 50000);
    assert.equal(redeemedReceipt.discount, 2000);
    assert.equal(redeemedReceipt.total, 48000);
    assert.equal((await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: cookie } })).json()).orders.find(order => order.id === redeemedReceipt.id)?.payment_method, 'bank_transfer');
    assert.equal(redeemedReceipt.redeemed, 2000);
    assert.equal(redeemedReceipt.earned, 2400);
    assert.equal(redeemedReceipt.points_balance, 5400);
    const repeatedRedeemedSale = await fetch(`${baseUrl}/api/action/pos.sale`, { method: 'POST', headers: { ...mutationHeaders, Cookie: employeeCookie }, body: JSON.stringify({ request_key: 'pos-test-sale-redeem-001', buyer_name: customer.name, buyer_phone: customer.phone, redeem_points: 2000, payment_method: 'bank_transfer', lines: [{ product_id: book.id, quantity: 1 }] }) });
    assert.equal(repeatedRedeemedSale.status, 200, 'A retry must return the saved receipt even when stock is now exhausted');
    assert.equal((await repeatedRedeemedSale.json()).id, redeemedReceipt.id);
    const afterRedemption = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: cookie } })).json();
    assert.equal(afterRedemption.customers.find(user => user.id === customer.id).points, 5400);
    const cancelSale = await fetch(`${baseUrl}/api/action/pos.cancel`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: employeeCookie },
      body: JSON.stringify({ id: redeemedReceipt.id, reason: 'Kiểm thử hủy hóa đơn' })
    });
    assert.equal(cancelSale.status, 200);
    const cancelledReceipt = await cancelSale.json();
    assert.match(cancelledReceipt.message, /hoàn trả sách/);
    const afterCancel = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: cookie } })).json();
    assert.equal(afterCancel.orders.find(order => order.id === redeemedReceipt.id).status, 'cancelled');
    assert.equal(afterCancel.customers.find(user => user.id === customer.id).points, 5000);
    assert.equal(afterCancel.products.find(item => item.id === book.id).actual, 1);

    // Nhân viên mặc định không có quyền receiving trong mảng permissions,
    // nhưng vẫn phải xem và thực hiện được nhập hàng theo yêu cầu nghiệp vụ.
    const employeeReceivingState = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: employeeCookie } })).json();
    assert.ok(Array.isArray(employeeReceivingState.locations));
    assert.ok(Array.isArray(employeeReceivingState.suppliers));
    assert.ok(Array.isArray(employeeReceivingState.vouchers));
    const employeeInboundDraft = await fetch(`${baseUrl}/api/action/voucher.save`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: employeeCookie },
      body: JSON.stringify({ type: 'in', supplier_name: 'Nhà cung cấp kiểm thử', lines: [{ product_id: book.id, location_id: employeeReceivingState.locations[0].id, quantity: 2, cost: 30000 }] })
    });
    assert.equal(employeeInboundDraft.status, 200);
    const employeeInbound = await employeeInboundDraft.json();
    const employeeInboundConfirm = await fetch(`${baseUrl}/api/action/voucher.confirm`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: employeeCookie },
      body: JSON.stringify({ id: employeeInbound.id })
    });
    assert.equal(employeeInboundConfirm.status, 200);
    assert.match((await employeeInboundConfirm.json()).message, /cập nhật tồn kho/);
    const cancelAgain = await fetch(`${baseUrl}/api/action/pos.cancel`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: employeeCookie },
      body: JSON.stringify({ id: redeemedReceipt.id })
    });
    assert.equal(cancelAgain.status, 409);

    const updatedCustomer = await fetch(`${baseUrl}/api/action/customer.save`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: cookie },
      body: JSON.stringify({ id: customer.id, version: customer.version, name: 'Khách đã sửa', phone: customer.phone, email: '', address: 'Hải Phòng' })
    });
    assert.equal(updatedCustomer.status, 200);
    ownerState = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: cookie } })).json();
    assert.equal(ownerState.customers.find(user => user.id === customer.id).address, 'Hải Phòng');
    const employeeState = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: employeeCookie } })).json();
    assert.equal(employeeState.customers.find(user => user.id === customer.id).name, 'Khách đã sửa');
    assert.equal(employeeState.users, undefined);
    assert.ok(Array.isArray(employeeState.locations), 'Nhân viên có quyền xem sách phải xem được danh sách kệ');
    assert.ok(Array.isArray(employeeState.stock), 'Nhân viên có quyền xem sách phải xem được tồn kho theo kệ');

    const movementResponse = await fetch(`${baseUrl}/api/action/movements`, { method: 'POST', headers: { ...mutationHeaders, Cookie: cookie }, body: JSON.stringify({ from: '2000-01-01', to: '2100-01-01' }) });
    assert.equal(movementResponse.status, 200);
    const movements = await movementResponse.json();
    assert.ok(movements.some(item => item.delta < 0), 'POS sale movement without voucher must remain visible');
    assert.ok(movements.some(item => item.delta > 0), 'quick stock receive movement without voucher must remain visible');

    const currentOwnerState = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: cookie } })).json();
    const currentEmployee = currentOwnerState.users.find(user => user.id === employee.id);
    const revokeOrders = await fetch(`${baseUrl}/api/action/user.permissions`, { method: 'POST', headers: { ...mutationHeaders, Cookie: cookie }, body: JSON.stringify({ id: employee.id, version: currentEmployee.version, permissions: ['products'] }) });
    assert.equal(revokeOrders.status, 200);
    const revokedState = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: employeeCookie } })).json();
    assert.equal(revokedState.orders, undefined, 'Revoked permissions must immediately hide protected state');
    const revokedSale = await fetch(`${baseUrl}/api/action/pos.sale`, { method: 'POST', headers: { ...mutationHeaders, Cookie: employeeCookie }, body: JSON.stringify({ request_key: 'pos-revoked-permission', payment_method: 'cash', lines: [{ product_id: book.id, quantity: 1 }] }) });
    assert.equal(revokedSale.status, 403);
    const demoLogin = await fetch(`${baseUrl}/api/demo-login`, { method: 'POST', headers: mutationHeaders, body: '{}' });
    assert.equal(demoLogin.status, 200);
    const demoCookie = demoLogin.headers.get('set-cookie')?.split(';')[0];
    const demoState = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: demoCookie } })).json();
    assert.equal(demoState.user.role, 'employee');
    assert.equal(demoState.user.demo, true);
    assert.equal(demoState.customers, undefined);
    const demoMutation = await fetch(`${baseUrl}/api/action/pos.sale`, { method: 'POST', headers: { ...mutationHeaders, Cookie: demoCookie }, body: '{}' });
    assert.equal(demoMutation.status, 403);

    const changedPassword = 'Owner-Changed-22!';
    const change = await fetch(`${baseUrl}/api/action/password.change`, {
      method: 'POST', headers: { ...mutationHeaders, Cookie: cookie },
      body: JSON.stringify({ old_password: password, new_password: changedPassword })
    });
    assert.equal(change.status, 200);
    const obsoleteProductColumns = (await db.query("SELECT column_name FROM information_schema.columns WHERE table_name='products' AND column_name IN ('datasheet','pinout')")).rows;
    assert.equal(obsoleteProductColumns.length, 0);
    const seededCatalogCount = (await db.query("SELECT COUNT(*)::int AS count FROM products WHERE active=TRUE AND sku LIKE 'S___'")).rows[0].count;
    assert.equal(seededCatalogCount, 50);
    const extraSampleBook = (await db.query("SELECT active FROM products WHERE sku='S051'")).rows[0];
    assert.equal(extraSampleBook?.active ?? false, false);
    const seededCover = (await db.query("SELECT id,image FROM products WHERE sku='S001'")).rows[0];
    assert.match(seededCover.image, /^https:\/\/covers\.openlibrary\.org\/b\/id\//);
    await db.query('UPDATE products SET image=$1 WHERE id=$2', ['https://example.com/my-cover.jpg', seededCover.id]);
    await initialize(db, { password, credentialDir: null, demo: false });
    const coverAfterRestart = (await db.query("SELECT image FROM products WHERE sku='S001'")).rows[0];
    assert.equal(coverAfterRestart.image, 'https://example.com/my-cover.jpg');
    const oldLogin = await fetch(`${baseUrl}/api/login`, { method: 'POST', headers: mutationHeaders, body: JSON.stringify({ phone: '0901234567', password }) });
    assert.equal(oldLogin.status, 401);
    assert.equal((await oldLogin.json()).error, 'Số điện thoại hoặc mật khẩu không đúng.');
    const unknownLogin = await fetch(`${baseUrl}/api/login`, { method: 'POST', headers: mutationHeaders, body: JSON.stringify({ phone: '0990000000', password: 'Wrong-Password-22!' }) });
    assert.equal(unknownLogin.status, 401);
    assert.equal((await unknownLogin.json()).error, 'Số điện thoại hoặc mật khẩu không đúng.');
    const newLogin = await fetch(`${baseUrl}/api/login`, { method: 'POST', headers: mutationHeaders, body: JSON.stringify({ phone: '0901234567', password: changedPassword }) });
    assert.equal(newLogin.status, 200);

    const logoutResponse = await fetch(`${baseUrl}/api/logout`, {
      method: 'POST',
      headers: { ...mutationHeaders, Cookie: cookie }
    });
    assert.equal(logoutResponse.status, 200);
    assert.deepEqual(await logoutResponse.json(), { ok: true });

    const stateResponse = await fetch(`${baseUrl}/api/state`, {
      headers: { Cookie: cookie }
    });
    assert.equal(stateResponse.status, 200);
    const state = await stateResponse.json();
    assert.equal(state.user, null);
  } finally {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
      });
    }
    await db.close();
    await rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test('mật khẩu owner tự sinh đủ mạnh và được giữ nguyên qua lần khởi động tiếp theo', { timeout: 60_000 }, async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'pinkbook-owner-credential-'));
  const db = await openDb({ dir: join(dataDir, 'db') });
  try {
    await initialize(db, { credentialDir: dataDir, demo: false });
    const firstFile = await readFile(join(dataDir, 'first-login.txt'), 'utf8');
    const firstPassword = firstFile.match(/Mat khau: (.+)/)?.[1];
    assert.ok(firstPassword && firstPassword.length >= 10);
    assert.notEqual(firstPassword, '123456');
    await initialize(db, { credentialDir: dataDir, demo: false });
    const secondFile = await readFile(join(dataDir, 'first-login.txt'), 'utf8');
    assert.equal(secondFile.match(/Mat khau: (.+)/)?.[1], firstPassword);
  } finally {
    await db.close();
    await rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
