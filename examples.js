'use strict';

// Fictional records, regenerated for every run. Never read a live system.
const Examples = {
  receipts({ invoice = 'INV-104', at = '09:54' } = {}) {
    return {
      cutoff: '10:00', invoices: ['INV-104', 'INV-105'],
      receipts: [
        { id: 'R-81', invoice: 'INV-104', at: '09:42' },
        { id: 'R-82', invoice, at }
      ]
    };
  },

  incident({ evidence = 'partial', observedAt = '09:58' } = {}) {
    const expected = Array.from({ length: 18 }, (_, i) => 'DOC-' + (101 + i));
    return {
      asOf: '10:00', maxAge: 10,
      claim: { run: 'RUN-72', expected },
      monitor: { run: 'RUN-72', completed: true },
      ledger: evidence === 'absent' ? null : {
        run: evidence === 'wrong' ? 'RUN-71' : 'RUN-72',
        observedAt,
        delivered: expected.slice(0, evidence === 'partial' ? 13 : 18)
      }
    };
  },

  accounts({ workaround = 'no', due = '10:10' } = {}) {
    return {
      asOf: '10:00',
      accounts: [
        { name: 'Alder', stopped: true, workaround: workaround === 'yes', due: '10:40',
          owner: 'Support', next: 'confirm the invoice run can resume' },
        { name: 'Birch', stopped: false, workaround: true, due,
          owner: 'Engineering', next: 'confirm when the export will finish' },
        { name: 'Cedar', stopped: false, workaround: false, due: '10:20',
          owner: 'Enablement', next: 'confirm the pilot training date' }
      ]
    };
  }
};

if (typeof module !== 'undefined') module.exports = Examples;
