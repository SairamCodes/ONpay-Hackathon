import crypto from 'node:crypto';
import { pool, query } from '../server/config/db.js';
import { config } from '../server/config/env.js';
import { hashPassword } from '../server/utils/crypto.js';

if (config.nodeEnv !== 'development') {
  console.error(
    `[ONPay Seed Admin] Refusing to seed development admin in NODE_ENV="${config.nodeEnv}".`
  );
  await pool.end();
  process.exit(1);
}

const ADMIN_EMAIL = 'admin@onpay.test';
const ADMIN_DEV_PASS = 'ONPayAdmin@2026!';

const existing = await query(`SELECT id, role FROM users WHERE email = $1 LIMIT 1`, [
  ADMIN_EMAIL,
]);

const passwordHash = hashPassword(ADMIN_DEV_PASS);

if (existing.rows.length > 0) {
  await query(
    `UPDATE users
     SET first_name = 'ONPay',
         last_name = 'Test Admin',
         full_name = 'ONPay Test Admin',
         role = 'ADMIN',
         is_moderator = TRUE,
         verified_student = TRUE,
         is_blocked = FALSE,
         password_hash = $1
     WHERE id = $2`,
    [passwordHash, existing.rows[0].id]
  );
} else {
  await query(
    `INSERT INTO users (
       id, first_name, last_name, full_name, email, campus,
       avatar_preference, nearby_visibility, verified_student,
       created_at, is_moderator, role, password_hash, test_upi_id, upi_id
     )
     VALUES ($1, 'ONPay', 'Test Admin', 'ONPay Test Admin', $2, 'Main University Campus', 'male', FALSE, TRUE, NOW(), TRUE, 'ADMIN', $3, '', NULL)`,
    [`dev_admin_${crypto.randomBytes(4).toString('hex')}`, ADMIN_EMAIL, passwordHash]
  );
}

// Clean up any leftover moderator@onpay.test dev account from earlier iteration
await query(`DELETE FROM users WHERE email = 'moderator@onpay.test'`).catch(() => {});

console.log('[ONPay Seed Admin] Development administrator account ready:');
console.log(`- Email   : ${ADMIN_EMAIL}`);
console.log('- Role    : ADMIN');
console.log('- Login   : /admin/login (email + password)');

await pool.end();
