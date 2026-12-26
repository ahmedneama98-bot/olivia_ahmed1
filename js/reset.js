/* Olivia - one-time factory reset (schema 7): empties all commercial data; keeps users/employees, settings, branches and code.
   Runs once per data set (db.settings.factoryReset). A copy of the previous data is kept in localStorage['olivia_backup_pre_reset']. */
const _MigReset = Migrate;
Migrate = function (db) {
  _MigReset(db);
  if (db.settings.factoryReset) return;
  try { if (!db.__fresh && db.meds && db.meds.length) localStorage.setItem('olivia_backup_pre_reset', JSON.stringify(db)); } catch (e) { }
  ['meds', 'suppliers', 'purchases', 'expenses', 'sales', 'transfers', 'pharmacies', 'cashTx', 'patients', 'log', 'locations',
    'shifts', 'recurring', 'orders', 'repayments', 'remLog', 'catalog'].forEach(k => { db[k] = []; });
  db.branchStock = {};
  (db.boxes || []).forEach(b => { b.balance = 0; });
  Object.assign(db.pos || (db.pos = {}), { no: 1, cart: [], disc: 0, patient: '' });
  Object.assign(db.settings, { catalog: 0, hiddenSeed: [], pdfImported: 1, factoryReset: 1 });
  db.schema = Math.max(db.schema || 0, 7);
};
window.Migrate = Migrate;
