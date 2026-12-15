import { test, expect, Page } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3005';

const MOCK_USER = {
  id: 'user-owner-1',
  email: 'owner@ari-erp.test',
  full_name: 'Usuario Prueba',
  role: 'OWNER',
  tenant_id: 'tenant-1',
  tenant_status: 'ACTIVE',
  plan_is_active: true,
  branch_id: 'branch-1',
  enabled_modules: ['POS', 'INVENTORY_PURCHASES', 'ACCOUNTS'],
  permissions: ['pos:create', 'pos:discount', 'sales:invoicing', 'sales:deliveries', 'sales:quotations', 'inventory:stock'],
  trial_days_left: 14,
  must_change_password: false,
};

const MOCK_COMPANY_PROFILE = {
  company_name: 'Comercializadora ARI C.A.',
  commercial_name: 'ARI DEMO STORE',
  tax_id: 'J-40123456-7',
  fiscal_address: 'Av. Principal de Las Mercedes, Caracas',
  phone: '0212-5550199',
  taxpayer_type: 'ORDINARY',
  is_withholding_agent: false,
  receipt_footer: 'Gracias por su compra',
  settings: {
    currencyMode: 'BCV_USD',
  },
};

const MOCK_PRODUCTS = [
  {
    id: 'prod-1',
    sku: 'SKU-001',
    name: 'Mouse Inalámbrico Pro',
    costUsd: 10,
    priceUsd: 25,
    taxRate: 16,
    product_type: 'SIMPLE',
    current_stock: 15,
    global_stock: 15,
    warehouse_stocks: [
      { warehouse_id: 'wh-1', warehouse_name: 'Almacén Principal', stock: 15 },
    ],
  },
];

const MOCK_DELIVERY_NOTES = [
  {
    id: 'dn-1',
    document_number: 'NE-2026-00042',
    client_id: 'cli-1',
    client_name: 'Inversiones Demo C.A.',
    client_tax_id: 'J-50987654-1',
    carrier_name: 'Transporte Express',
    driver_name: 'Carlos Pérez',
    vehicle_plate: 'AB123CD',
    status: 'DELIVERED',
    issue_date: '2026-12-12',
    payment_method: 'CASH_USD',
    total_usd: 25,
    total_bs: 1250,
    exchange_rate: 50,
    items: [
      {
        id: 'dni-1',
        product_id: 'prod-1',
        sku: 'SKU-001',
        product_name: 'Mouse Inalámbrico Pro',
        quantity: 1,
        unit_price_usd: 25,
        subtotal_usd: 25,
        tax_usd: 0,
        total_usd: 25,
      },
    ],
  },
];

async function setupAuthenticatedMocks(page: Page) {
  await page.addInitScript((user) => {
    localStorage.setItem('ari_user', JSON.stringify(user));
    localStorage.setItem('ari_token', 'mock-jwt-token');
  }, MOCK_USER);

  await page.route('**/*', async (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (url.startsWith(BASE_URL)) {
      return route.continue();
    }

    if (url.includes('/auth/bcv/rate')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ USD: { rate: 50.0 }, EUR: { rate: 55.0 } }),
      });
    }

    if (url.includes('/tenant/profile')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_COMPANY_PROFILE),
      });
    }

    if (url.includes('/accounts/badges/summary')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ cxp: { count: 0, total_balance_due: 0 }, cxc: { count: 0, total_balance_due: 0 } }),
      });
    }

    if (url.includes('/bank-accounts')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'acc-1',
            name: 'Caja Principal USD',
            bank_name: 'Efectivo',
            account_type: 'EFECTIVO',
            currency: 'USD',
            is_active: true,
          },
        ]),
      });
    }

    if (url.includes('/pos/shifts/active')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          active: true,
          shift: { id: 'shift-1', status: 'OPEN', opening_balance_usd: 100 },
        }),
      });
    }

    if (url.includes('/inventory/products')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_PRODUCTS),
      });
    }

    if (url.includes('/inventory/warehouses')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 'wh-1', name: 'Almacén Principal', is_default: true }]),
      });
    }

    if (url.includes('/clients')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 'cli-1', name: 'Inversiones Demo C.A.', tax_id: 'J-50987654-1' }]),
      });
    }

    if (url.includes('/sales/notes/')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'note-1',
          type: 'CREDIT',
          document_number: 'NC-000012',
          control_number: '00-000012',
          date: '2026-12-12T12:00:00Z',
          original_invoice_id: 'sale-1',
          exchange_rate: 50,
          total_usd: 25,
          total_ves: 1250,
          client: { name: 'Inversiones Demo C.A.', tax_id: 'J-50987654-1' },
          items: [{ product_name: 'Mouse Inalámbrico Pro', quantity: 1, total_usd: 25 }],
        }),
      });
    }

    if (url.match(/\/sales\/sale-1$/)) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'sale-1',
          invoice_number: 'FACT-000101',
          control_number: '00-000101',
          created_at: '2026-12-12T12:00:00Z',
          exchange_rate_applied: 50,
          total_amount_usd: 25,
          status: 'COMPLETADA',
          is_annulled: false,
          cashier: { full_name: 'Usuario Prueba' },
          client: { name: 'Inversiones Demo C.A.', tax_id: 'J-50987654-1' },
          items: [{ product_name: 'Mouse Inalámbrico Pro', quantity: 1, price_at_time_usd: 25 }],
          fiscal_notes: [],
        }),
      });
    }

    if (url.match(/\/sales\/sale-2$/)) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'sale-2',
          invoice_number: 'NDE-2026-000001',
          control_number: null,
          created_at: '2026-12-12T13:00:00Z',
          exchange_rate_applied: 50,
          total_amount_usd: 25,
          status: 'COMPLETADA',
          is_annulled: false,
          cashier: { full_name: 'Usuario Prueba' },
          client: { name: 'Inversiones Demo C.A.', tax_id: 'J-50987654-1' },
          items: [{ product_name: 'Mouse Inalámbrico Pro', quantity: 1, price_at_time_usd: 25 }],
          fiscal_notes: [],
        }),
      });
    }

    if (url.match(/\/sales(\?.*)?$/) && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'sale-1',
            invoice_number: 'FACT-000101',
            control_number: '00-000101',
            created_at: '2026-12-12T12:00:00Z',
            total_amount_usd: 25,
            exchange_rate_applied: 50,
            status: 'COMPLETADA',
            cashier: { full_name: 'Usuario Prueba' },
            client: { name: 'Inversiones Demo C.A.', tax_id: 'J-50987654-1' },
            credit_notes: 'NC-000012:note-1',
            fiscal_notes: [{ id: 'note-1', type: 'CREDIT', document_number: 'NC-000012' }],
          },
          {
            id: 'sale-2',
            invoice_number: 'NDE-2026-000001',
            control_number: null,
            created_at: '2026-12-12T13:00:00Z',
            total_amount_usd: 25,
            exchange_rate_applied: 50,
            status: 'COMPLETADA',
            cashier: { full_name: 'Usuario Prueba' },
            client: { name: 'Inversiones Demo C.A.', tax_id: 'J-50987654-1' },
            credit_notes: null,
            fiscal_notes: [],
          },
        ]),
      });
    }

    if (url.includes('/sales/documents')) {
      if (url.includes('type=QUOTATION')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            {
              id: 'quot-1',
              document_number: 'COT-2026-00005',
              client_name: 'Inversiones Demo C.A.',
              client_tax_id: 'J-50987654-1',
              created_by_user_name: 'Usuario Prueba',
              issue_date: '2026-12-12',
              valid_until: '2026-12-27',
              payment_method: 'CASH_USD',
              exchange_rate: 50,
              total_usd: 25,
              total_bs: 1250,
              status: 'SENT',
              items: [
                {
                  product_name: 'Mouse Inalámbrico Pro',
                  sku: 'SKU-001',
                  quantity: 1,
                  unit_price_usd: 25,
                  subtotal_usd: 25,
                },
              ],
            },
          ]),
        });
      }
      if (url.includes('type=SALES_ORDER')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            {
              id: 'ord-1',
              document_number: 'PED-2026-00009',
              client_name: 'Inversiones Demo C.A.',
              client_tax_id: 'J-50987654-1',
              issue_date: '2026-12-12',
              valid_until: '2026-12-20',
              payment_method: 'CASH_USD',
              exchange_rate: 50,
              total_usd: 25,
              total_bs: 1250,
              status: 'APPROVED',
              items: [
                {
                  id: 'oi-1',
                  product_name: 'Mouse Inalámbrico Pro',
                  sku: 'SKU-001',
                  quantity: 1,
                  unit_price_usd: 25,
                  subtotal_usd: 25,
                },
              ],
            },
          ]),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_DELIVERY_NOTES),
      });
    }

    if (url.endsWith('/sales') && method === 'POST') {
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'sale-1',
          invoice_number: 'FACT-000101',
          control_number: '00-000101',
          total_amount_usd: 25,
          total_amount_ves: 1250,
        }),
      });
    }

    if (url.includes('/sales/fiscal-config/range-status')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ available: true }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    });
  });
}

test.describe('TK-09: Impresión térmica 80mm y formato REF', () => {
  test('POS muestra precios en REF y aísla el ticket térmico 80mm en @media print sin botones ni chrome', async ({ page }) => {
    await setupAuthenticatedMocks(page);
    await page.goto(`${BASE_URL}/pos`);

    // Verificar formato REF en el catálogo del POS
    await expect(page.getByText('REF 25.00').first()).toBeVisible({ timeout: 10000 });

    // Seleccionar cliente, agregar producto al carrito, aplicar 10% descuento y completar venta
    await page.locator('select').first().selectOption('cli-1');
    await page.getByText('Mouse Inalámbrico Pro').first().click();
    await page.locator('input[type="number"][max="100"]').fill('10');
    await expect(page.getByRole('button', { name: /PAGAR \/ FACTURAR/i })).toBeEnabled();
    await page.getByRole('button', { name: /PAGAR \/ FACTURAR/i }).click();

    // Activar IVA (16%) en modal de checkout si existe checkbox
    const taxCheckbox = page.locator('input[type="checkbox"]').first();
    if (await taxCheckbox.isVisible()) {
      await taxCheckbox.check();
    }

    // Seleccionar cuenta receptora en efectivo y confirmar en modal de checkout y verificación
    await page.getByRole('button', { name: /Caja Principal USD/i }).click();
    const proceedBtn = page.getByRole('button', { name: /Proceder a Facturar/i });
    await expect(proceedBtn).toBeEnabled({ timeout: 5000 });
    await proceedBtn.click();

    const finalizeBtn = page.getByRole('button', { name: /Sí, Emitir/i });
    await expect(finalizeBtn).toBeEnabled({ timeout: 5000 });
    await finalizeBtn.click();

    // Esperar modal de ticket completado
    const printArea = page.locator('.print-ticket-area');
    await expect(printArea).toBeVisible({ timeout: 10000 });
    await expect(printArea.locator('p.text-center').filter({ hasText: /^NOTA DE ENTREGA$/ })).toBeVisible();
    await expect(printArea).toContainText('Nota Entrega Nro:');
    await expect(printArea).toContainText('Mouse Inalámbrico Pro (x1)');
    await expect(printArea).toContainText('REF 25.00');
    await expect(printArea).toContainText('Subtotal:');
    await expect(printArea).toContainText('Descuento (10%):');
    await expect(printArea).toContainText('IVA:');
    await expect(printArea).toContainText('Bs. 1.250,00');
    await expect(printArea).toContainText('Total USD:');
    await expect(printArea).toContainText('TOTAL Bs.:');
    await expect(printArea).toContainText('Tasa BCV:');
    await expect(printArea).not.toContainText('$25.00 USD');

    // Verificar que el botón Imprimir Ticket invoca window.print()
    await page.evaluate(() => {
      (window as any).__printCalled = 0;
      window.print = () => { (window as any).__printCalled += 1; };
    });
    await page.getByRole('button', { name: /Imprimir Ticket/i }).click();
    const printCalls = await page.evaluate(() => (window as any).__printCalled);
    expect(printCalls).toBe(1);

    // Simular vista de impresión (@media print)
    await page.emulateMedia({ media: 'print' });

    await expect(printArea).toBeVisible();
    await expect(page.locator('.print-hide-when-ticket').first()).toBeHidden();
    await expect(page.getByRole('button', { name: /Imprimir Ticket/i })).toBeHidden();
    await expect(page.getByRole('button', { name: /Cerrar Ticket/i })).toBeHidden();
    await expect(page.locator('header')).toBeHidden();
    await expect(page.locator('aside')).toBeHidden();

    // Probar también modo Carta / A4 para impresora estándar
    await page.emulateMedia({ media: 'screen' });
    await page.getByRole('button', { name: 'Carta / A4' }).click();
    const a4Area = page.locator('.print-ticket-a4');
    await expect(a4Area).toBeAttached();
    await page.emulateMedia({ media: 'print' });
    await expect(a4Area).toBeVisible();
    await expect(page.locator('.print-hide-when-ticket').first()).toBeHidden();
    await expect(page.getByRole('button', { name: /Imprimir Guía/i })).toBeHidden();
  });

  test('Nota de Entrega renderiza comprobante térmico 80mm completo en @media print con REF y firma', async ({ page }) => {
    await setupAuthenticatedMocks(page);
    await page.goto(`${BASE_URL}/sales/deliveries`);

    // Verificar formato REF en tabla de Notas de Entrega
    await expect(page.getByText('REF 25.00').first()).toBeVisible({ timeout: 10000 });

    // Abrir modal de detalle de Nota de Entrega
    await page.locator('tbody tr button').first().click();
    await expect(page.getByText('Nota de Entrega #NE-2026-00042')).toBeVisible({ timeout: 10000 });

    // Verificar que el botón Imprimir Guía invoca window.print()
    await page.evaluate(() => {
      (window as any).__printCalled = 0;
      window.print = () => { (window as any).__printCalled += 1; };
    });
    await page.getByRole('button', { name: /Imprimir Guía/i }).click();
    const printCalls = await page.evaluate(() => (window as any).__printCalled);
    expect(printCalls).toBe(1);

    // Simular vista de impresión (@media print)
    await page.emulateMedia({ media: 'print' });

    const printArea = page.locator('.print-ticket-area');
    await expect(printArea).toBeVisible();
    await expect(printArea).toContainText('ARI DEMO STORE');
    await expect(printArea).toContainText('NOTA DE ENTREGA');
    await expect(printArea).toContainText('Nota Entrega Nro:');
    await expect(printArea).toContainText('NE-2026-00042');
    await expect(printArea).toContainText('Inversiones Demo C.A.');
    await expect(printArea).toContainText('Transporte Express');
    await expect(printArea).toContainText('Mouse Inalámbrico Pro (x1)');
    await expect(printArea).toContainText('REF 25.00');
    await expect(printArea).toContainText('Bs. 1.250,00');
    await expect(printArea).toContainText('Subtotal:');
    await expect(printArea).toContainText('IVA:');
    await expect(printArea).toContainText('Total USD:');
    await expect(printArea).toContainText('TOTAL Bs.:');
    await expect(printArea).toContainText('Tasa BCV:');
    await expect(printArea).toContainText('DOCUMENTO NO FISCAL / SIN DERECHO A CRÉDITO FISCAL');
    await expect(printArea).toContainText('Firma Recibido:');
    await expect(printArea).toContainText('C.I.:');
    await expect(printArea).toContainText('Fecha:');

    // Verificar que botones, tabla de fondo y chrome del dashboard están ocultos en impresión
    await expect(page.locator('.print-hide-when-ticket').first()).toBeHidden();
    await expect(page.getByRole('button', { name: /Imprimir Guía/i })).toBeHidden();
    await expect(page.getByRole('button', { name: /Cerrar/i })).toBeHidden();
    await expect(page.locator('header')).toBeHidden();
    await expect(page.locator('aside')).toBeHidden();

    // Probar también modo Carta / A4 para impresora estándar
    await page.emulateMedia({ media: 'screen' });
    await page.getByRole('button', { name: 'Carta / A4' }).click();
    const a4Area = page.locator('.print-ticket-a4');
    await expect(a4Area).toBeAttached();
    await page.emulateMedia({ media: 'print' });
    await expect(a4Area).toBeVisible();
    await expect(page.locator('.print-hide-when-ticket').first()).toBeHidden();
    await expect(page.getByRole('button', { name: /Imprimir Guía/i })).toBeHidden();
  });

  test('Historial de Ventas (/sales) aísla reimpresión de ticket y nota fiscal con REF y Bs.', async ({ page }) => {
    await setupAuthenticatedMocks(page);
    await page.goto(`${BASE_URL}/sales`);

    await expect(page.getByText('Documento / Control')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Nota de Entrega').first()).toBeVisible();
    await expect(page.getByText('REF 25.00').first()).toBeVisible();

    // Verificar modal de Nota de Entrega en /sales
    await page.locator('tbody tr').nth(1).locator('td:last-child button').first().click();
    const ndePrintArea = page.locator('.print-ticket-area');
    await expect(ndePrintArea).toBeVisible({ timeout: 10000 });
    await expect(ndePrintArea.locator('p.text-center').filter({ hasText: /^NOTA DE ENTREGA$/ })).toBeVisible();
    await expect(ndePrintArea).toContainText('Nota Entrega Nro:');
    await expect(ndePrintArea).not.toContainText('Factura Nro:');
    await expect(ndePrintArea).not.toContainText('Nro. Control:');
    await page.getByRole('button', { name: /Cerrar Ticket/i }).click();

    // Abrir modal de detalle/reimpresión de venta (Factura)
    await page.locator('tbody tr td:last-child button').first().click();
    const salePrintArea = page.locator('.print-ticket-area');
    await expect(salePrintArea).toBeVisible({ timeout: 10000 });
    await expect(salePrintArea.locator('p.text-center').filter({ hasText: /^FACTURA$/ })).toBeVisible();
    await expect(salePrintArea).toContainText('REF 25.00');
    await expect(salePrintArea).toContainText('Bs. 1.250,00');
    await expect(salePrintArea).toContainText('Tasa BCV:');

    await page.emulateMedia({ media: 'print' });
    await expect(salePrintArea).toBeVisible();
    await expect(page.locator('.print-hide-when-ticket').first()).toBeHidden();
    await expect(page.getByRole('button', { name: /Reimprimir/i })).toBeHidden();
    await expect(page.locator('header')).toBeHidden();
    await expect(page.locator('aside')).toBeHidden();

    // Probar también modo Carta/A4 para impresora estándar
    await page.emulateMedia({ media: 'screen' });
    await page.getByRole('button', { name: 'Carta/A4' }).click();
    const a4Area = page.locator('.print-ticket-a4');
    await expect(a4Area).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    await expect(a4Area).toBeVisible();
    await expect(page.locator('.print-hide-when-ticket').first()).toBeHidden();
    await expect(page.getByRole('button', { name: /Reimprimir/i })).toBeHidden();

    // Restaurar media screen, cerrar y abrir modal de Nota Fiscal
    await page.emulateMedia({ media: 'screen' });
    await page.getByRole('button', { name: /Cerrar Ticket/i }).click();
    await page.getByText('NC-000012').first().click();
    const notePrintArea = page.locator('.print-ticket-area');
    await expect(notePrintArea).toBeVisible({ timeout: 10000 });
    await expect(notePrintArea).toContainText('REF 25.00');

    await page.emulateMedia({ media: 'print' });
    await expect(notePrintArea).toBeVisible();
    await expect(page.locator('.print-hide-when-ticket').first()).toBeHidden();
    await expect(page.getByRole('button', { name: /Imprimir Nota/i })).toBeHidden();
  });

  test('Cotizaciones y Pedidos muestran REF y aislan el documento en @media print', async ({ page }) => {
    await setupAuthenticatedMocks(page);

    // 1. Cotizaciones (QuotationsTable)
    await page.goto(`${BASE_URL}/sales/quotations`);
    await page.getByRole('button', { name: /Listado de Cotizaciones/i }).click();
    await expect(page.getByText('REF 25.00').first()).toBeVisible({ timeout: 10000 });
    await page.locator('tbody tr button').first().click();
    await expect(page.locator('.print-document-area')).toBeVisible({ timeout: 10000 });
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.print-document-area')).toBeVisible();
    await expect(page.locator('.print-hide-when-ticket').first()).toBeHidden();
    await expect(page.getByRole('button', { name: /Imprimir Cotización/i })).toBeHidden();

    // 2. Pedidos (SalesOrderDetailModal)
    await page.emulateMedia({ media: 'screen' });
    await page.goto(`${BASE_URL}/sales/orders`);
    await expect(page.getByText('REF 25.00').first()).toBeVisible({ timeout: 10000 });
    await page.locator('tbody tr button').first().click();
    await expect(page.locator('.print-document-area')).toBeVisible({ timeout: 10000 });
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.print-document-area')).toBeVisible();
    await expect(page.locator('.print-hide-when-ticket').first()).toBeHidden();
    await expect(page.getByRole('button', { name: /Imprimir Pedido/i })).toBeHidden();
  });
});
