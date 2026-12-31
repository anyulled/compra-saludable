import test, { afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { JSDOM } from 'jsdom';
import { mockOpts } from './helpers/mock-module.mjs';
import { applyDomPolyfills } from './helpers/dom-polyfills.mjs';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
applyDomPolyfills(dom);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
mock.module('next/image', mockOpts({
  default: ({ src, alt }) => React.createElement('img', { src, alt }),
}));
const { render, screen, within, fireEvent, cleanup, waitFor } = await import('@testing-library/react');
const { default: Dashboard } = await import('../app/dashboard.tsx');
const originalFetch = globalThis.fetch;
afterEach(() => { cleanup(); localStorage.clear(); window.history.replaceState(null, '', '/'); globalThis.fetch = originalFetch; });

function initialWorkspace() {
  const profile = { name: 'A', age: 40, height: 170, weight: 80, sex: 'female', activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, restrictions: '', medicationRisk: 'no', otherSafety: 'no' };
  return { profiles: [profile, { ...profile, name: 'B' }], recipes: [], products: [], plan: [], shopping: [], confirmed: false, drafts: [], approvedDocuments: {} };
}

function mockWorkspace(lookup) {
  let stored = initialWorkspace(); let revision = 1;
  globalThis.fetch = async (url, init = {}) => {
    if (url === '/api/workspace' && init.method === 'PUT') {
      const input = JSON.parse(init.body);
      assert.equal(input.expectedRevision, revision);
      stored = input.state;
      return new Response(JSON.stringify({ ok: true, revision: ++revision }), { status: 200 });
    }
    if (url === '/api/workspace') return new Response(JSON.stringify({ state: stored, revision }), { status: 200 });
    if (url === '/api/mercadona') return lookup(JSON.parse(init.body));
    throw Error(`Petición inesperada: ${url}`);
  };
  return () => stored;
}

function clickTab(name) {
  const tab = screen.getByRole('tab', { name });
  fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
  fireEvent.click(tab);
}

test('consulta un producto, usa su formato y conserva cambios de despensa', async () => {
  const getStored = mockWorkspace(async body => {
    assert.equal(body.product, '12345');
    return new Response(JSON.stringify({ name: 'Garbanzos cocidos', price: 1.2, size: 400, unit: 'g', source: 'Mercadona', warning: null, published: true, unavailable: false }), { status: 200 });
  });
  render(React.createElement(Dashboard, { email: 'test@example.test', householdId: '00000000-0000-4000-8000-000000000001' }));
  await screen.findByText(/Vuestra mesa,/);
  fireEvent.click(screen.getAllByRole('button', { name: 'Ajustes' })[0]);
  clickTab('Productos y despensa');
  fireEvent.change(screen.getByLabelText('Identificador o enlace de Mercadona'), { target: { value: '12345' } });
  fireEvent.click(screen.getByRole('button', { name: 'Consultar producto' }));
  await waitFor(() => assert.equal(screen.getByLabelText('Nombre').value, 'Garbanzos cocidos'));
  assert.equal(screen.getByLabelText('Tamaño del envase').value, '400');
  assert.equal(screen.getByLabelText('Precio por envase (€)').value, '1.2');
  assert.ok(screen.getByText(/Producto consultado para 08191/));
  fireEvent.click(screen.getByRole('button', { name: 'Añadir producto' }));
  await waitFor(() => assert.equal(getStored().products.length, 1), { timeout: 3000 });
  const row = screen.getByText('Garbanzos cocidos').closest('.list-row');
  fireEvent.change(within(row).getByLabelText('Existencias de Garbanzos cocidos (g)'), { target: { value: '200' } });
  fireEvent.blur(within(row).getByLabelText('Existencias de Garbanzos cocidos (g)'));
  fireEvent.change(within(row).getByLabelText('Precio por envase de Garbanzos cocidos (€)'), { target: { value: '1.3' } });
  fireEvent.blur(within(row).getByLabelText('Precio por envase de Garbanzos cocidos (€)'));
  fireEvent.change(within(row).getByLabelText('Caducidad de existencias de Garbanzos cocidos'), { target: { value: '2026-11-20' } });
  await waitFor(() => assert.equal(getStored().products[0].stock, 200), { timeout: 3000 });
  assert.equal(getStored().products[0].price, 1.3);
  assert.equal(getStored().products[0].expiresOn, '2026-11-20');
});

test('un precio ausente o un fallo de Mercadona aparecen en pantalla', async () => {
  let calls = 0;
  mockWorkspace(async () => {
    calls++;
    if (calls === 1) return new Response(JSON.stringify({ name: 'Desconocido', price: null }), { status: 200 });
    return new Response(JSON.stringify({ error: 'Proveedor no disponible' }), { status: 503 });
  });
  render(React.createElement(Dashboard, { email: 'test@example.test', householdId: '00000000-0000-4000-8000-000000000001' }));
  await screen.findByText(/Vuestra mesa,/);
  fireEvent.click(screen.getAllByRole('button', { name: 'Ajustes' })[0]);
  clickTab('Productos y despensa');
  fireEvent.change(screen.getByLabelText('Identificador o enlace de Mercadona'), { target: { value: '12345' } });
  fireEvent.click(screen.getByRole('button', { name: 'Consultar producto' }));
  assert.ok(await screen.findByText(/Mercadona no devolvió un precio válido/));
  fireEvent.click(screen.getByRole('button', { name: 'Consultar producto' }));
  assert.ok(await screen.findByText('Proveedor no disponible'));
});

test('no sustituye el menú si cambian los productos durante la optimización', async () => {
  const base = initialWorkspace();
  const profile = { ...base.profiles[0], calories: 1800, protein: 90, carbs: 180, fat: 60, restrictions: '' };
  let stored = {
    ...base,
    profiles: [profile, { ...profile, name: 'B' }],
    recipes: [{ id: 'r1', name: 'Avena', meal: 'Desayuno', approved: true, calories: 300, protein: 10, carbs: 50, fat: 5, sodiumMg: 50, rating: 3, ingredients: [{ productId: 'p', amount: 80 }], notes: '' }],
    products: [{ id: 'p', name: 'Avena', size: 500, unit: 'g', price: 1, stock: 0, source: 'Manual' }],
  };
  let revision = 1; let finishOptimize;
  globalThis.fetch = async (url, init = {}) => {
    if (url === '/api/workspace' && init.method === 'PUT') {
      stored = JSON.parse(init.body).state;
      return new Response(JSON.stringify({ ok: true, revision: ++revision }), { status: 200 });
    }
    if (url === '/api/workspace') return new Response(JSON.stringify({ state: stored, revision }), { status: 200 });
    if (url === '/api/optimize') return new Promise(resolve => { finishOptimize = resolve; });
    throw Error(`Petición inesperada: ${url}`);
  };
  render(React.createElement(Dashboard, { email: 'test@example.test', householdId: '00000000-0000-4000-8000-000000000001' }));
  await screen.findByText(/Vuestra mesa,/);
  fireEvent.click(screen.getAllByRole('button', { name: 'Menú' })[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Generar menú' }));
  await waitFor(() => assert.equal(typeof finishOptimize, 'function'));
  fireEvent.click(screen.getAllByRole('button', { name: 'Ajustes' })[0]);
  clickTab('Productos y despensa');
  const stockInput = screen.getByLabelText('Existencias de Avena (g)');
  fireEvent.change(stockInput, { target: { value: '150' } });
  fireEvent.blur(stockInput);
  finishOptimize(new Response(JSON.stringify({ plan: [], shopping: [], leftovers: [] }), { status: 200 }));
  assert.ok(await screen.findByText('Los datos cambiaron durante el cálculo. Volved a generar el menú.'));
  await waitFor(() => assert.equal(stored.products[0].stock, 150), { timeout: 3000 });
  assert.deepEqual(stored.plan, []);
});
