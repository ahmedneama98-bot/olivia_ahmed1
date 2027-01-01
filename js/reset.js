/* Olivia - one-time factory reset (schema 7): empties all commercial data; keeps users/employees, settings, branches and code.
   Runs once per data set (db.settings.factoryReset). A copy of the previous data is kept in localStorage['olivia_backup_pre_reset']. */
const _MigReset = Migrate;
Migrate = function (db) {
  _MigReset(db);
  if (!db.settings.factoryReset) {
  try { if (localStorage.getItem(Store.key) && db.meds && db.meds.length) localStorage.setItem('olivia_backup_pre_reset', JSON.stringify(db)); } catch (e) { }
  ['meds', 'suppliers', 'purchases', 'expenses', 'sales', 'transfers', 'pharmacies', 'cashTx', 'patients', 'log', 'locations',
    'shifts', 'recurring', 'orders', 'repayments', 'remLog', 'catalog'].forEach(k => { db[k] = []; });
  db.branchStock = {};
  (db.boxes || []).forEach(b => { b.balance = 0; });
  Object.assign(db.pos || (db.pos = {}), { no: 1, cart: [], disc: 0, patient: '' });
  Object.assign(db.settings, { catalog: 0, hiddenSeed: [], factoryReset: 1 });
  db.schema = Math.max(db.schema || 0, 7);
  }
  /* schema 8: re-import the PDF drug list once (catalog + stock batches); existing records and barcodes are never duplicated */
  if (!db.settings.pdfReloaded) {
    db.settings.pdfImported = 0; db.settings.pdfReloaded = 1; Cat.init(db); Cat.importPdf(db); Cat.init(db);
    db.settings.catalog = Cat.all().length; db.schema = Math.max(db.schema || 0, 8);
  }
};
window.Migrate = Migrate;
