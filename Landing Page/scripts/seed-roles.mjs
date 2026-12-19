import crypto from 'node:crypto';
import { pool, query } from '../server/config/db.js';
import { config, DEV_TEST_ACCOUNTS } from '../server/config/env.js';

if (config.nodeEnv !== 'development') {
  console.error(
    `[ONPay Seed] Refusing to seed development test accounts in NODE_ENV="${config.nodeEnv}". Set NODE_ENV=development.`
  );
  await pool.end();
  process.exit(1);
}

if (!config.enableTestOtp) {
  console.error(
    '[ONPay Seed] Refusing to seed development test accounts because ENABLE_TEST_OTP=true is not set.'
  );
  await pool.end();
  process.exit(1);
}

console.log('[ONPay Seed] Environment verified: NODE_ENV=development, ENABLE_TEST_OTP=true');

for (const acct of DEV_TEST_ACCOUNTS) {
  const existing = await query(`SELECT id, role FROM users WHERE email = $1 LIMIT 1`, [
    acct.email,
  ]);
  const isMod = acct.role === 'CAMPUS_MODERATOR' || acct.role === 'ADMIN';

  if (existing.rows.length > 0) {
    await query(
      `UPDATE users
       SET first_name = $1,
           last_name = $2,
           full_name = $3,
           role = $4,
           is_moderator = $5,
           verified_student = TRUE,
           is_blocked = FALSE
       WHERE id = $6`,
      [
        acct.firstName,
        acct.lastName,
        acct.fullName,
        acct.role,
        isMod,
        existing.rows[0].id,
      ]
    );
  } else {
    await query(
      `INSERT INTO users (
         id, first_name, last_name, full_name, email, campus,
         avatar_preference, nearby_visibility, verified_student,
         created_at, is_moderator, role, test_upi_id, upi_id
       )
       VALUES ($1, $2, $3, $4, $5, 'Main University Campus', 'male', TRUE, TRUE, NOW(), $6, $7, '', NULL)`,
      [
        `dev_${acct.role.toLowerCase()}_${crypto.randomBytes(4).toString('hex')}`,
        acct.firstName,
        acct.lastName,
        acct.fullName,
        acct.email,
        isMod,
        acct.role,
      ]
    );
  }
}

console.log('\n=== ONPay Development Test Accounts Ready ===');
console.log('Development Test OTP (all three accounts): 123456\n');
for (const acct of DEV_TEST_ACCOUNTS) {
  const portalPath =
    acct.role === 'STUDENT'
      ? '/student/login'
      : acct.role === 'CAMPUS_MODERATOR'
      ? '/moderator/login'
      : '/admin/login';
  console.log(`- ${acct.role.padEnd(16)} | ${acct.email.padEnd(22)} | Portal: ${portalPath}`);
}
console.log('\nAll three development accounts verified and seeded successfully.');

await pool.end();
