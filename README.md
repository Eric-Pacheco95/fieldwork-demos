# Fieldwork

[Try the demos](https://eric-pacheco95.github.io/fieldwork-demos/) · [Decision rules](review.js) · [Tests](review.test.js)

Finance wants to close two invoices. There are two receipts. Both belong to the same invoice.

I built Fieldwork to turn questions like this into small tools I can put in front of someone during a conversation. Change one piece of evidence, see the decision change, and inspect the exact records behind it.

[![Receipt matching shows both receipts connected to INV-104, leaving INV-105 without proof.](fieldwork.png)](https://eric-pacheco95.github.io/fieldwork-demos/#receipts)

## Three decisions to try

### [Can Finance close the batch?](https://eric-pacheco95.github.io/fieldwork-demos/#receipts)

Counting rows hides duplicates. I match receipts to invoice IDs and check the cutoff per invoice. Change R-82 to INV-105 in the sample. A receipt at 10:00 is on time. Move it to 10:07 and the batch needs review again.

In a real investigation, the reviewer would request source evidence before correcting a record. This demo only changes a fictional input.

### [Can we send the all-clear?](https://eric-pacheco95.github.io/fieldwork-demos/#incident)

A job retried successfully. The customer needs to know whether all 18 reports arrived. I check the delivery record for the right run, the expected report IDs and a recent timestamp. Switch to a full count from a different run to see why the draft still gets held.

The AI example uses a fixed draft and a structured claim. The checker evaluates that claim against records. It does not generate text, interpret free-form messages or send updates.

### [Who needs the next call?](https://eric-pacheco95.github.io/fieldwork-demos/#accounts)

Three teams need updates. A customer with a stopped process and no workaround goes first. Confirm the workaround and the next promised update determines the order. Each handoff names an owner, an action and a time.

## Run locally

Open [index.html](index.html) from a downloaded copy. The browser demo has no build step, network dependencies, account requirement or model key. All sample data is fictional. Copying a handoff requires a deliberate click.

For the command line, use Node.js 22 or later. There are no packages to install.

```sh
node --test review.test.js
node cli.js receipts
node cli.js incident
node cli.js accounts
```

Each command prints the input and result as JSON. For a custom snapshot, pass the input object on standard input. For example, this tests the exact cutoff.

```sh
echo '{"cutoff":"10:00","invoices":["A"],"receipts":[{"id":"R1","invoice":"A","at":"10:00"}]}' | node cli.js receipts --stdin
```

Exit code `0` means ready for human review or a ranked queue, `1` means hold, and `2` means invalid input. The built-in receipts and incident examples intentionally exit with `1`.

## Design choices

- [review.js](review.js) contains three pure functions. The [browser](app.js) and [CLI](cli.js) use the same checks and [fixtures](examples.js).
- Each snapshot covers a single UTC day. Times are supplied explicitly. The checks give the same answer whenever the same snapshot is replayed.
- A missing record, a stale reading and an actual delivery shortfall need different follow-ups. The output identifies the gap so a person can investigate it.
- These independent examples use synthetic data. They contain no employer code, internal records or live customer integrations.

[Eric Pacheco](https://github.com/Eric-Pacheco95) · [LinkedIn](https://www.linkedin.com/in/eric-pacheco-ep/)
