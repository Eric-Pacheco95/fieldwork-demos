'use strict';

// Each snapshot covers one day in UTC. Counts and times are evaluated against
// explicit inputs so the same handoff can be reproduced later.
const Review = (() => {
  function valid(condition, message) {
    if (!condition) throw new TypeError(message);
  }

  function minutes(value) {
    valid(typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value),
      'Expected a 24-hour time in HH:MM format.');
    return Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  }

  function id(value) {
    valid(typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(value),
      'Expected a nonempty identifier without spaces.');
    return value;
  }

  function distinct(values, label) {
    valid(Array.isArray(values) && values.length > 0, 'Missing ' + label + '.');
    const ids = new Set(values.map(id));
    valid(ids.size === values.length, 'Duplicate identifier in ' + label + '.');
    return ids;
  }

  // One receipt per invoice. More evidence for one invoice can never make
  // another invoice complete. Keep every exception so the reviewer can fix it.
  function receipts({ invoices, receipts: rows, cutoff }) {
    const deadline = minutes(cutoff);
    const expected = distinct(invoices, 'invoices');
    valid(Array.isArray(rows), 'Expected a receipt list.');
    const byInvoice = new Map(invoices.map(key => [key, []]));
    const seen = new Set();
    const issues = [];
    for (const row of rows) {
      const receipt = id(row.id);
      const invoice = id(row.invoice);
      const time = minutes(row.at);
      if (seen.has(receipt)) issues.push('Repeated receipt ID ' + receipt);
      seen.add(receipt);
      if (!expected.has(invoice)) {
        issues.push(receipt + ' references unknown invoice ' + invoice);
        continue;
      }
      byInvoice.get(invoice).push({ id: receipt, late: time > deadline });
    }
    const matches = invoices.map(invoice => {
      const found = byInvoice.get(invoice);
      const flags = [];
      if (found.length === 0) flags.push('Missing');
      if (found.length > 1) flags.push('Duplicate');
      if (found.some(row => row.late)) flags.push('Late');
      return { invoice, receiptIds: found.map(row => row.id), flags };
    });
    const problems = matches.filter(match => match.flags.length > 0);
    const ready = problems.length === 0 && issues.length === 0;
    const reasons = problems.map(m => m.invoice + ' · ' + m.flags.join(', ')).concat(issues);
    return {
      ready, matches, issues,
      handoff: ready
        ? 'Every invoice has one receipt by ' + cutoff + ' UTC. Send the batch to Finance for sign-off.'
        : 'Hold the batch. ' + reasons.join('. ') + '. Verify the source receipts before sign-off.'
    };
  }

  // The draft claims every expected report arrived. A successful job alone
  // cannot prove delivery. Review a structured claim, never arbitrary prose.
  function incident({ asOf, claim, monitor, ledger, maxAge = 10 }) {
    const now = minutes(asOf);
    const run = id(claim.run);
    const reports = distinct(claim.expected, 'expected reports');
    valid(Number.isSafeInteger(maxAge) && maxAge >= 0, 'Invalid evidence window.');
    const reasons = [];
    let confirmed = null;
    let age = null;
    if (!monitor || id(monitor.run) !== run || monitor.completed !== true) {
      reasons.push('No successful run confirmed for ' + run);
    }
    if (ledger == null) {
      reasons.push('Delivery records are unavailable');
    } else if (id(ledger.run) !== run) {
      reasons.push('Delivery records refer to ' + ledger.run + ', not ' + run);
    } else {
      valid(Array.isArray(ledger.delivered), 'Missing delivery list.');
      age = now - minutes(ledger.observedAt);
      if (age < 0 || age > maxAge) {
        reasons.push(age < 0 ? 'Delivery records are dated in the future'
          : 'Delivery records are ' + age + ' minutes old');
      } else {
        const delivered = new Set(ledger.delivered.map(id));
        const matches = [...reports].filter(report => delivered.has(report));
        confirmed = matches.length;
        if (delivered.size !== ledger.delivered.length) reasons.push('Duplicate delivery IDs');
        if (delivered.size > confirmed) reasons.push('Unexpected report IDs');
        if (confirmed !== reports.size) reasons.push(confirmed + ' of ' + reports.size + ' reports confirmed');
      }
    }
    const ready = reasons.length === 0;
    const draft = 'All ' + reports.size + ' reports from ' + run + ' arrived.';
    return {
      ready, draft, confirmed, age, reasons,
      handoff: ready ? draft + ' The evidence supports the draft. Send it to the incident owner for review.'
        : 'Hold the draft. ' + reasons.join('. ') + '. Ask the incident owner to verify delivery before the next update.'
    };
  }

  // An unmitigated stoppage comes first. Within either group the earliest
  // commitment wins, including overdue ones. Equal times use a stable ID.
  function accounts({ asOf, accounts: rows }) {
    const now = minutes(asOf);
    valid(Array.isArray(rows), 'Expected an account list.');
    distinct(rows.map(row => row.name), 'accounts');
    const queue = rows.map(row => {
      const { name, stopped, workaround, due, owner, next } = row;
      valid(typeof stopped === 'boolean' && typeof workaround === 'boolean',
        'Impact and workaround must be explicit booleans.');
      valid([owner, next].every(v => typeof v === 'string' && v.trim()),
        'Each account needs an owner and next action.');
      return { name, due, owner, next, blocked: stopped && !workaround,
        minutesToUpdate: minutes(due) - now };
    });
    queue.sort((a, b) => Number(b.blocked) - Number(a.blocked)
      || a.minutesToUpdate - b.minutesToUpdate || (a.name < b.name ? -1 : 1));
    const top = queue[0];
    const reason = top.blocked ? 'Operations are stopped with no confirmed workaround.'
      : 'The earliest customer commitment comes first.';
    const timing = top.minutesToUpdate < 0 ? 'Update overdue since ' : 'Update due at ';
    return { queue, reason, handoff: 'Call ' + top.name + ' first. ' + reason + ' '
      + top.owner + ' to ' + top.next + '. ' + timing + top.due + ' UTC.' };
  }

  return Object.freeze({ receipts, incident, accounts });
})();

if (typeof module !== 'undefined') module.exports = Review;
