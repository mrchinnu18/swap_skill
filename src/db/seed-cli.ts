import 'dotenv/config';
import { resetDemoData } from './seed.ts';
import { pool } from './index.ts';

async function main() {
  try {
    const result = await resetDemoData();
    console.log(
      `Seeded SkillSwap database: ${result.membersCount} members, ${result.offersCount} offers, ${result.slotsCount} slots.`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Failed to seed database:', error);
  process.exit(1);
});
