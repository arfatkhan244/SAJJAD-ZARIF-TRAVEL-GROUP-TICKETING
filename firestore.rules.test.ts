/**
 * Security Rules Specification Verification Suite
 * Maps the "Dirty Dozen" adversarial payloads from security_spec.md against
 * the enforced gates in firestore.rules and storage.rules.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const storageRulesPath = path.resolve(process.cwd(), 'storage.rules');
const rulesText = fs.readFileSync(rulesPath, 'utf8');
const storageRulesText = fs.readFileSync(storageRulesPath, 'utf8');

const assertions: Array<{ name: string; check: () => void }> = [
  {
    name: '1. Global default-deny safety net present',
    check: () => assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/),
  },
  {
    name: '2. Self-role escalation blocked on /users/{userId} create & update',
    check: () => {
      assert.match(rulesText, /incoming\(\)\.role == 'agent'/);
      assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\['full_name', 'updated_at', 'updated_ts'\]\)/);
    },
  },
  {
    name: '3. Self-approval and credit limit spoofing blocked on /agencies/{agencyId}',
    check: () => {
      assert.match(rulesText, /incoming\(\)\.status == 'pending'/);
      assert.match(rulesText, /incoming\(\)\.credit_limit == 0/);
    },
  },
  {
    name: '4. Pending/suspended agents blocked from creating bookings',
    check: () => assert.match(rulesText, /isApprovedAgent\(\)/),
  },
  {
    name: '5. Price manipulation blocked via trusted flight fare & total_fare math checks',
    check: () => {
      assert.match(rulesText, /flt\.adult_fare == data\.unit_adult_fare/);
      assert.match(rulesText, /data\.booking_status == 'pending'/);
      assert.match(rulesText, /data\.amount_paid == 0/);
    },
  },
  {
    name: '6. Cross-agency booking & passport PII isolation enforced',
    check: () => {
      assert.match(rulesText, /match \/booking_passengers\/\{passengerId\}[\s\S]*existing\(\)\.agent_id == request\.auth\.uid/);
      assert.match(rulesText, /match \/bookings\/\{bookingId\}[\s\S]*existing\(\)\.agent_id == request\.auth\.uid/);
    },
  },
  {
    name: '7. Agent inventory seat inflation, null reserved_seats, & fare tampering blocked',
    check: () => {
      assert.match(rulesText, /incoming\(\)\.available_seats < existing\(\)\.available_seats/);
      assert.match(rulesText, /existing\(\)\.reserved_seats is number/);
      assert.match(rulesText, /fltAfter\.available_seats == flt\.available_seats - data\.seated_passengers/);
    },
  },
  {
    name: '8. Confirmed and ticketed bookings locked against expiry',
    check: () => assert.match(rulesText, /!\(existing\(\)\.booking_status in \['confirmed', 'ticketed'\] && incoming\(\)\.booking_status == 'expired'\)/),
  },
  {
    name: '9. Agent payment forgery blocked',
    check: () => assert.match(rulesText, /match \/payments\/\{paymentId\}[\s\S]*hasStaffPerm\('manage_payments'\)/),
  },
  {
    name: '10. Audit logs and status history immutable on update/delete',
    check: () => {
      assert.match(rulesText, /match \/audit_logs\/\{logId\}[\s\S]*allow update, delete: if false;/);
      assert.match(rulesText, /match \/booking_status_history\/\{historyId\}[\s\S]*allow update, delete: if false;/);
    },
  },
  {
    name: '11. Path ID poisoning guard enforced across collections',
    check: () => assert.match(rulesText, /function isValidId\(id\) \{\s*return id is string && id\.size\(\) >= 1 && id\.size\(\) <= 128/),
  },
  {
    name: '12. Firebase Storage restricts ticket PDFs to admins for upload & owning agent/admin for read',
    check: () => {
      assert.match(storageRulesText, /request\.resource\.contentType == 'application\/pdf'/);
      assert.match(storageRulesText, /isBookingOwner\(bookingId\) \|\| isAdminOrTicketManager\(\)/);
    },
  },
  {
    name: '13. Batched flights create uses existsAfter so starter group+flight batch succeeds',
    check: () => {
      assert.match(
        rulesText,
        /match \/flights\/\{flightId\}[\s\S]*existsAfter\(\/databases\/\$\(database\)\/documents\/group_allocations\/\$\(incoming\(\)\.group_id\)\)/
      );
    },
  },
  {
    name: '14. Starter inventory seed payloads omit id field to satisfy strict hasOnly rules',
    check: () => {
      const portalCode = fs.readFileSync(path.resolve(process.cwd(), 'src/services/firebasePortal.ts'), 'utf8');
      assert.doesNotMatch(portalCode, /batch\.set\(doc\(db, 'airlines', a\.id\), \{\s*\.\.\.a,/);
      assert.doesNotMatch(portalCode, /batch\.set\(doc\(db, 'group_allocations', g\.id\), \{\s*\.\.\.g,/);
      assert.doesNotMatch(portalCode, /batch\.set\(doc\(db, 'flights', f\.id\), \{\s*\.\.\.f,/);
    },
  },
  {
    name: '15. Booking transaction & post-tx batches enforce owner/fare checks without lookup bloat',
    check: () => {
      assert.match(rulesText, /function verifyAgentBookingChild\(agencyId, u, bkg\)/);
      assert.match(rulesText, /function verifyAgentLedgerBookingDebit\(data, u, bkg\)[\s\S]*data\.amount == bkg\.total_fare/);
      assert.match(
        rulesText,
        /match \/booking_passengers\/\{passengerId\}[\s\S]*verifyAgentBookingChild\(/
      );
      assert.match(
        rulesText,
        /match \/booking_status_history\/\{historyId\}[\s\S]*verifyAgentBookingChild\(/
      );
      assert.match(
        rulesText,
        /match \/agent_ledger\/\{entryId\}[\s\S]*verifyAgentLedgerBookingDebit\(/
      );
      const postTxSection = rulesText.slice(rulesText.indexOf('match /booking_passengers/'));
      assert.doesNotMatch(postTxSection, /existsAfter\(|getAfter\(/);
    },
  },
  {
    name: '16. Booking submission splits metadata & passengers into <= 2 doc batches after atomic booking tx',
    check: () => {
      const portalCode = fs.readFileSync(path.resolve(process.cwd(), 'src/services/firebasePortal.ts'), 'utf8');
      assert.match(portalCode, /const PASSENGER_BATCH_SIZE = 2;/);
      assert.match(portalCode, /metaBatch\.commit\(\)/);
      assert.match(portalCode, /paxBatch\.commit\(\)/);
    },
  },
];

for (const item of assertions) {
  item.check();
  console.log(`PASS: ${item.name}`);
}
console.log(`All ${assertions.length} security and batch-schema assertions verified.`);
