'use strict';

// The review functions have no access to this page, the clipboard or the network.
(() => {
  const $ = id => document.getElementById(id);
  const svg = name => '<svg aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  if (location.protocol === 'file:') document.querySelector('.links a').href = './review.js';
  const cases = {
    receipts: {
      title: 'Can Finance close the batch?',
      lead: 'Two invoices, two receipts. Each invoice needs its own receipt by 10:00 UTC.',
      name: 'Receipt matching',
      controls: [
        ['invoice', 'R-82 belongs to', [['INV-104', 'INV-104'], ['INV-105', 'INV-105']]],
        ['at', 'R-82 arrived at', [['09:54', '09:54 UTC'], ['10:00', '10:00 UTC'], ['10:07', '10:07 UTC']]]
      ],
      experiment: 'Assign R-82 to INV-105. Then change its arrival to 10:07. What would you ask Finance to check?',
      rule: 'Match each receipt to an invoice ID, check for duplicates, then test the cutoff. Exactly 10:00 counts as on time. Finance makes the final decision.',
      draw(input, result) {
        const split = input.receipts[1].invoice === 'INV-105';
        const late = result.matches.some(m => m.flags.includes('Late'));
        const path = split ? 'M0 77H100' : 'M0 77 C50 77 52 23 100 23';
        const links = '<svg class="wires" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'
          + '<path d="M0 23H100"/><path d="' + path + '" class="' + (!split || late ? 'exception' : '') + '"/></svg>';
        const node = (name, detail, icon, flag) => '<div class="node' + (flag ? ' flag' : '') + '">'
          + svg(icon) + '<div><b>' + name + '</b><small>' + detail + '</small></div></div>';
        $('diagram').innerHTML = '<div class="map-labels"><span>Receipts</span><span>Invoices</span></div>'
          + '<div class="map"><div class="pair">'
          + input.receipts.map((r, i) => node(r.id, r.at + ' UTC', 'receipts', i === 1 && late)).join('')
          + '</div>' + links + '<div class="pair">'
          + result.matches.map(m => node(m.invoice, m.receiptIds.length === 1
            ? '1 receipt' : m.receiptIds.length + ' receipts', 'file', m.flags.length > 0)).join('')
          + '</div></div>';
        const failed = !result.ready;
        verdict(failed, 'Batch decision', failed ? 'Hold the batch' : 'Ready for sign-off',
          failed ? (split ? 'R-82 arrived after the cutoff. Ask Finance to review the exception.'
            : 'Both receipts point to INV-104. Request the source receipt for INV-105.')
            : 'Each invoice has one on-time receipt. Finance can review the batch for closure.',
          result.matches.map(m => [m.invoice, m.flags.join(' · ') || 'On time']));
      }
    },
    incident: {
      title: 'Can we send the all-clear?',
      lead: 'A retry succeeded. Check a sample AI draft against what the recipient actually received.',
      name: 'Delivery evidence',
      controls: [
        ['evidence', 'Delivery records', [['partial', '13 of 18'], ['full', '18 of 18'], ['wrong', 'Different run'], ['absent', 'Unavailable']]],
        ['observedAt', 'Last checked', [['09:58', '09:58 UTC'], ['09:50', '09:50 UTC'], ['09:25', '09:25 UTC']]]
      ],
      experiment: 'Select 18 of 18, then move the last check to 09:25. A full count can still be too old to support the claim.',
      rule: 'At 10:00 UTC, verify the run ID, every report ID and a ten-minute freshness window. This checks one structured claim from a fixed draft. No model call is made.',
      draw(input, result) {
        const l = input.ledger;
        document.querySelector('[name=observedAt]').disabled = !l;
        $('diagram').innerHTML = '<div class="quote"><span class="label">Draft for review</span>'
          + '<p>“' + result.draft + '”</p></div><div class="signals">'
          + '<span>' + svg('check') + ' Job succeeded</span><span>' + (l
            ? l.run + ' · ' + l.delivered.length + ' records' : 'Feed unavailable') + '</span></div>';
        const stale = result.age !== null && result.age > input.maxAge;
        const title = result.ready ? 'Claim supported' : 'Hold the draft';
        const reason = result.ready ? 'All report IDs match a fresh delivery record. Ask the incident owner to review the draft.'
          : result.reasons[0] + '. Verify the receiving system before promising recovery.';
        verdict(!result.ready, 'Evidence check', title, reason, [
          ['Delivery records', l ? l.run : 'Unavailable'],
          ['Freshness', result.age === null ? 'Unverified' : (stale ? 'Stale · ' : '') + result.age + ' min old']
        ]);
      }
    },
    accounts: {
      title: 'Who needs the next call?',
      lead: 'It’s 10:00 UTC. Three customers have open commitments. One invoice run has stopped.',
      name: 'Customer queue',
      controls: [
        ['workaround', 'Alder workaround', [['no', 'Unavailable'], ['yes', 'Confirmed']]],
        ['due', 'Birch update due', [['10:10', '10:10 UTC'], ['09:55', '09:55 UTC'], ['10:35', '10:35 UTC']]]
      ],
      experiment: 'Confirm the workaround for Alder. Now move the Birch update to 10:35. Watch who moves to the front and why.',
      rule: 'A stoppage with no workaround takes priority. Within each group, the earliest commitment comes first. Equal deadlines sort by account name.',
      draw(input, result) {
        const [first] = result.queue;
        const labels = { Alder: first.blocked ? 'Run stopped' : 'Workaround in use',
          Birch: 'Slow export', Cedar: 'Pilot training' };
        $('diagram').innerHTML = '<ol class="queue">' + result.queue.map((r, i) =>
          '<li><span class="rank">' + (i + 1) + '</span><b>' + r.name + '</b><span>'
          + labels[r.name] + '</span><time>' + r.due + '</time></li>').join('') + '</ol>';
        verdict(first.blocked, 'Next customer call', 'Call ' + first.name,
          result.reason + ' Ask ' + first.owner + ' to ' + first.next + '.',
          [['Owner', first.owner], [first.minutesToUpdate < 0 ? 'Overdue since' : 'Next update', first.due + ' UTC']]);
      }
    }
  };

  function verdict(hold, caption, title, why, facts) {
    $('verdict').classList.toggle('hold', hold);
    $('verdict').innerHTML = '<div class="kicker"><i></i>' + caption + '</div>'
      + '<h2>' + title + '</h2><p>' + why + '</p><dl>'
      + facts.map(([key, value]) => '<div><dt>' + key + '</dt><dd>' + value + '</dd></div>').join('')
      + '</dl>';
  }

  let active;
  let handoff;
  function refresh() {
    const options = Object.fromEntries([...$('controls').querySelectorAll('select')]
      .map(select => [select.name, select.value]));
    const input = Examples[active](options);
    const result = Review[active](input);
    cases[active].draw(input, result);
    $('input').textContent = JSON.stringify(input, null, 2);
    $('result').textContent = JSON.stringify(result, null, 2);
    handoff = result.handoff;
    $('copy-status').textContent = '';
    document.querySelector('.manual').hidden = true;
  }

  function openCase() {
    const key = location.hash.slice(1);
    active = Object.hasOwn(cases, key) ? key : 'receipts';
    const demo = cases[active];
    document.querySelectorAll('nav a').forEach(link => {
      if (link.hash === '#' + active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    document.title = demo.name + ' · Fieldwork by Eric Pacheco';
    $('question').textContent = demo.title;
    $('lead').textContent = demo.lead;
    $('case-name').textContent = demo.name;
    $('experiment').textContent = demo.experiment;
    $('rules').textContent = demo.rule;
    $('controls').innerHTML = demo.controls.map(([key, label, choices]) =>
      '<label>' + label + '<span><select name="' + key + '">'
      + choices.map(([v, t]) => '<option value="' + v + '">' + t + '</option>').join('')
      + '</select>' + svg('down') + '</span></label>').join('');
    document.querySelector('details').open = false;
    refresh();
  }

  $('copy').addEventListener('click', async () => {
    const text = handoff;
    try {
      await navigator.clipboard.writeText(text);
      if (text === handoff) $('copy-status').textContent = 'Copied';
    } catch {
      if (text !== handoff) return;
      const manual = document.querySelector('.manual');
      manual.hidden = false;
      const field = manual.querySelector('textarea');
      field.value = text;
      field.select();
    }
  });
  $('controls').addEventListener('change', refresh);
  $('reset').addEventListener('click', () => {
    for (const field of $('controls').querySelectorAll('select')) field.selectedIndex = 0;
    refresh();
  });
  window.addEventListener('hashchange', openCase);
  openCase();
})();
