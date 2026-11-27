// Run in the release's LibreChat pod using kubectl exec and stdin.
const mongoose = require('mongoose');
const { createModels, createMethods, runAsSystem } = require('@librechat/data-schemas');
const { SystemRoles } = require('librechat-data-provider');
const email = process.argv[2]?.trim().toLowerCase();
const { User } = createModels(mongoose);
require('module-alias')({ base: '/app/api' });
const methods = createMethods(mongoose, { getCache: require('./api/cache/getLogStores') });

async function main() {
  if (!email || !/^[^@\s]+@[^@\s]+$/.test(email)) {
    throw new Error('Supply the exact email of an existing LibreChat user.');
  }

  await require('./config/connect')();
  await runAsSystem(async () => {
    const users = await User.find({ email }).limit(2).select('role').lean();
    if (users.length !== 1 || users[0].role !== SystemRoles.USER) {
      throw new Error('Expected exactly one existing user with the USER role.');
    }

    const updated = await methods.updateUser(
      String(users[0]._id),
      { role: SystemRoles.ADMIN },
      {
        email,
        role: SystemRoles.USER,
      },
    );
    if (updated?.role !== SystemRoles.ADMIN) {
      throw new Error('Admin grant did not persist.');
    }
    console.log('Verified ADMIN role.');
  });
}

main()
  .catch(() => {
    console.error('Admin grant failed. Verify that the account exists once and has the USER role.');
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
